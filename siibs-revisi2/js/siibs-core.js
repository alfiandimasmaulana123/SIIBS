/* =====================================================================
   SIIBS CORE — lapisan Auth + Data yang dipakai SEMUA halaman
   ---------------------------------------------------------------------
   Halaman tidak boleh lagi memakai localStorage/sessionStorage langsung.
   Semuanya lewat:
       SIIBS.auth.*   (login, logout, user, role)
       SIIBS.db.*     (list, get, create, update, remove)  -> async

   Mode MOCK  : disimpan di localStorage (untuk demo/pengembangan frontend)
   Mode REAL  : memanggil API backend (lihat API_CONTRACT.md)
   ===================================================================== */
(function () {
    "use strict";

    const CFG = Object.assign({ USE_MOCK: true, API_BASE_URL: "" }, window.SIIBS_CONFIG);
    const MOCK = window.SIIBS_MOCK || { seed: {} };
    const API = String(CFG.API_BASE_URL || "").replace(/\/+$/, "");

    // Nama resource -> path endpoint backend.
    const RESOURCES = {
        barang: "/barang",
        peminjaman: "/peminjaman",
        kategori: "/kategori",
        ruangan: "/ruangan",
        mutasi: "/mutasi",
        penghapusan: "/penghapusan",
        pengguna: "/pengguna",
        peminjam: "/peminjam",
        kondisi: "/kondisi",
        aktivitas: "/aktivitas"
    };

    /* ---------------------------------------------------------------
       UTIL
    --------------------------------------------------------------- */
    const esc = v => String(v ?? "").replace(/[&<>"']/g, c =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const norm = v => String(v ?? "").trim().toLocaleLowerCase("id-ID");

    /* ---------------------------------------------------------------
       ATURAN BISNIS
       Dipakai UI & mock. Backend WAJIB menerapkan aturan yang sama
       (lihat API_CONTRACT.md bagian "Aturan bisnis").
    --------------------------------------------------------------- */
    const ACTIVE_LOAN = ["sedang dipinjam", "belum dikembalikan", "terlambat"];
    const OVERDUE_CANDIDATE = ["sedang dipinjam", "belum dikembalikan"];

    const todayStr = () => {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    };

    const rules = {
        today: todayStr,

        /** Peminjaman yang barangnya sedang keluar (mengurangi stok tersedia). */
        isActiveLoan: l => ACTIVE_LOAN.includes(norm(l.status)),

        /** Jam lokal sekarang, format HH:MM. */
        nowTime: () => {
            const d = new Date();
            return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
        },

        /** Waktu lokal dari tanggal (YYYY-MM-DD) + jam (HH:MM); tanpa jam dipakai `fallback`. */
        at: (tanggal, jam, fallback) => (tanggal ? new Date(`${tanggal}T${jam || fallback}:00`) : null),

        /** Batas waktu kembali. Data lama yang belum punya jam dianggap berlaku sampai akhir hari (23:59). */
        dueAt: l => rules.at(l.tanggalKembali, l.jamKembali, "23:59"),

        /** Terlambat = masih dipinjam dan SEKARANG sudah melewati batas tanggal + jam kembali. */
        isOverdue(l) {
            const due = rules.dueAt(l);
            return OVERDUE_CANDIDATE.includes(norm(l.status)) && !!due && new Date() > due;
        },

        /** Lama keterlambatan saat ini, dalam menit (0 bila belum terlambat). */
        overdueMinutes: l => (rules.isOverdue(l) ? Math.max(1, Math.floor((new Date() - rules.dueAt(l)) / 60000)) : 0),

        /** 135 -> "2 jam 15 menit"; 3000 -> "2 hari 2 jam"; < 1 -> "". */
        durationText(min) {
            if (!(min >= 1)) return "";
            const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
            if (d) return `${d} hari` + (h ? ` ${h} jam` : "");
            if (h) return `${h} jam` + (m ? ` ${m} menit` : "");
            return `${m} menit`;
        },
        overdueText: l => rules.durationText(rules.overdueMinutes(l)),
        overdueDays: l => Math.floor(rules.overdueMinutes(l) / 1440),

        /** Untuk peminjaman yang sudah selesai: berapa menit pengembalian melewati batas (0 = tepat waktu). */
        returnedLateMinutes(l) {
            if (!["selesai", "dikembalikan"].includes(norm(l.status)) || !l.tanggalAktualKembali) return 0;
            const due = rules.dueAt(l), actual = rules.at(l.tanggalAktualKembali, l.jamAktualKembali, "23:59");
            return due && actual && actual > due ? Math.floor((actual - due) / 60000) : 0;
        },

        /** Status yang ditampilkan: "Terlambat" dihitung otomatis dari tanggal. */
        displayStatus: l => (rules.isOverdue(l) ? "Terlambat" : (l.status || "")),

        /** Apakah `ref` (peminjaman/mutasi/dll) menunjuk barang `b`? Utamakan kodeBarang yang unik;
            nama hanya dipakai bila rujukan tidak punya kode (data lama), karena beberapa barang bisa senama
            (mis. "Kursi Siswa" di tiap lantai). */
        sameBarang: (b, ref) => ref.kodeBarang
            ? norm(ref.kodeBarang) === norm(b.kodeBarang)
            : norm(ref.namaBarang) === norm(b.namaBarang),

        /** Jumlah unit suatu barang yang sedang dipinjam (opsional: abaikan satu peminjaman). */
        borrowed(barang, loans, excludeId) {
            return loans
                .filter(l => rules.isActiveLoan(l) && rules.sameBarang(barang, l) && String(l.id) !== String(excludeId))
                .reduce((sum, l) => sum + (Number(l.jumlah) || 0), 0);
        },

        /** Stok tersedia = jumlah barang - yang sedang dipinjam. */
        available: (barang, loans, excludeId) => Math.max(0, (Number(barang.jumlah) || 0) - rules.borrowed(barang, loans, excludeId)),

        /** Pengguna biasa hanya melihat peminjamannya sendiri; Admin & Kepala Sekolah melihat semua. */
        visibleLoans(loans, user) {
            if (!user || user.role !== "Pengguna") return loans;
            return loans.filter(l => l.peminjamUsername
                ? norm(l.peminjamUsername) === norm(user.username)
                : norm(l.namaPeminjam) === norm(user.nama));
        }
    };

    /* ---------------------------------------------------------------
       AUTH
    --------------------------------------------------------------- */
    const SESSION = { flag: "siibs_logged_in", username: "siibs_username", role: "siibs_role", name: "siibs_name", token: "siibs_token" };

    const ROLE_CLASS = { "Admin": "role-admin", "Pengguna": "role-pengguna", "Kepala Sekolah": "role-kepsek" };

    function saveSession(user, token) {
        sessionStorage.setItem(SESSION.flag, "true");
        sessionStorage.setItem(SESSION.username, user.username);
        sessionStorage.setItem(SESSION.name, user.nama || "");
        sessionStorage.setItem(SESSION.role, user.role);
        if (token) sessionStorage.setItem(SESSION.token, token);
    }

    function clearSession() {
        Object.values(SESSION).forEach(k => sessionStorage.removeItem(k));
        sessionStorage.removeItem("siibs_flash_message");
    }

    const auth = {
        isLoggedIn: () => sessionStorage.getItem(SESSION.flag) === "true",

        user() {
            if (!auth.isLoggedIn()) return null;
            const username = sessionStorage.getItem(SESSION.username) || "";
            return {
                username,
                nama: sessionStorage.getItem(SESSION.name) || username,
                role: sessionStorage.getItem(SESSION.role) || "Pengguna"
            };
        },

        /** Login. Mengembalikan objek user, atau melempar Error(pesan). */
        async login(username, password) {
            if (CFG.USE_MOCK) {
                const u = mread("pengguna").find(x => norm(x.username) === norm(username) && x.password === password);
                if (!u) throw new Error("Username atau password yang Anda masukkan salah.");
                const user = { username: u.username, nama: u.nama, role: u.role };
                saveSession(user, "mock-token");
                logActivity("Masuk", "Akun", "Login berhasil", user);
                return user;
            }
            // Kontrak: POST /auth/login -> { status, data: { token, user:{username,nama,role} } }
            const data = await request("POST", "/auth/login", { username, password }, { auth: false });
            saveSession(data.user, data.token);
            return data.user;
        },

        /** Ubah password akun yang sedang login. Melempar Error(pesan) bila gagal. */
        async changePassword(oldPassword, newPassword) {
            if (CFG.USE_MOCK) {
                const me = auth.user();
                const rows = mread("pengguna");
                const row = rows.find(x => norm(x.username) === norm(me.username));
                if (!row || row.password !== oldPassword) throw new Error("Password lama tidak sesuai.");
                mwrite("pengguna", rows.map(x => x === row ? { ...x, password: newPassword, updatedAt: now() } : x));
                return;
            }
            // Kontrak: POST /auth/change-password { oldPassword, newPassword }
            await request("POST", "/auth/change-password", { oldPassword, newPassword });
        },

        logout() {
            clearSession();
            window.location.replace("login.html");
        },

        /** Panggil di awal setiap halaman terlindungi. false = sedang diarahkan ke login. */
        requireLogin() {
            if (auth.isLoggedIn()) return true;
            window.location.replace("login.html");
            return false;
        },

        /** Batasi halaman untuk role tertentu, mis. requireRole(["Admin"]). */
        requireRole(roles, redirect) {
            if (!auth.requireLogin()) return false;
            if (roles.includes(auth.user().role)) return true;
            sessionStorage.setItem("siibs_flash_message", "Anda tidak memiliki akses ke halaman tersebut.");
            window.location.replace(redirect || "Dashboard.html");
            return false;
        },

        /** Hanya Admin yang boleh menambah / mengubah / menghapus data master. */
        canWrite: () => (auth.user() || {}).role === "Admin",

        /** Isi #userName, #userRole, #userAvatar dan beri class role pada <body>. */
        fillUserInfo(options) {
            const u = auth.user();
            if (!u) return;
            // Klik area profil di header -> halaman "Akun Saya" (kecuali di halaman itu sendiri).
            const box = document.getElementById("userName")?.closest(".user-profile");
            if (box && !(options && options.link === false) && !box.dataset.linked) {
                box.dataset.linked = "1";
                box.style.cursor = "pointer";
                box.title = "Akun saya";
                box.addEventListener("click", () => { window.location.href = "Profil.html"; });
            }
            const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            set("userName", u.nama);
            set("userRole", u.role);
            set("userAvatar", u.nama.slice(0, 2).toUpperCase());
            document.body.classList.add(ROLE_CLASS[u.role] || "role-pengguna");
        }
    };

    /* ---------------------------------------------------------------
       DATA — MODE REAL (API backend)
    --------------------------------------------------------------- */
    async function request(method, path, body, opts) {
        const headers = { Accept: "application/json" };
        const token = sessionStorage.getItem(SESSION.token);
        if (token && !(opts && opts.auth === false)) headers.Authorization = "Bearer " + token;
        if (body !== undefined) headers["Content-Type"] = "application/json";

        let res;
        try {
            res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
        } catch (e) {
            throw new Error("Tidak dapat terhubung ke server. Periksa koneksi atau alamat API.");
        }

        let json = null;
        try { json = await res.json(); } catch (e) { /* respons tanpa body */ }

        if (res.status === 401 && !(opts && opts.auth === false)) {
            clearSession();
            window.location.replace("login.html");
            throw new Error("Sesi berakhir. Silakan login kembali.");
        }
        if (!res.ok || (json && json.status === false)) {
            const err = new Error((json && json.message) || ("Permintaan gagal (" + res.status + ")."));
            err.errors = json && json.errors;   // { namaField: "pesan" } untuk validasi 422
            throw err;
        }
        return json ? json.data : null;
    }

    const realDb = {
        list: r => request("GET", RESOURCES[r]),
        get: (r, id) => request("GET", RESOURCES[r] + "/" + encodeURIComponent(id)),
        create: (r, p) => request("POST", RESOURCES[r], p),
        update: (r, id, p) => request("PUT", RESOURCES[r] + "/" + encodeURIComponent(id), p),
        remove: async (r, id) => { await request("DELETE", RESOURCES[r] + "/" + encodeURIComponent(id)); }
    };

    /* ---------------------------------------------------------------
       DATA — MODE MOCK (localStorage)
    --------------------------------------------------------------- */
    const ID_PREFIX = { peminjaman: "PJM-", kategori: "KAT-", ruangan: "RNG-", mutasi: "MUT-", penghapusan: "HPS-" };
    const mkey = r => "siibs_" + r;   // kunci lama dipertahankan agar data lama tetap terbaca

    function mread(r) {
        if (localStorage.getItem(mkey(r)) === null && MOCK.seed[r]) {
            localStorage.setItem(mkey(r), JSON.stringify(MOCK.seed[r]));
        }
        try {
            const v = JSON.parse(localStorage.getItem(mkey(r)) || "[]");
            return Array.isArray(v) ? v : [];
        } catch (e) { return []; }
    }
    const mwrite = (r, rows) => localStorage.setItem(mkey(r), JSON.stringify(rows));
    const now = () => new Date().toISOString();
    // ID harus UNIK walau banyak data dibuat dalam milidetik yang sama (mis. impor Excel ratusan baris);
    // ID kembar membuat ubah/hapus mengenai beberapa baris sekaligus. Di backend nyata: auto-increment/UUID.
    let idSeq = 0;
    function newId(r) {
        const rows = mread(r), make = n => (ID_PREFIX[r] ? ID_PREFIX[r] + String(n).slice(-8) : n);
        let n;
        do {
            const t = Date.now();
            idSeq = t > idSeq ? t : idSeq + 1;
            n = idSeq;
        } while (rows.some(x => String(x.id) === String(make(n))));
        return make(n);
    }
    const sameId = (a, b) => String(a.id) === String(b) || String(a.kodeBarang) === String(b);

    /* Validasi yang di backend nyata dilakukan SERVER (respons 422 + pesan). */
    function fail(message, field) {
        const err = new Error(message);
        if (field) err.errors = { [field]: message };
        throw err;
    }

    const findBarang = (list, rec) => list.find(x => rules.sameBarang(x, rec));

    function validateMock(r, rec, selfId) {
        if (r === "barang" && !mread("kondisi").some(k => norm(k.nama) === norm(rec.kondisi))) {
            fail("Kondisi tidak terdaftar. Pilih dari daftar Kondisi Barang.", "kondisi");
        }
        if (r === "barang") {
            if (!mread("kategori").some(k => norm(k.nama) === norm(rec.kategori))) fail("Kategori tidak terdaftar. Pilih dari daftar Kategori.", "kategori");
            if (!mread("ruangan").some(x => norm(x.nama) === norm(rec.lokasi))) fail("Lokasi tidak terdaftar. Pilih dari daftar Ruangan.", "lokasi");
        }
        if (r === "peminjaman") {
            const b = findBarang(mread("barang"), rec);
            if (!b) fail("Barang tidak ditemukan di inventaris.", "kodeBarang");
            // Peminjaman baru: data barang diambil dari inventaris, bukan dari isian pengguna.
            if (selfId === undefined) { rec.kodeBarang = b.kodeBarang; rec.namaBarang = b.namaBarang; rec.lokasi = b.lokasi; rec.lantai = b.lantai; }
            const qty = Number(rec.jumlah) || 0;
            if (qty < 1) fail("Jumlah minimal 1.", "jumlah");
            // Jam wajib pada peminjaman baru agar keterlambatan bisa dihitung sampai level jam/menit.
            if (selfId === undefined) {
                if (!rec.jamPinjam) fail("Jam pinjam wajib diisi.", "jamPinjam");
                if (!rec.jamKembali) fail("Jam kembali wajib diisi.", "jamKembali");
            }
            const jamOk = j => !j || /^([01]\d|2[0-3]):[0-5]\d$/.test(j);
            if (!jamOk(rec.jamPinjam)) fail("Format jam pinjam tidak valid (HH:MM).", "jamPinjam");
            if (!jamOk(rec.jamKembali)) fail("Format jam kembali tidak valid (HH:MM).", "jamKembali");
            const start = rules.at(rec.tanggalPinjam, rec.jamPinjam, "00:00"), end = rules.at(rec.tanggalKembali, rec.jamKembali, "23:59");
            if (start && end && end <= start) fail("Waktu kembali tidak boleh sebelum waktu pinjam.", "tanggalKembali");
            // Pengajuan & peminjaman aktif harus muat di stok tersedia.
            if (!["selesai", "ditolak"].includes(norm(rec.status))) {
                const avail = rules.available(b, mread("peminjaman"), selfId);
                if (qty > avail) {
                    fail(`Stok ${b.namaBarang} yang tersedia hanya ${avail} unit (total ${b.jumlah}, sedang dipinjam ${b.jumlah - avail}).`, "jumlah");
                }
            }
        }
        if (r === "mutasi") {
            const b = findBarang(mread("barang"), rec);
            if (!b) fail("Barang tidak ditemukan di inventaris.", "namaBarang");
            if (!rec.lokasiTujuan) fail("Lokasi tujuan wajib diisi.", "lokasiTujuan");
            if (!mread("ruangan").some(x => norm(x.nama) === norm(rec.lokasiTujuan))) fail("Lokasi tujuan tidak terdaftar.", "lokasiTujuan");
            if (norm(rec.lokasiTujuan) === norm(b.lokasi)) fail(`Barang sudah berada di ${b.lokasi}. Pilih lokasi tujuan yang berbeda.`, "lokasiTujuan");
            // Data asal diambil dari barang, bukan dari input pengguna.
            rec.kodeBarang = b.kodeBarang; rec.namaBarang = b.namaBarang; rec.lokasiAsal = b.lokasi;
        }
        if (r === "penghapusan") {
            const b = findBarang(mread("barang"), rec);
            if (!b) fail("Barang tidak ditemukan di inventaris.", "namaBarang");
            const qty = Number(rec.jumlah) || 0;
            if (qty < 1) fail("Jumlah minimal 1.", "jumlah");
            if (qty > (Number(b.jumlah) || 0)) fail(`Jumlah penghapusan (${qty}) melebihi stok ${b.namaBarang} (${b.jumlah} unit).`, "jumlah");
            rec.kodeBarang = b.kodeBarang; rec.namaBarang = b.namaBarang;
        }
    }

    // Mutasi, penghapusan & riwayat aktivitas = catatan transaksi: tidak boleh diubah/dihapus (menjaga konsistensi stok).
    const IMMUTABLE = ["mutasi", "penghapusan", "aktivitas"];

    /* RIWAYAT AKTIVITAS (mock). Di backend nyata dicatat oleh SERVER (siapa, kapan, apa). */
    const OBJEK = { barang: "Barang", peminjaman: "Peminjaman", kategori: "Kategori", ruangan: "Ruangan", mutasi: "Mutasi",
                    penghapusan: "Penghapusan", pengguna: "Pengguna", kondisi: "Kondisi" };

    function ringkas(r, rec) {
        if (r === "barang") return `${rec.namaBarang} (${rec.kodeBarang})`;
        if (r === "peminjaman") return `${rec.namaPeminjam} — ${rec.namaBarang} ×${rec.jumlah}`;
        if (r === "mutasi") return `${rec.namaBarang}: ${rec.lokasiAsal} → ${rec.lokasiTujuan}`;
        if (r === "penghapusan") return `${rec.namaBarang} ×${rec.jumlah} (${rec.alasan || "-"})`;
        if (r === "pengguna") return `${rec.username} (${rec.role})`;
        return rec.nama || String(rec.id);
    }

    function logActivity(aksi, objek, ringkasan, who) {
        const me = who || auth.user();
        if (!me) return;
        const rows = mread("aktivitas");
        rows.unshift({ id: Date.now() + Math.random(), waktu: now(), username: me.username, nama: me.nama, role: me.role, aksi, objek, ringkasan });
        mwrite("aktivitas", rows.slice(0, 500));
    }

    /* ATURAN BISNIS YANG DI MODE MOCK DIKERJAKAN OLEH FRONTEND.
       Saat backend siap, aturan ini HARUS dikerjakan server (lihat API_CONTRACT.md):
       - Mutasi dibuat      -> lokasi barang berubah ke lokasiTujuan
       - Penghapusan dibuat -> jumlah barang berkurang; jika 0 -> kondisi "Hilang" */
    function afterCreate(r, rec) {
        const match = it => rules.sameBarang(it, rec);
        if (r === "mutasi" && rec.lokasiTujuan) {
            const room = mread("ruangan").find(x => norm(x.nama) === norm(rec.lokasiTujuan));
            mwrite("barang", mread("barang").map(it => match(it)
                ? { ...it, lokasi: rec.lokasiTujuan, lantai: room ? room.lantai : it.lantai, updatedAt: now() } : it));
        }
        if (r === "penghapusan" && rec.jumlah) {
            const qty = Number(rec.jumlah) || 0;
            mwrite("barang", mread("barang").map(it => {
                if (!match(it)) return it;
                const left = Math.max(0, (Number(it.jumlah) || 0) - qty);
                return { ...it, jumlah: left, kondisi: left === 0 ? "Hilang" : it.kondisi, updatedAt: now() };
            }));
        }
    }

    // Server sungguhan tidak pernah mengembalikan password; mock meniru perilaku itu.
    const pub = (r, row) => {
        if (r !== "pengguna" || !row) return row;
        const { password, ...rest } = row;
        return rest;
    };

    // Server menyertakan `dipinjam` & `tersedia` pada setiap barang; mock meniru itu.
    function withStock(r, row) {
        if (r !== "barang" || !row) return row;
        const dipinjam = rules.borrowed(row, mread("peminjaman"));
        return { ...row, dipinjam, tersedia: Math.max(0, (Number(row.jumlah) || 0) - dipinjam) };
    }
    const out = (r, row) => withStock(r, pub(r, row));

    const mockDb = {
        async list(r) {
            // Data peminjam diambil langsung dari API MySQL.
            if (r === "peminjam") {
                return request("GET", RESOURCES.peminjam);
            }

            // Resource lainnya tetap menggunakan MOCK.
            return mread(r).map(x => out(r, x));
        },
        async get(r, id) {
            const row = mread(r).find(x => sameId(x, id));
            if (!row) throw new Error("Data tidak ditemukan.");
            return out(r, row);
        },
        async create(r, payload) {
            const rec = { ...payload, id: payload.id ?? newId(r), createdAt: now() };
            validateMock(r, rec);
            mwrite(r, [rec, ...mread(r)]);
            afterCreate(r, rec);
            if (OBJEK[r]) logActivity("Menambah", OBJEK[r], ringkas(r, rec));
            return out(r, rec);
        },
        async update(r, id, payload) {
            if (IMMUTABLE.includes(r)) throw new Error("Catatan transaksi tidak dapat diubah.");
            const current = mread(r).find(x => sameId(x, id));
            if (!current) throw new Error("Data tidak ditemukan.");
            if (r === "kondisi" && current.sistem) throw new Error("Kondisi bawaan tidak dapat diubah.");
            validateMock(r, { ...current, ...payload }, current.id);
            const updated = { ...current, ...payload, id: current.id, updatedAt: now() };
            mwrite(r, mread(r).map(x => sameId(x, id) ? updated : x));
            // Ganti nama kondisi -> barang yang memakainya ikut diperbarui (di DB asli: relasi/foreign key).
            if (r === "kondisi" && updated.nama !== current.nama) {
                mwrite("barang", mread("barang").map(b => norm(b.kondisi) === norm(current.nama) ? { ...b, kondisi: updated.nama } : b));
            }
            // Ganti nama kategori -> barang ikut diperbarui (di DB asli: relasi/foreign key).
            if (r === "kategori" && updated.nama !== current.nama) {
                mwrite("barang", mread("barang").map(b => norm(b.kategori) === norm(current.nama) ? { ...b, kategori: updated.nama } : b));
            }
            // Ganti nama/lantai ruangan -> lokasi & lantai pada barang dan peminjaman ikut diperbarui.
            if (r === "ruangan" && (updated.nama !== current.nama || updated.lantai !== current.lantai)) {
                const fix = x => norm(x.lokasi) === norm(current.nama) ? { ...x, lokasi: updated.nama, lantai: updated.lantai } : x;
                mwrite("barang", mread("barang").map(fix));
                mwrite("peminjaman", mread("peminjaman").map(fix));
            }
            if (OBJEK[r]) logActivity("Mengubah", OBJEK[r], ringkas(r, updated) + (payload.status ? ` (status: ${payload.status})` : ""));
            return out(r, updated);
        },
        async remove(r, id) {
            if (IMMUTABLE.includes(r)) throw new Error("Catatan transaksi tidak dapat dihapus.");
            const current = mread(r).find(x => sameId(x, id));
            if (r === "kondisi" && current) {
                if (current.sistem) throw new Error("Kondisi bawaan tidak dapat dihapus.");
                const used = mread("barang").filter(b => norm(b.kondisi) === norm(current.nama)).length;
                if (used) throw new Error(`Kondisi "${current.nama}" masih dipakai ${used} barang.`);
            }
            if (r === "kategori" && current) {
                const used = mread("barang").filter(b => norm(b.kategori) === norm(current.nama)).length;
                if (used) throw new Error(`Kategori "${current.nama}" masih dipakai ${used} barang.`);
            }
            if (r === "ruangan" && current) {
                const used = mread("barang").filter(b => norm(b.lokasi) === norm(current.nama)).length;
                if (used) throw new Error(`Ruangan "${current.nama}" masih dipakai ${used} barang.`);
            }
            mwrite(r, mread(r).filter(x => !sameId(x, id)));
            if (current && OBJEK[r]) logActivity("Menghapus", OBJEK[r], ringkas(r, current));
        }
    };

    /* ---------------------------------------------------------------
       EKSPOR
    --------------------------------------------------------------- */
    window.SIIBS = {
        config: CFG,
        esc, norm,
        rules,
        api: { request },
        auth,
        db: CFG.USE_MOCK ? mockDb : realDb
    };
})();
