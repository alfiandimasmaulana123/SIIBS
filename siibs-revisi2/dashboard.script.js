/* =====================================================
   SIIBS - DASHBOARD
   Navigasi dan data melalui lapisan SIIBS.db (js/siibs-core.js).
   Catatan: autentikasi ini hanya simulasi frontend.
===================================================== */

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const sidebar = document.getElementById("sidebar");
    const mobileMenu = document.getElementById("mobileMenu");
    const addButton = document.getElementById("addButton");
    const logoutButton = document.getElementById("logoutButton");
    const recentItems = document.getElementById("recentItems");

    // Proteksi halaman: wajib login.
    if (!SIIBS.auth.requireLogin()) return;

    // Salinan data dari server/mock (diisi lewat loadData()).
    let itemsCache = [];
    let loansCache = [];

    function readItems() {
        return itemsCache;
    }

    function number(value) {
        return new Intl.NumberFormat("id-ID").format(Number(value) || 0);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    function showNotification(message) {
        let notification = document.getElementById("toastNotification");

        if (!notification) {
            notification = document.createElement("div");
            notification.id = "toastNotification";
            Object.assign(notification.style, {
                position: "fixed",
                right: "20px",
                bottom: "20px",
                maxWidth: "min(360px, calc(100vw - 40px))",
                padding: "12px 16px",
                borderRadius: "9px",
                background: "#15171b",
                color: "#fff",
                fontSize: "13px",
                lineHeight: "1.5",
                zIndex: "9999",
                boxShadow: "0 10px 25px rgba(0,0,0,.15)"
            });
            document.body.appendChild(notification);
        }

        notification.textContent = message;
        notification.style.display = "block";
        clearTimeout(notification.timeout);
        notification.timeout = setTimeout(() => {
            notification.style.display = "none";
        }, 2800);
    }

    function readLoans() {
        // Pengguna biasa hanya menghitung peminjamannya sendiri.
        return SIIBS.rules.visibleLoans(loansCache, SIIBS.auth.user());
    }

    function normalized(value) {
        return String(value ?? "")
            .trim()
            .toLocaleLowerCase("id-ID")
            .replace(/[_-]+/g, " ");
    }

    function itemQuantity(item) {
        return Math.max(0, Number(item.jumlah) || 0);
    }

    function loanQuantity(loan) {
        // Setiap transaksi dihitung berdasarkan jumlah barang; jika jumlah
        // tidak tersedia, satu transaksi dianggap satu barang.
        const raw = loan.jumlah ?? loan.quantity ?? loan.qty;
        return raw === undefined || raw === null || raw === ""
            ? 1
            : Math.max(0, Number(raw) || 0);
    }

    function loanStatus(loan) {
        const raw = loan.statusPeminjaman ?? loan.status ?? loan.statusPengajuan ?? loan.statusPinjam;
        // "Terlambat" dihitung otomatis dari tanggal kembali.
        return normalized(SIIBS.rules.displayStatus({ ...loan, status: raw }));
    }

    function isApplication(status) {
        return ["pengajuan", "diajukan", "menunggu persetujuan", "menunggu", "pending", "diajukan"].includes(status);
    }

    function isOngoing(status) {
        return ["sedang dipinjam", "dipinjam", "disetujui", "disetujui dan dipinjam", "berlangsung", "belum dikembalikan"].includes(status);
    }

    function isNotReturned(status) {
        return ["belum dikembalikan", "terlambat", "jatuh tempo", "belum kembali"].includes(status);
    }

    function updateConditionChart(total, good, damaged, missing) {
        const totalEl = document.getElementById("conditionTotal");
        const donut = document.getElementById("conditionDonut");
        const goodLegend = document.getElementById("goodLegend");
        const damagedLegend = document.getElementById("damagedLegend");
        const missingLegend = document.getElementById("missingLegend");

        if (totalEl) totalEl.textContent = number(total);
        if (goodLegend) goodLegend.textContent = `${number(good)} barang`;
        if (damagedLegend) damagedLegend.textContent = `${number(damaged)} barang`;
        if (missingLegend) missingLegend.textContent = `${number(missing)} barang`;

        if (donut) {
            const goodDeg = total ? (good / total) * 360 : 0;
            const damagedDeg = total ? (damaged / total) * 360 : 0;
            const lostDeg = total ? (missing / total) * 360 : 0;
            const damagedEnd = goodDeg + damagedDeg;
            const lostEnd = Math.min(360, damagedEnd + lostDeg);

            donut.style.background = total
                ? `conic-gradient(#4f68ee 0deg ${goodDeg}deg, #f59e0b ${goodDeg}deg ${damagedEnd}deg, #ef6a6a ${damagedEnd}deg ${lostEnd}deg, #e9edf3 ${lostEnd}deg 360deg)`
                : "conic-gradient(#e9edf3 0deg 360deg)";
            donut.setAttribute("aria-label", `Kondisi barang: ${number(good)} baik, ${number(damaged)} rusak, ${number(missing)} hilang`);
        }
    }

    function updateLoanSummary(loans) {
        const stats = loans.map(loan => ({ loan, status: loanStatus(loan), quantity: loanQuantity(loan) }));
        const applications = stats
            .filter(entry => isApplication(entry.status))
            .reduce((sum, entry) => sum + entry.quantity, 0);
        const ongoing = stats
            .filter(entry => isOngoing(entry.status) && !isNotReturned(entry.status))
            .reduce((sum, entry) => sum + entry.quantity, 0);
        const notReturned = stats
            .filter(entry => isNotReturned(entry.status))
            .reduce((sum, entry) => sum + entry.quantity, 0);
        const totalBorrowed = ongoing + notReturned;

        const values = [
            ["loanTotal", totalBorrowed],
            ["loanApplications", applications],
            ["loanOngoing", ongoing],
            ["loanNotReturned", notReturned]
        ];

        values.forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = number(value);
        });

        const max = Math.max(applications, ongoing, notReturned, 1);
        [
            ["loanApplicationsBar", applications],
            ["loanOngoingBar", ongoing],
            ["loanNotReturnedBar", notReturned]
        ].forEach(([id, value]) => {
            const bar = document.getElementById(id);
            if (bar) bar.style.width = `${(value / max) * 100}%`;
        });
    }

    function renderDashboard() {
        const items = readItems();
        const total = items.reduce((sum, item) => sum + itemQuantity(item), 0);
        const good = items.filter(item => normalized(item.kondisi) === "baik")
            .reduce((sum, item) => sum + itemQuantity(item), 0);
        const damaged = items.filter(item => normalized(item.kondisi) === "rusak")
            .reduce((sum, item) => sum + itemQuantity(item), 0);
        const missing = items.filter(item => normalized(item.kondisi) === "hilang")
            .reduce((sum, item) => sum + itemQuantity(item), 0);

        const counters = document.querySelectorAll(".counter");
        [total, good, damaged, missing].forEach((value, index) => {
            if (counters[index]) {
                counters[index].textContent = number(value);
                counters[index].dataset.target = String(value);
            }
        });

        updateConditionChart(total, good, damaged, missing);
        updateLoanSummary(readLoans());

        if (!recentItems) return;

        const latest = [...items].sort((a, b) => {
            const dateA = new Date(a.createdAt || 0).getTime();
            const dateB = new Date(b.createdAt || 0).getTime();
            return dateB - dateA;
        }).slice(0, 5);

        if (latest.length === 0) {
            recentItems.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center;padding:30px 12px;color:#858d9a;">
                        Belum ada data barang. Klik <strong>Tambah barang</strong> untuk mulai mengisi inventaris.
                    </td>
                </tr>`;
            return;
        }

        recentItems.innerHTML = latest.map(item => {
            const condition = String(item.kondisi || "Belum diatur");
            const normalizedCondition = normalized(condition);
            const statusClass = normalizedCondition === "baik" ? "good-status"
                : normalizedCondition === "hilang" ? "missing-status"
                : "warning-status";

            return `
                <tr>
                    <td>${escapeHTML(item.kodeBarang || item.id || "—")}</td>
                    <td><div class="item-name"><span>${escapeHTML(item.namaBarang || "—")}</span></div></td>
                    <td>${escapeHTML(item.kategori || "—")}</td>
                    <td>${number(item.jumlah)}</td>
                    <td><span class="status ${statusClass}">${escapeHTML(condition)}</span></td>
                    <td>${escapeHTML(item.lokasi || "—")}</td>
                    <td>${escapeHTML(item.lantai || "—")}</td>
                </tr>`;
        }).join("");
    }

    // Sidebar di layar kecil.
    if (mobileMenu && sidebar) {
        mobileMenu.addEventListener("click", () => sidebar.classList.toggle("open"));
    }

    // Menu yang tersedia diarahkan ke halaman terkait.
    document.querySelectorAll(".nav-link").forEach(link => {
        link.addEventListener("click", event => {
            const href = link.getAttribute("href") || "#";

            if (link.dataset.comingSoon === "true" || href === "#") {
                event.preventDefault();
                showNotification("Menu ini belum tersedia pada versi frontend saat ini.");
                if (window.innerWidth <= 650 && sidebar) sidebar.classList.remove("open");
                return;
            }

            document.querySelectorAll(".nav-link").forEach(item => item.classList.remove("active"));
            link.classList.add("active");

            if (window.innerWidth <= 650 && sidebar) sidebar.classList.remove("open");
        });
    });

    // Tombol "Lihat Detail/Lihat Semua" sesuai panel
    document.querySelectorAll(".outline-button").forEach(button => {
        button.addEventListener("click", () => {
            if (button.closest(".loan-panel")) {
                window.location.href = "Data_peminjaman.html";
            } else {
                window.location.href = "Semua_barang.html";
            }
        });
    });

    // Profil pengguna
    function setUserInfo() {
        SIIBS.auth.fillUserInfo();
    }

        

    // Tombol tambah pada dashboard menuju form tambah barang.
    if (addButton) {
        addButton.addEventListener("click", () => {
            window.location.href = "Tambahbarang.html?from=dashboard";
        });
    }


    if (logoutButton) {
        logoutButton.addEventListener("click", async () => {
            const yes = await SIIBS.ui.confirm({
                title: "Keluar dari SIIBS?",
                message: "Anda akan keluar dari akun ini.",
                confirmText: "Keluar"
            });
            if (yes) SIIBS.auth.logout();
        });
    }

    async function loadData() {
        try {
            [itemsCache, loansCache] = await Promise.all([
                SIIBS.db.list("barang"),
                SIIBS.db.list("peminjaman")
            ]);
        } catch (error) {
            itemsCache = [];
            loansCache = [];
            showNotification(error.message || "Gagal memuat data.");
        }
        renderDashboard();
    }

    // Mode demo: dashboard ikut diperbarui jika data berubah di tab lain.
    if (SIIBS.config.USE_MOCK) {
        window.addEventListener("storage", event => {
            if (event.key === "siibs_barang" || event.key === "siibs_peminjaman") loadData();
        });
    }

    setUserInfo();
    loadData();
});
