/* =========================================
   SIIBS - JAVASCRIPT SEMUA BARANG
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    // Halaman terlindungi: wajib login.
    if (!SIIBS.auth.requireLogin()) return;

    "use strict";

    // Salinan data barang dari server/mock; diisi oleh loadItems().
    let itemsCache = [];
    let kondisiNames = [];          // daftar kondisi dari data master
    let sortState = { key: null, dir: 1 };

    const $ = id => document.getElementById(id);

    let currentPage = 1;
    let toastTimer;


    /* =====================================
       ELEMEN HTML
    ===================================== */

    const els = {
        addItemButton: $("addItemButton"),
        exportButton: $("exportButton"),

        searchInput: $("searchInput"),
        clearSearchButton: $("clearSearchButton"),

        categoryFilter: $("categoryFilter"),
        conditionFilter: $("conditionFilter"),
        locationFilter: $("locationFilter"),
        floorFilter: $("floorFilter"),

        resetFiltersButton: $("resetFiltersButton"),
        pageSizeSelect: $("pageSizeSelect"),

        tableBody: $("itemsTableBody"),

        totalItems: $("totalItems"),
        goodItems: $("goodItems"),
        damagedItems: $("damagedItems"),
        missingItems: $("missingItems"),

        resultsInfo: $("resultsInfo"),
        pageInfo: $("pageInfo"),
        currentPageLabel: $("currentPageLabel"),

        prevPageButton: $("prevPageButton"),
        nextPageButton: $("nextPageButton"),

        toast: $("toast"),
        toastMessage: $("toastMessage"),
        toastClose: $("toastClose")
    };


    /* =====================================
       MEMBACA DATA
    ===================================== */

    function readItems() {
        return itemsCache;
    }


    /* =====================================
       FUNGSI BANTU
    ===================================== */

    function normalize(value) {

        return String(value ?? "")
            .trim()
            .toLocaleLowerCase("id-ID");
    }


    function formatNumber(value) {

        return new Intl.NumberFormat("id-ID")
            .format(Number(value) || 0);
    }


    function escapeHTML(value) {

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[character]
        );
    }


    /* =====================================
       NOTIFIKASI
    ===================================== */

    function showToast(message) {

        els.toastMessage.textContent = message;

        els.toast.classList.add("show");

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {

            els.toast.classList.remove("show");

        }, 3200);
    }


    /* =====================================
       MENGISI FILTER OTOMATIS
    ===================================== */

    function populateSelect(
        select,
        values,
        placeholder
    ) {

        const previousValue = select.value;

        const uniqueValues = [
            ...new Set(
                values
                    .map(value => String(value ?? "").trim())
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b, "id"));

        select.replaceChildren(
            new Option(placeholder, "")
        );

        uniqueValues.forEach(value => {

            select.add(
                new Option(value, value)
            );

        });

        if (uniqueValues.includes(previousValue)) {

            select.value = previousValue;

        }
    }


    function updateFilterOptions(items) {
        populateSelect(
            els.conditionFilter,
            [...kondisiNames, ...items.map(item => item.kondisi)],
            "Semua kondisi"
        );

        populateSelect(
            els.categoryFilter,
            items.map(item => item.kategori),
            "Semua kategori"
        );

        populateSelect(
            els.locationFilter,
            items.map(item => item.lokasi),
            "Semua lokasi"
        );

        populateSelect(
            els.floorFilter,
            items.map(item => item.lantai),
            "Semua lantai"
        );
    }


    /* =====================================
       STATISTIK INVENTARIS
    ===================================== */

    function updateStats(items) {

        const quantity = item => {

            return Math.max(
                0,
                Number(item.jumlah) || 0
            );

        };


        const total = items.reduce(
            (sum, item) => sum + quantity(item),
            0
        );


        const good = items
            .filter(item => normalize(item.kondisi) === "baik")
            .reduce(
                (sum, item) => sum + quantity(item),
                0
            );


        const damaged = items
            .filter(item => normalize(item.kondisi) === "rusak")
            .reduce(
                (sum, item) => sum + quantity(item),
                0
            );


        const missing = items
            .filter(item => normalize(item.kondisi) === "hilang")
            .reduce(
                (sum, item) => sum + quantity(item),
                0
            );


        els.totalItems.textContent = formatNumber(total);

        els.goodItems.textContent = formatNumber(good);

        els.damagedItems.textContent = formatNumber(damaged);

        els.missingItems.textContent = formatNumber(missing);
    }


    /* =====================================
       PENCARIAN DAN FILTER
    ===================================== */

    /* =====================================
       URUT KOLOM (klik judul kolom)
    ===================================== */
    const SORT_KEYS = ["kodeBarang", "namaBarang", "kategori", "jumlah", "lokasi", "kondisi", "lantai", "status"];

    function sortValue(item, key) {
        if (key === "status") return getStatus(item).label;
        if (key === "kodeBarang") return item.kodeBarang || item.id;
        return item[key];
    }

    function sortItems(items) {
        if (!sortState.key) return items;
        const { key, dir } = sortState;
        return [...items].sort((a, b) => {
            const x = sortValue(a, key), y = sortValue(b, key);
            const numeric = x !== "" && y !== "" && x != null && y != null && !isNaN(Number(x)) && !isNaN(Number(y));
            if (numeric) return (Number(x) - Number(y)) * dir;
            return String(x ?? "").localeCompare(String(y ?? ""), "id", { numeric: true, sensitivity: "base" }) * dir;
        });
    }

    function setupSorting() {
        const heads = [...els.tableBody.closest("table").querySelectorAll("thead th")];
        SORT_KEYS.forEach((key, i) => {
            const th = heads[i];
            if (!th) return;
            th.classList.add("sortable");
            th.tabIndex = 0;
            th.setAttribute("aria-sort", "none");
            const toggle = () => {
                sortState = sortState.key === key ? { key, dir: -sortState.dir } : { key, dir: 1 };
                heads.forEach(h => { h.classList.remove("sorted-asc", "sorted-desc"); h.setAttribute("aria-sort", "none"); });
                th.classList.add(sortState.dir === 1 ? "sorted-asc" : "sorted-desc");
                th.setAttribute("aria-sort", sortState.dir === 1 ? "ascending" : "descending");
                render();
            };
            th.addEventListener("click", toggle);
            th.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
        });
    }

    function getFilteredItems(items) {

        const query = normalize(
            els.searchInput.value
        );

        const category = normalize(
            els.categoryFilter.value
        );

        const condition = normalize(
            els.conditionFilter.value
        );

        const location = normalize(
            els.locationFilter.value
        );

        const floor = normalize(
            els.floorFilter.value
        );


        return items.filter(item => {

            const searchableFields = [

                item.kodeBarang,
                item.id,
                item.namaBarang,
                item.kategori,
                item.lokasi,
                item.kondisi,
                item.lantai,
                item.deskripsi

            ];

            const searchableText = searchableFields
                .map(normalize)
                .join(" ");


            return (

                (!query || searchableText.includes(query)) &&

                (!category ||
                    normalize(item.kategori) === category) &&

                (!condition ||
                    normalize(item.kondisi) === condition) &&

                (!location ||
                    normalize(item.lokasi) === location) &&

                (!floor ||
                    normalize(item.lantai) === floor)

            );

        });
    }


    /* =====================================
       STATUS BARANG
    ===================================== */

    function getStatus(item) {

        const condition = normalize(item.kondisi);

        if (condition === "baik") {

            return {
                label: "Aktif",
                className: "status-baik"
            };

        }

        if (condition === "rusak") {

            return {
                label: "Perlu diperiksa",
                className: "status-rusak"
            };

        }

        if (condition === "hilang") {

            return {
                label: "Hilang",
                className: "status-hilang"
            };

        }

        return {
            label: "Belum diatur",
            className: "status-rusak"
        };
    }


    /* =====================================
       MENAMPILKAN DATA TABEL
    ===================================== */

    function renderRows(items) {

        if (items.length === 0) {

            const hasFilter = Boolean(

                els.searchInput.value.trim() ||

                els.categoryFilter.value ||

                els.conditionFilter.value ||

                els.locationFilter.value ||

                els.floorFilter.value

            );


            els.tableBody.innerHTML = `

                <tr class="empty-row">

                    <td colspan="9" class="empty-state">

                        <i class="fa-solid fa-box-open"></i>

                        <strong>
                            ${
                                hasFilter
                                    ? "Barang tidak ditemukan"
                                    : "Belum ada data barang"
                            }
                        </strong>

                        <span>
                            ${
                                hasFilter
                                    ? "Coba ubah pencarian atau reset filter."
                                    : "Tambahkan barang baru untuk menampilkan data."
                            }
                        </span>

                    </td>

                </tr>

            `;

            return;
        }


        els.tableBody.innerHTML = items.map(item => {

            const status = getStatus(item);

            return `

                <tr>

                    <td class="item-code">
                        ${escapeHTML(
                            item.kodeBarang || item.id || "—"
                        )}
                    </td>

                    <td class="item-name">
                        ${escapeHTML(
                            item.namaBarang || "—"
                        )}
                    </td>

                    <td>
                        ${escapeHTML(
                            item.kategori || "—"
                        )}
                    </td>

                    <td>
                        ${formatNumber(item.jumlah)}
                    </td>

                    <td>
                        ${escapeHTML(
                            item.lokasi || "—"
                        )}
                    </td>

                    <td>
                        ${escapeHTML(
                            item.kondisi || "—"
                        )}
                    </td>

                    <td>
                        ${escapeHTML(
                            item.lantai || "—"
                        )}
                    </td>

                    <td>

                        <span class="status-badge ${status.className}">
                            ${status.label}
                        </span>

                    </td>

                    <td>
                        <a class="button button-outline action-view-btn"
                                href="Detail_barang.html?id=${encodeURIComponent(item.id ?? item.kodeBarang)}"
                                title="Lihat detail">
                                <i class="fa-solid fa-eye"></i>
                            </a>
                            <a class="button button-outline action-edit-btn"
                                href="Tambahbarang.html?from=semua_barang&id=${encodeURIComponent(item.id ?? item.kodeBarang)}"
                                title="Ubah barang">
                                <i class="fa-solid fa-pen"></i>
                            </a>
                            <button class="button button-outline action-delete-btn"
                                data-id="${escapeHTML(item.id || item.kodeBarang)}"
                                style="min-height:28px;padding:2px 8px;font-size:12px;color:#dc2626;border-color:#fca5a5;"
                                title="Hapus barang">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </td>

                </tr>

            `;

        }).join("");
    }


    /* =====================================
       RENDER HALAMAN
    ===================================== */

    function render() {

        const allItems = readItems();

        updateFilterOptions(allItems);

        updateStats(allItems);


        const filteredItems = sortItems(getFilteredItems(
            allItems
        ));


        const pageSize = Number(
            els.pageSizeSelect.value
        ) || 25;


        const totalPages = Math.max(
            1,
            Math.ceil(filteredItems.length / pageSize)
        );


        currentPage = Math.min(
            currentPage,
            totalPages
        );


        const startIndex = (
            currentPage - 1
        ) * pageSize;


        const visibleItems = filteredItems.slice(
            startIndex,
            startIndex + pageSize
        );


        renderRows(visibleItems);


        const firstItem = filteredItems.length
            ? startIndex + 1
            : 0;


        const lastItem = Math.min(
            startIndex + pageSize,
            filteredItems.length
        );


        els.resultsInfo.textContent =

            `Menampilkan ${firstItem}–${lastItem} dari ` +
            `${formatNumber(filteredItems.length)} barang`;


        els.pageInfo.textContent =

            `Halaman ${currentPage} dari ${totalPages}`;


        els.currentPageLabel.textContent = currentPage;


        els.prevPageButton.disabled = (
            currentPage <= 1
        );


        els.nextPageButton.disabled = (
            currentPage >= totalPages
        );


        els.clearSearchButton.classList.toggle(
            "visible",
            Boolean(els.searchInput.value)
        );
    }


    /* =====================================
       RESET FILTER
    ===================================== */

    function resetFilters() {

        els.searchInput.value = "";

        els.categoryFilter.value = "";

        els.conditionFilter.value = "";

        els.locationFilter.value = "";

        els.floorFilter.value = "";


        currentPage = 1;

        render();
    }


    /* =====================================
       EXPORT DATA CSV
    ===================================== */

    function csvCell(value) {

        return `"${String(value ?? "").replace(/"/g, '""')}"`;
    }


    function exportCSV() {

        const items = getFilteredItems(
            readItems()
        );


        if (items.length === 0) {

            showToast(
                "Tidak ada data untuk diekspor."
            );

            return;
        }


        const headers = [

            "Kode Barang",
            "Nama Barang",
            "Kategori",
            "Tanggal Pembelian",
            "Harga Satuan",
            "Jumlah",
            "Kondisi",
            "Lokasi",
            "Lantai",
            "Deskripsi"

        ];


        const rows = items.map(item => [

            item.kodeBarang,
            item.namaBarang,
            item.kategori,
            item.tanggalPembelian,
            item.hargaSatuan,
            item.jumlah,
            item.kondisi,
            item.lokasi,
            item.lantai,
            item.deskripsi

        ]);


        const csvContent = "\uFEFF" +

            [headers, ...rows]
                .map(row => row.map(csvCell).join(","))
                .join("\r\n");


        const blob = new Blob(

            [csvContent],

            {
                type: "text/csv;charset=utf-8;"
            }

        );


        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");


        link.href = url;

        link.download =

            `data-inventaris-${new Date()
                .toISOString()
                .slice(0, 10)}.csv`;


        document.body.appendChild(link);

        link.click();

        link.remove();


        URL.revokeObjectURL(url);


        showToast(

            `${items.length} data barang berhasil diekspor.`

        );
    }


    /* =====================================
       EVENT LISTENERS
    ===================================== */



    // Tombol menuju halaman tambah barang.
    els.addItemButton.addEventListener("click", () => {

        window.location.href = "Tambahbarang.html?from=semua_barang";

    });


    // Export CSV.
    els.exportButton.addEventListener(
        "click",
        exportCSV
    );


    // Reset seluruh filter.
    els.resetFiltersButton.addEventListener(
        "click",
        resetFilters
    );


    // Hapus kata pencarian.
    els.clearSearchButton.addEventListener("click", () => {

        els.searchInput.value = "";

        currentPage = 1;

        render();

        els.searchInput.focus();

    });


    // Pencarian langsung.
    els.searchInput.addEventListener("input", () => {

        currentPage = 1;

        render();

    });


    // Filter kategori, kondisi, lokasi, dan lantai.
    [

        els.categoryFilter,
        els.conditionFilter,
        els.locationFilter,
        els.floorFilter

    ].forEach(select => {

        select.addEventListener("change", () => {

            currentPage = 1;

            render();

        });

    });


    // Jumlah data per halaman.
    els.pageSizeSelect.addEventListener("change", () => {

        currentPage = 1;

        render();

    });


    // Halaman sebelumnya.
    els.prevPageButton.addEventListener("click", () => {

        if (currentPage > 1) {

            currentPage--;

            render();

        }

    });


    // Halaman berikutnya.
    els.nextPageButton.addEventListener("click", () => {

        currentPage++;

        render();

    });


    // Tutup notifikasi.
    els.toastClose.addEventListener("click", () => {

        els.toast.classList.remove("show");

        clearTimeout(toastTimer);

    });


    // Hapus data barang dari tabel
    els.tableBody.addEventListener("click", async event => {
        const btn = event.target.closest(".action-delete-btn");
        if (!btn) return;

        const targetId = btn.dataset.id;
        const item = readItems().find(x => String(x.id) === String(targetId) || String(x.kodeBarang) === String(targetId));
        if (!item) return;

        const yes = await SIIBS.ui.confirm({
            title: "Hapus barang?",
            message: `"${item.namaBarang}" (${item.kodeBarang || "Tanpa kode"}) akan dihapus dari inventaris dan tidak dapat dikembalikan.`,
            confirmText: "Hapus",
            danger: true
        });
        if (!yes) return;

        try {
            await SIIBS.db.remove("barang", item.id ?? item.kodeBarang);
            await loadItems();
            showToast(`Barang "${item.namaBarang}" berhasil dihapus.`);
            render();
        } catch (error) {
            showToast(error.message || "Gagal menghapus barang.");
        }
    });

    // Profil pengguna & notifikasi
    function setUserInfo() {
        SIIBS.auth.fillUserInfo();
    }


    /* =====================================
       INISIALISASI
    ===================================== */

    /* =====================================
       IMPOR BARANG DARI EXCEL / CSV  (khusus Admin)
       Tiap baris divalidasi dulu; yang bermasalah dilewati dan dilaporkan.
       Penyimpanan memakai SIIBS.db.create (sama seperti form Tambah Barang).
    ===================================== */
    const HEADER_ALIAS = {
        kode: ["kode barang", "kode", "kodebarang", "id barang"],
        nama: ["nama barang", "nama", "barang"],
        kategori: ["kategori"],
        jumlah: ["jumlah", "qty", "stok"],
        kondisi: ["kondisi"],
        lokasi: ["lokasi", "ruangan"],
        harga: ["harga satuan", "harga satuan (rp)", "harga"],
        tanggal: ["tanggal pembelian", "tanggal", "tgl pembelian"],
        deskripsi: ["deskripsi", "keterangan"]
    };
    const REQUIRED_LABEL = { nama: "Nama Barang", kategori: "Kategori", jumlah: "Jumlah", kondisi: "Kondisi", lokasi: "Lokasi" };
    const IMPORT_MAX_ROWS = 500;
    const nrm = v => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");

    function toIsoDate(v) {
        if (v === "" || v == null) return "";
        if (typeof v === "number") {   // nomor seri tanggal Excel
            const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
            return isNaN(d) ? null : d.toISOString().slice(0, 10);
        }
        const s = String(v).trim();
        let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
        if (!m) { const k = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s); if (k) m = [null, k[3], k[2], k[1]]; }
        if (!m) return null;
        const iso = `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
        return isNaN(new Date(iso)) ? null : iso;
    }

    async function prepareImport(rows) {
        if (!rows.length) throw new Error("File kosong.");
        const header = rows[0].map(nrm), col = {};
        Object.keys(HEADER_ALIAS).forEach(k => { col[k] = header.findIndex(h => HEADER_ALIAS[k].includes(h)); });
        const missing = Object.keys(REQUIRED_LABEL).filter(k => col[k] < 0).map(k => REQUIRED_LABEL[k]);
        if (missing.length) throw new Error("Kolom wajib tidak ditemukan: " + missing.join(", ") + ". Gunakan tombol Template.");
        const dataRows = rows.slice(1).map((r, i) => ({ r, no: i + 2 })).filter(x => x.r.some(c => String(c ?? "").trim() !== ""));
        if (!dataRows.length) throw new Error("Tidak ada baris data di file ini.");
        if (dataRows.length > IMPORT_MAX_ROWS) throw new Error(`Maksimal ${IMPORT_MAX_ROWS} baris per impor (file ini ${dataRows.length}).`);

        const [kategori, kondisi, ruangan, barang] = await Promise.all([
            SIIBS.db.list("kategori"), SIIBS.db.list("kondisi"), SIIBS.db.list("ruangan"), SIIBS.db.list("barang")
        ]);
        const find = (list, v) => list.find(x => nrm(x.nama) === nrm(v));
        const usedCodes = new Set(barang.map(b => nrm(b.kodeBarang)));
        let seq = barang.reduce((m, b) => { const h = /^BRG-(\d+)$/i.exec(String(b.kodeBarang || "")); return h ? Math.max(m, Number(h[1])) : m; }, 0);
        const nextCode = () => { let c; do { seq++; c = "BRG-" + String(seq).padStart(3, "0"); } while (usedCodes.has(nrm(c))); return c; };
        const today = new Date().toISOString().slice(0, 10);
        const valid = [], errors = [];

        dataRows.forEach(({ r, no }) => {
            const get = k => (col[k] >= 0 ? r[col[k]] : "");
            const errs = [];
            const nama = String(get("nama") ?? "").trim();
            if (!nama) errs.push("Nama barang kosong");
            const kat = find(kategori, get("kategori")); if (!kat) errs.push(`Kategori "${get("kategori")}" tidak terdaftar`);
            const kon = find(kondisi, get("kondisi")); if (!kon) errs.push(`Kondisi "${get("kondisi")}" tidak terdaftar`);
            const lok = find(ruangan, get("lokasi")); if (!lok) errs.push(`Lokasi "${get("lokasi")}" tidak terdaftar`);
            const rawQty = get("jumlah");
            const jumlah = typeof rawQty === "number" ? rawQty
                : Number(String(rawQty).trim().replace(/^(\d{1,3}(?:\.\d{3})+)$/, m => m.replace(/\./g, "")).replace(",", "."));
            if (get("jumlah") === "" || !Number.isInteger(jumlah) || jumlah < 0) errs.push("Jumlah harus bilangan bulat ≥ 0");
            const hargaRaw = String(get("harga") ?? "").trim();
            const harga = hargaRaw === "" ? 0 : Number(hargaRaw.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
            if (hargaRaw !== "" && (isNaN(harga) || harga < 0)) errs.push("Harga tidak valid");
            const tanggal = toIsoDate(get("tanggal"));
            if (tanggal === null) errs.push("Format tanggal tidak dikenali (pakai YYYY-MM-DD)");
            else if (tanggal && tanggal > today) errs.push("Tanggal pembelian di masa depan");

            let kode = String(get("kode") ?? "").trim();
            if (kode) {
                if (usedCodes.has(nrm(kode))) errs.push(`Kode "${kode}" sudah dipakai`);
            }
            if (errs.length) { errors.push({ no, message: errs.join("; ") }); return; }
            if (!kode) kode = nextCode();
            usedCodes.add(nrm(kode));
            valid.push({
                no, payload: {
                    kodeBarang: kode, namaBarang: nama, kategori: kat.nama, kondisi: kon.nama,
                    lokasi: lok.nama, lantai: lok.lantai || "", jumlah, hargaSatuan: harga,
                    tanggalPembelian: tanggal || "", deskripsi: String(get("deskripsi") ?? "").trim()
                }
            });
        });
        return { valid, errors };
    }

    const listErrors = (errors, n = 6) => errors.slice(0, n).map(e => `• Baris ${e.no}: ${e.message}`).join("\n") +
        (errors.length > n ? `\n… dan ${errors.length - n} baris lain` : "");

    async function runImport(file) {
        let prepared;
        try {
            prepared = await prepareImport(await SIIBS.xlsxRead.read(file));
        } catch (error) {
            await SIIBS.ui.confirm({ title: "Impor gagal", message: error.message || "File tidak dapat dibaca.", confirmText: "Mengerti", cancelText: "Tutup" });
            return;
        }
        const { valid, errors } = prepared;
        if (!valid.length) {
            await SIIBS.ui.confirm({ title: "Tidak ada baris yang valid", message: listErrors(errors), confirmText: "Mengerti", cancelText: "Tutup" });
            return;
        }
        const yes = await SIIBS.ui.confirm({
            title: `Impor ${valid.length} barang?`,
            message: errors.length
                ? `${errors.length} baris dilewati karena bermasalah:\n${listErrors(errors)}`
                : "Semua baris valid dan siap diimpor.",
            confirmText: `Impor ${valid.length} barang`
        });
        if (!yes) return;

        const failed = [];
        let done = 0;
        for (const item of valid) {
            try { await SIIBS.db.create("barang", item.payload); done++; }
            catch (error) { failed.push({ no: item.no, message: (error.errors && Object.values(error.errors)[0]) || error.message }); }
        }
        await loadItems();
        render();
        showToast(`${done} barang berhasil diimpor${errors.length + failed.length ? `, ${errors.length + failed.length} dilewati` : ""}.`);
        if (failed.length) {
            await SIIBS.ui.confirm({ title: "Sebagian gagal disimpan", message: listErrors(failed), confirmText: "Mengerti", cancelText: "Tutup" });
        }
    }

    async function downloadTemplate() {
        let kategori = [], kondisi = [], ruangan = [];
        try {
            [kategori, kondisi, ruangan] = await Promise.all([SIIBS.db.list("kategori"), SIIBS.db.list("kondisi"), SIIBS.db.list("ruangan")]);
        } catch (e) { /* template tetap dibuat tanpa daftar */ }
        const guide = [["Kolom", "Keterangan"],
            ["Kode Barang", "Opsional. Kosongkan agar dibuat otomatis (BRG-001, ...)."],
            ["Nama Barang", "Wajib."], ["Kategori", "Wajib. Harus sama dengan daftar di bawah."],
            ["Jumlah", "Wajib. Bilangan bulat ≥ 0."], ["Kondisi", "Wajib. Harus sama dengan daftar di bawah."],
            ["Lokasi", "Wajib. Nama ruangan; lantai terisi otomatis."], ["Harga Satuan", "Opsional. Angka tanpa 'Rp'."],
            ["Tanggal Pembelian", "Opsional. Format YYYY-MM-DD."], ["Deskripsi", "Opsional."], ["", ""],
            ["Daftar Kategori", kategori.map(k => k.nama).join(", ")],
            ["Daftar Kondisi", kondisi.map(k => k.nama).join(", ")],
            ["Daftar Lokasi", ruangan.map(r => r.lantai ? `${r.nama} (${r.lantai})` : r.nama).join(", ")]];
        SIIBS.xlsx.download("template-impor-barang.xlsx", [
            { name: "Barang", rows: [["Kode Barang", "Nama Barang", "Kategori", "Jumlah", "Kondisi", "Lokasi", "Harga Satuan", "Tanggal Pembelian", "Deskripsi"],
                ["", "Contoh: Proyektor", kategori[0]?.nama || "", 2, kondisi[0]?.nama || "", ruangan[0]?.nama || "", 4500000, "2026-01-15", "Hapus baris contoh ini"]] },
            { name: "Petunjuk", rows: guide }
        ]);
    }

    els.importButton = $("importButton");
    els.importButton?.addEventListener("click", () => { if (SIIBS.auth.canWrite()) $("importFile").click(); });
    $("importFile")?.addEventListener("change", async event => {
        const file = event.target.files[0];
        event.target.value = "";
        if (file && SIIBS.auth.canWrite()) await runImport(file);
    });
    $("templateButton")?.addEventListener("click", downloadTemplate);

    async function loadItems() {
        try {
            itemsCache = await SIIBS.db.list("barang");
            try { kondisiNames = (await SIIBS.db.list("kondisi")).map(k => k.nama); } catch (e) { /* pakai data barang saja */ }
        } catch (error) {
            itemsCache = [];
            showToast(error.message || "Data inventaris tidak dapat dimuat.");
        }
    }

    setUserInfo();
    setupSorting();
    loadItems().then(render);

    const flashMessage = sessionStorage.getItem("siibs_flash_message");
    if (flashMessage) {
        showToast(flashMessage);
        sessionStorage.removeItem("siibs_flash_message");
    }


    // Perbarui tampilan jika data localStorage
    // berubah dari tab browser lain.
    if (SIIBS.config.USE_MOCK) {
        window.addEventListener("storage", event => {
            if (event.key === "siibs_barang") loadItems().then(render);
        });
    }

});