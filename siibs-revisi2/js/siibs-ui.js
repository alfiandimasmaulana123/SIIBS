/* =====================================================================
   SIIBS UI — komponen tampilan bersama
   SIIBS.ui.confirm(...)  : dialog konfirmasi bergaya sistem (pengganti window.confirm)
   Notifikasi (lonceng)   : badge jumlah + panel daftar peringatan nyata
   ===================================================================== */
(function () {
    "use strict";

    /* ---------------------------------------------------------------
       DIALOG KONFIRMASI  —  await SIIBS.ui.confirm({...})  ->  true / false
    --------------------------------------------------------------- */
    function confirmDialog(opts) {
        const o = Object.assign({ title: "Konfirmasi", message: "", confirmText: "Ya", cancelText: "Batal", danger: false }, opts);
        return new Promise(resolve => {
            const previous = document.activeElement;
            const back = document.createElement("div");
            back.className = "siibs-dialog-backdrop";
            back.innerHTML = `
                <div class="siibs-dialog" role="alertdialog" aria-modal="true" aria-labelledby="siibsDlgTitle" aria-describedby="siibsDlgMsg">
                    <div class="siibs-dialog-icon ${o.danger ? "danger" : ""}"><i class="fa-solid ${o.danger ? "fa-trash-can" : "fa-circle-question"}"></i></div>
                    <h3 id="siibsDlgTitle"></h3>
                    <p id="siibsDlgMsg"></p>
                    <div class="siibs-dialog-actions">
                        <button type="button" class="siibs-btn" data-dlg="cancel"></button>
                        <button type="button" class="siibs-btn ${o.danger ? "siibs-btn-danger" : "siibs-btn-primary"}" data-dlg="ok"></button>
                    </div>
                </div>`;
            back.querySelector("#siibsDlgTitle").textContent = o.title;
            back.querySelector("#siibsDlgMsg").textContent = o.message;
            if (/\n/.test(o.message)) back.querySelector("#siibsDlgMsg").style.textAlign = "left";
            back.querySelector('[data-dlg="cancel"]').textContent = o.cancelText;
            back.querySelector('[data-dlg="ok"]').textContent = o.confirmText;

            const close = value => {
                document.removeEventListener("keydown", onKey, true);
                back.remove();
                if (previous && previous.focus) previous.focus();
                resolve(value);
            };
            const onKey = e => {
                if (e.key === "Escape") { e.preventDefault(); close(false); }
                if (e.key === "Tab") {   // fokus tidak keluar dari dialog
                    const btns = [...back.querySelectorAll("button")];
                    const i = btns.indexOf(document.activeElement);
                    e.preventDefault();
                    btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
                }
            };
            back.addEventListener("click", e => {
                const b = e.target.closest("[data-dlg]");
                if (b) close(b.dataset.dlg === "ok");
                else if (e.target === back) close(false);
            });
            document.addEventListener("keydown", onKey, true);
            document.body.appendChild(back);
            back.querySelector('[data-dlg="cancel"]').focus();   // aman: fokus awal di "Batal"
        });
    }

    /* ---------------------------------------------------------------
       NOTIFIKASI
       Mode API  : GET /notifikasi -> [{ type: info|warn|danger, text, detail?, href? }]
       Mode mock : dihitung dari data barang & peminjaman.
    --------------------------------------------------------------- */
    async function computeNotifications() {
        const S = window.SIIBS, u = S.auth.user();
        if (!u) return [];
        if (!S.config.USE_MOCK) {
            try { return (await S.api.request("GET", "/notifikasi")) || []; } catch (e) { return []; }
        }
        const [barang, allLoans] = await Promise.all([S.db.list("barang"), S.db.list("peminjaman")]);
        const R = S.rules, loans = R.visibleLoans(allLoans, u), out = [];
        const sum = rows => rows.reduce((n, b) => n + (Number(b.jumlah) || 0), 0);

        const pending = loans.filter(l => S.norm(l.status) === "pengajuan");
        if (pending.length) {
            out.push(u.role === "Pengguna"
                ? { type: "info", text: `${pending.length} pengajuan Anda menunggu persetujuan`, href: "Data_peminjaman.html" }
                : { type: "warn", text: `${pending.length} pengajuan peminjaman menunggu persetujuan`, href: "Pengajuan.html" });
        }
        const late = loans.filter(R.isOverdue);
        if (late.length) {
            out.push({
                type: "danger", text: `${late.length} peminjaman terlambat dikembalikan`,
                detail: late.slice(0, 2).map(l => `${l.namaPeminjam} — ${l.namaBarang} (${R.overdueText(l)})`).join("; "),
                href: u.role === "Pengguna" ? "Data_peminjaman.html" : "Pengembalian.html"
            });
        }
        if (u.role !== "Pengguna") {
            const rusak = sum(barang.filter(b => S.norm(b.kondisi) === "rusak"));
            const hilang = sum(barang.filter(b => S.norm(b.kondisi) === "hilang"));
            const habis = barang.filter(b => Number(b.jumlah) > 0 && b.tersedia === 0);
            if (rusak) out.push({ type: "warn", text: `${rusak} unit barang berkondisi rusak`, href: "Semua_barang.html" });
            if (hilang) out.push({ type: "warn", text: `${hilang} unit barang tercatat hilang`, href: "Semua_barang.html" });
            if (habis.length) out.push({ type: "info", text: `${habis.length} barang sedang dipinjam seluruhnya`, detail: habis.slice(0, 3).map(b => b.namaBarang).join(", "), href: "Data_peminjaman.html" });
        }
        return out;
    }

    const ICON = { info: "fa-circle-info", warn: "fa-hourglass-half", danger: "fa-triangle-exclamation" };

    function initNotifications() {
        const S = window.SIIBS, btn = document.getElementById("notificationButton");
        if (!btn || !S.auth.isLoggedIn() || btn.dataset.notif) return;
        btn.dataset.notif = "1";
        btn.setAttribute("aria-haspopup", "true");
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-label", "Notifikasi");

        const badge = document.createElement("span");
        badge.className = "siibs-notif-badge";
        badge.hidden = true;
        btn.appendChild(badge);

        const panel = document.createElement("div");
        panel.className = "siibs-notif-panel";
        panel.hidden = true;
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-label", "Daftar notifikasi");
        document.body.appendChild(panel);

        let items = [];
        async function refresh() {
            try { items = await computeNotifications(); } catch (e) { items = []; }
            badge.textContent = items.length > 9 ? "9+" : String(items.length);
            badge.hidden = items.length === 0;
        }
        function renderPanel() {
            panel.innerHTML = `<div class="siibs-notif-head">Notifikasi</div>` + (items.length
                ? items.map(n => `<a class="siibs-notif-item type-${S.esc(n.type)}" href="${S.esc(n.href || "#")}">
                        <i class="fa-solid ${ICON[n.type] || ICON.info}"></i>
                        <span><strong>${S.esc(n.text)}</strong>${n.detail ? `<small>${S.esc(n.detail)}</small>` : ""}</span></a>`).join("")
                : `<div class="siibs-notif-empty"><i class="fa-regular fa-bell"></i>Tidak ada notifikasi baru.</div>`);
        }
        function place() {
            const r = btn.getBoundingClientRect();
            panel.style.top = (r.bottom + 8) + "px";
            panel.style.right = Math.max(8, window.innerWidth - r.right) + "px";
        }
        function close() { panel.hidden = true; btn.setAttribute("aria-expanded", "false"); }
        async function open() {
            await refresh();
            renderPanel(); place();
            panel.hidden = false;
            btn.setAttribute("aria-expanded", "true");
        }
        btn.addEventListener("click", e => { e.stopPropagation(); panel.hidden ? open() : close(); });
        document.addEventListener("click", e => { if (!panel.hidden && !panel.contains(e.target)) close(); });
        document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
        window.addEventListener("resize", () => { if (!panel.hidden) place(); });
        if (S.config.USE_MOCK) window.addEventListener("storage", refresh);
        refresh();
    }

    window.SIIBS.ui = { confirm: confirmDialog };
    window.SIIBS.notify = { compute: computeNotifications, init: initNotifications };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initNotifications);
    else initNotifications();
})();
