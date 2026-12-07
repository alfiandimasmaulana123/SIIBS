/* =====================================================================
   XLSX-READ — membaca file Excel (.xlsx) atau CSV di browser, tanpa library.
   Pemakaian:   const rows = await SIIBS.xlsxRead.read(file);   // [[sel, sel, ...], ...]
   Hanya membaca sheet pertama. Butuh DecompressionStream (Chrome/Edge 80+,
   Firefox 113+, Safari 16.4+).
   ===================================================================== */
(function () {
    "use strict";
    const dec = new TextDecoder("utf-8");
    const u16 = (b, o) => b[o] | (b[o + 1] << 8);
    const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

    async function inflateRaw(bytes) {
        if (typeof DecompressionStream !== "function") throw new Error("Browser Anda belum mendukung impor .xlsx. Simpan file sebagai CSV lalu coba lagi.");
        const ds = new DecompressionStream("deflate-raw");
        const writer = ds.writable.getWriter();
        writer.write(bytes);
        writer.close();
        const reader = ds.readable.getReader(), parts = [];
        let total = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(value);
            total += value.length;
        }
        const out = new Uint8Array(total);
        let p = 0;
        parts.forEach(c => { out.set(c, p); p += c.length; });
        return out;
    }

    function unzip(bytes) {
        let e = bytes.length - 22;
        while (e >= 0 && u32(bytes, e) !== 0x06054B50) e--;
        if (e < 0) throw new Error("Bukan file .xlsx yang valid.");
        const count = u16(bytes, e + 10);
        let p = u32(bytes, e + 16);
        const entries = {};
        for (let i = 0; i < count && u32(bytes, p) === 0x02014B50; i++) {
            const nlen = u16(bytes, p + 28), elen = u16(bytes, p + 30), clen = u16(bytes, p + 32);
            entries[dec.decode(bytes.subarray(p + 46, p + 46 + nlen))] = { method: u16(bytes, p + 10), csize: u32(bytes, p + 20), lho: u32(bytes, p + 42) };
            p += 46 + nlen + elen + clen;
        }
        return { bytes, entries };
    }

    async function readEntry(z, name) {
        const en = z.entries[name];
        if (!en) return null;
        const b = z.bytes, start = en.lho + 30 + u16(b, en.lho + 26) + u16(b, en.lho + 28);
        const data = b.subarray(start, start + en.csize);
        return dec.decode(en.method === 0 ? data : await inflateRaw(data));
    }

    const parseXml = text => new DOMParser().parseFromString(text, "application/xml");
    const colIndex = ref => { let n = 0; for (const ch of ref.replace(/[0-9]/g, "")) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

    async function readXlsx(buffer) {
        const z = unzip(new Uint8Array(buffer));
        const sheetName = Object.keys(z.entries).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
            .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))[0];
        if (!sheetName) throw new Error("Sheet tidak ditemukan di file ini.");

        const shared = [];
        const sst = await readEntry(z, "xl/sharedStrings.xml");
        if (sst) parseXml(sst).querySelectorAll("si").forEach(si => shared.push([...si.querySelectorAll("t")].map(t => t.textContent).join("")));

        const rows = [];
        parseXml(await readEntry(z, sheetName)).querySelectorAll("sheetData > row").forEach(row => {
            const out = [];
            row.querySelectorAll(":scope > c").forEach(c => {
                const ref = c.getAttribute("r") || "", t = c.getAttribute("t");
                const idx = ref ? colIndex(ref) : out.length;
                let v = "";
                if (t === "inlineStr") v = [...c.querySelectorAll("t")].map(x => x.textContent).join("");
                else {
                    const raw = c.querySelector("v")?.textContent ?? "";
                    if (t === "s") v = shared[Number(raw)] ?? "";
                    else if (t === "b") v = raw === "1" ? "TRUE" : "FALSE";
                    else if (t === "str" || t === "e") v = raw;
                    else v = raw === "" ? "" : Number(raw);
                }
                while (out.length < idx) out.push("");
                out[idx] = v;
            });
            const r = Number(row.getAttribute("r")) || rows.length + 1;
            while (rows.length < r - 1) rows.push([]);
            rows[r - 1] = out;
        });
        return rows;
    }

    function readCsv(text) {
        text = text.replace(/^\uFEFF/, "");
        const first = text.split(/\r?\n/)[0] || "";
        const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
        const rows = [];
        let row = [], cell = "", quoted = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (quoted) {
                if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
                else if (ch === '"') quoted = false;
                else cell += ch;
            } else if (ch === '"') quoted = true;
            else if (ch === delim) { row.push(cell); cell = ""; }
            else if (ch === "\n" || ch === "\r") {
                if (ch === "\r" && text[i + 1] === "\n") i++;
                row.push(cell); rows.push(row); row = []; cell = "";
            } else cell += ch;
        }
        if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
        return rows;
    }

    const readFile = (file, as) => new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(new Error("File tidak dapat dibaca."));
        r.onload = () => resolve(r.result);
        as === "text" ? r.readAsText(file) : r.readAsArrayBuffer(file);
    });

    async function read(file) {
        const name = String(file.name || "").toLowerCase();
        if (name.endsWith(".csv")) return readCsv(await readFile(file, "text"));
        if (name.endsWith(".xlsx")) return readXlsx(await readFile(file, "buffer"));
        throw new Error("Format file harus .xlsx atau .csv.");
    }

    window.SIIBS = window.SIIBS || {};
    window.SIIBS.xlsxRead = { read, readXlsx, readCsv };
})();
