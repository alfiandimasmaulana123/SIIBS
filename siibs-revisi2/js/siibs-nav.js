/* =====================================================================
   SIIBS NAV — menu navigasi tetap di SEMUA halaman (satu sumber data)
   ---------------------------------------------------------------------
   Mau menambah/mengubah menu? Cukup ubah daftar MENU di bawah.
   - Dashboard: mengisi <nav class="sidebar-nav"> miliknya sendiri.
   - Halaman lain: membuat sidebar tetap di kiri (desktop) atau laci yang
     dibuka tombol ☰ di header (layar kecil).
   - Menu disaring menurut role; halaman yang sedang dibuka diberi tanda.
   Tidak berjalan di halaman login (belum masuk).
   ===================================================================== */
(function () {
    "use strict";

    const S = window.SIIBS;
    if (!S || !S.auth.isLoggedIn()) return;
    const user = S.auth.user();

    /* label, halaman, ikon; sub = anak menu (lebih menjorok); roles = hanya role ini (kosong = semua);
       also = halaman lain yang dianggap "bagian dari" menu ini (untuk tanda aktif) */
    const MENU = [
        { title: "Utama", items: [
            { label: "Dashboard", href: "Dashboard.html", icon: "fa-solid fa-border-all" }
        ] },
        { title: "Inventaris", items: [
            { label: "Semua barang", href: "Semua_barang.html", icon: "fa-solid fa-boxes-stacked", also: ["Detail_barang.html"] },
            { label: "Tambah barang", href: "Tambahbarang.html", sub: true, roles: ["Admin"] }
        ] },
        { title: "Peminjaman", items: [
            { label: "Data peminjaman", href: "Data_peminjaman.html", icon: "fa-solid fa-hand-holding" },
            { label: "Pengajuan", href: "Pengajuan.html", sub: true },
            { label: "Pengembalian", href: "Pengembalian.html", sub: true },
            { label: "Riwayat peminjaman", href: "Riwayat_peminjaman.html", sub: true }
        ] },
        { title: "Pengelolaan", items: [
            { label: "Mutasi barang", href: "Mutasi_barang.html", icon: "fa-solid fa-right-left" },
            { label: "Penghapusan", href: "Penghapusan.html", icon: "fa-regular fa-trash-can" },
            { label: "Ruangan", href: "Ruangan.html", icon: "fa-solid fa-building" },
            { label: "Kategori", href: "Kategori.html", icon: "fa-solid fa-tags" },
            { label: "Kondisi Barang", href: "Kondisi.html", icon: "fa-solid fa-heart-pulse" },
            { label: "Pengguna", href: "Pengguna.html", icon: "fa-solid fa-users", roles: ["Admin"] },
            { label: "Manajemen Akun", href: "Manajemen_akun.html", icon: "fa-solid fa-user-shield", roles: ["Admin"] },
            { label: "Riwayat Aktivitas", href: "Aktivitas.html", icon: "fa-solid fa-clock-rotate-left", roles: ["Admin", "Kepala Sekolah"] }
        ] },
        { title: "Laporan", items: [
            { label: "Rekapitulasi", href: "Rekapitulasi.html", icon: "fa-solid fa-table-list" },
            { label: "Laporan", href: "Laporan.html", icon: "fa-regular fa-file-lines" }
        ] }
    ];

    /* Halaman yang sedang dibuka (nama file). Di pratinjau (iframe) nama diberikan oleh pembungkusnya. */
    function currentPage() {
        let page = decodeURIComponent((location.pathname.split("/").pop() || ""));
        if (!/\.html$/i.test(page)) {
            try { page = window.parent.SIIBSPAGE || page; } catch (e) { /* abaikan */ }
        }
        return String(page).toLowerCase();
    }

    /* Dashboard memakai kelas CSS miliknya (nav-link, ...). Halaman lain memakai kelas berawalan "siibs-"
       supaya tidak bentrok dengan CSS bawaan tiap halaman — tampilannya disalin persis dari Dashboard. */
    function navHtml(page, own) {
        const c = own
            ? { section: "nav-section", title: "nav-title", link: "nav-link", sub: "sub-link", active: "active" }
            : { section: "siibs-nav-section", title: "siibs-nav-title", link: "siibs-nav-link", sub: "siibs-sub-link", active: "siibs-active" };
        return MENU.map(sec => {
            const items = sec.items.filter(it => !it.roles || it.roles.includes(user.role));
            if (!items.length) return "";
            return `<div class="${c.section}"><span class="${c.title}">${S.esc(sec.title)}</span>` + items.map(it => {
                const files = [it.href, ...(it.also || [])].map(f => f.toLowerCase());
                const active = files.includes(page);
                return `<a href="${S.esc(it.href)}" class="${c.link}${it.sub ? " " + c.sub : ""}${active ? " " + c.active : ""}"${active ? ' aria-current="page"' : ""}>` +
                    (it.icon ? `<i class="${S.esc(it.icon)}" aria-hidden="true"></i>` : "") + `<span>${S.esc(it.label)}</span></a>`;
            }).join("") + "</div>";
        }).join("");
    }

    const page = currentPage();

    /* Dashboard sudah punya sidebar sendiri: isi menunya dari daftar yang sama. */
    const own = document.querySelector("aside.sidebar .sidebar-nav");
    if (own) { own.innerHTML = navHtml(page, true); return; }

    /* Halaman lain: sidebar tetap + laci untuk layar kecil. */
    const aside = document.createElement("aside");
    aside.className = "siibs-sidebar";
    aside.id = "siibsSidebar";
    aside.setAttribute("aria-label", "Menu utama");
    aside.innerHTML = `
        <a class="siibs-sidebar-logo" href="Dashboard.html">
            <img src="assets/smk-wachid-hasyim-surabaya.png" alt="Logo SIIBS">
            <div class="siibs-logo-text"><h2>SIIBS</h2><span>Yayasan Wachid Hasyim</span></div>
        </a>
        <nav class="siibs-sidebar-nav" aria-label="Menu utama">${navHtml(page, false)}</nav>
        <div class="siibs-sidebar-bottom">
            <a class="siibs-profile" href="Profil.html" title="Akun saya">
                <span class="siibs-avatar" aria-hidden="true">${S.esc(String(user.nama || "?").slice(0, 2).toUpperCase())}</span>
                <span class="siibs-user-info"><strong>${S.esc(user.nama)}</strong><span>${S.esc(user.role)}</span></span>
            </a>
            <button type="button" class="siibs-logout"><i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i><span>Keluar</span></button>
        </div>`;
    const backdrop = document.createElement("div");
    backdrop.className = "siibs-nav-backdrop";
    backdrop.hidden = true;
    document.body.append(aside, backdrop);
    document.body.classList.add("siibs-has-nav");

    /* Tombol ☰ di header (hanya tampil di layar kecil lewat CSS). */
    const host = [".header-left", ".topbar-left", ".header-title", ".header", ".topbar", ".page-header"]
        .map(sel => document.querySelector(sel)).find(Boolean);   // urut prioritas: yang paling spesifik dulu
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "siibs-nav-toggle";
    toggle.setAttribute("aria-label", "Buka menu");
    toggle.setAttribute("aria-controls", "siibsSidebar");
    toggle.setAttribute("aria-expanded", "false");
    toggle.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
    if (host) host.prepend(toggle);

    function setOpen(open) {
        aside.classList.toggle("open", open);
        backdrop.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        if (open) (aside.querySelector(".siibs-active") || aside.querySelector(".siibs-nav-link"))?.focus();
        else if (document.activeElement && aside.contains(document.activeElement)) toggle.focus();
    }
    aside.querySelector(".siibs-logout").addEventListener("click", async () => {
        const yes = await S.ui.confirm({ title: "Keluar dari SIIBS?", message: "Anda akan keluar dari akun ini.", confirmText: "Keluar" });
        if (yes) S.auth.logout();
    });
    toggle.addEventListener("click", () => setOpen(!aside.classList.contains("open")));
    backdrop.addEventListener("click", () => setOpen(false));
    document.addEventListener("keydown", e => { if (e.key === "Escape" && aside.classList.contains("open")) setOpen(false); });
    window.addEventListener("resize", () => { if (window.innerWidth > 650 && aside.classList.contains("open")) setOpen(false); });
})();
