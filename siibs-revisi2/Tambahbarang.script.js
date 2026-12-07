/* =========================================================
   SIIBS - TAMBAH BARANG
   SCRIPT.JS
========================================================= */

document.addEventListener("DOMContentLoaded", () => {

    // Halaman terlindungi: wajib login, dan hanya Admin yang boleh menambah/mengubah barang.
    if (!SIIBS.auth.requireRole(["Admin"], "Semua_barang.html")) return;

    const params = new URLSearchParams(window.location.search);
    const editId = params.get("id");          // ada id => mode UBAH barang
    let editingItem = null;
    const returnPage = params.get("from") === "semua_barang"
        ? "Semua_barang.html"
        : "Dashboard.html";

    /* =====================================================
       ELEMENT
    ====================================================== */

    const form =
        document.getElementById("addItemForm");


    const cancelButton =
        document.getElementById("cancelButton");

    const saveButton =
        document.getElementById("saveButton");

    const toast =
        document.getElementById("toast");

    const toastClose =
        document.getElementById("toastClose");

    const toastTitle =
        document.getElementById("toastTitle");

    const toastMessage =
        document.getElementById("toastMessage");


    /* =====================================================
       INPUT
    ====================================================== */

    const kodeBarang =
        document.getElementById("kodeBarang");

    const namaBarang =
        document.getElementById("namaBarang");

    const kategori =
        document.getElementById("kategori");

    const tanggalPembelian =
        document.getElementById("tanggalPembelian");

    const hargaSatuan =
        document.getElementById("hargaSatuan");

    const jumlah =
        document.getElementById("jumlah");

    const kondisi =
        document.getElementById("kondisi");

    const lokasi =
        document.getElementById("lokasi");

    const lantai =
        document.getElementById("lantai");

    const deskripsi =
        document.getElementById("deskripsi");

    // Kategori & ruangan = data referensi (dimuat dari server/mock oleh init()).
    const masterCache = { siibs_kategori: [], siibs_ruangan: [], siibs_kondisi: [] };
    let barangCache = [];

    function readMaster(key) {
        return masterCache[key] || [];
    }

    const DEFAULT_CATEGORIES = [
        { kode: "ELK", nama: "Elektronik" },
        { kode: "FRN", nama: "Furniture" },
        { kode: "ATK", nama: "ATK" },
        { kode: "PRL", nama: "Peralatan" },
        { kode: "KDR", nama: "Kendaraan" },
        { kode: "LNN", nama: "Lainnya" }
    ];

    const DEFAULT_ROOMS = [
        { kode: "R-GURU", nama: "Ruang Guru", lantai: "Lantai 1" },
        { kode: "R-TU", nama: "Ruang TU", lantai: "Lantai 1" },
        { kode: "LAB-KOMP", nama: "Laboratorium Komputer", lantai: "Lantai 2" },
        { kode: "PERPUS", nama: "Perpustakaan", lantai: "Lantai 2" },
        { kode: "KELAS", nama: "Kelas", lantai: "Lantai 3" },
        { kode: "GDG", nama: "Gudang", lantai: "Lantai 1" },
        { kode: "LNN", nama: "Lainnya", lantai: "Lantai 1" }
    ];

    function fillSelect(select, placeholder, values, valueOf, labelOf) {
        if (!select) return;
        const previous = select.value;
        select.replaceChildren(new Option(placeholder, ""));
        values.forEach(record => {
            const value = valueOf(record);
            if (value) select.add(new Option(labelOf(record), value));
        });
        if ([...select.options].some(option => option.value === previous)) select.value = previous;
    }

    function loadMasterOptions() {
        const categories = readMaster("siibs_kategori");
        const listCategories = categories.length ? categories : DEFAULT_CATEGORIES;
        fillSelect(kategori, "Pilih kategori", listCategories,
            item => item.nama, item => item.kode ? `${item.nama} (${item.kode})` : item.nama);

        const rooms = readMaster("siibs_ruangan");
        const listRooms = rooms.length ? rooms : DEFAULT_ROOMS;
        const conditions = readMaster("siibs_kondisi");
        const listConditions = conditions.length ? conditions : ["Baik", "Rusak", "Hilang"].map(nama => ({ nama }));
        fillSelect(kondisi, "Pilih kondisi", listConditions, item => item.nama, item => item.nama);

        fillSelect(lokasi, "Pilih lokasi", listRooms,
            item => item.nama, item => item.kode ? `${item.nama} (${item.kode})` : item.nama);

        if (lantai) {
            const defaultFloors = ["Lantai 1", "Lantai 2", "Lantai 3", "Lantai 4"];
            const customFloors = rooms.map(item => item.lantai).filter(Boolean);
            const floors = [...new Set([...customFloors, ...defaultFloors])];
            fillSelect(lantai, "Pilih lantai", floors, item => item, item => item);

            const roomFloor = () => {
                const room = listRooms.find(item => item.nama === lokasi.value);
                if (room && room.lantai) {
                    lantai.value = room.lantai;
                }
            };
            lokasi.addEventListener("change", roomFloor);
            if (lokasi.value) roomFloor();
        }
    }

    /* ===== FOTO BARANG =====
       Foto diperkecil di browser (maks. 800 px, JPEG) lalu dikirim sebagai field `foto`
       (data URL). Backend boleh menyimpannya sebagai file dan mengembalikan URL;
       halaman menampilkan keduanya. */
    const fotoInput = document.getElementById("foto");
    const fotoPreview = document.getElementById("fotoPreview");
    const fotoRemove = document.getElementById("fotoRemove");
    const fotoError = document.getElementById("fotoError");
    let fotoData = "";

    function setPhoto(value) {
        fotoData = value || "";
        fotoPreview.hidden = !fotoData;
        fotoRemove.hidden = !fotoData;
        if (fotoData) fotoPreview.src = fotoData;
    }

    function compressImage(file, maxSize = 800, quality = 0.8) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("File tidak dapat dibaca."));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error("File bukan gambar yang valid."));
                img.onload = () => {
                    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);
                    const ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#fff";
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL("image/jpeg", quality));
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    fotoInput.addEventListener("change", async () => {
        fotoError.textContent = "";
        const file = fotoInput.files[0];
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
            fotoError.textContent = "Format harus JPG, PNG, atau WebP.";
            fotoInput.value = "";
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            fotoError.textContent = "Ukuran file maksimal 5 MB.";
            fotoInput.value = "";
            return;
        }
        try {
            setPhoto(await compressImage(file));
        } catch (error) {
            fotoError.textContent = error.message;
            fotoInput.value = "";
        }
    });

    fotoRemove.addEventListener("click", () => {
        setPhoto("");
        fotoInput.value = "";
    });

    function nextBarangCode() {
        const max = barangCache.reduce((m, b) => {
            const hit = /^BRG-(\d+)$/i.exec(String(b.kodeBarang || ""));
            return hit ? Math.max(m, Number(hit[1])) : m;
        }, 0);
        return "BRG-" + String(max + 1).padStart(3, "0");
    }

    async function init() {
        try {
            const [kategori_, ruangan_, barang_, kondisi_] = await Promise.all([
                SIIBS.db.list("kategori"), SIIBS.db.list("ruangan"), SIIBS.db.list("barang"), SIIBS.db.list("kondisi")
            ]);
            masterCache.siibs_kategori = kategori_;
            masterCache.siibs_ruangan = ruangan_;
            masterCache.siibs_kondisi = kondisi_;
            barangCache = barang_;
        } catch (error) {
            showToast(error.message || "Data referensi tidak dapat dimuat.", "Gagal memuat");
        }

        loadMasterOptions();

        // Barang baru: kode dibuat otomatis (BRG-001, BRG-002, ...), tetap bisa diubah.
        if (!editId && !kodeBarang.value) kodeBarang.value = nextBarangCode();

        if (editId) {
            try {
                editingItem = await SIIBS.db.get("barang", editId);
            } catch (error) {
                sessionStorage.setItem("siibs_flash_message", "Barang yang akan diubah tidak ditemukan.");
                window.location.replace("Semua_barang.html");
                return;
            }
            fillFormForEdit(editingItem);
        }
    }

    // Isi form dengan data barang yang diubah.
    function fillFormForEdit(item) {
        const setSelect = (select, value) => {
            if (!value) return;
            if (![...select.options].some(o => o.value === value)) select.add(new Option(value, value));
            select.value = value;
        };
        kodeBarang.value = item.kodeBarang || "";
        namaBarang.value = item.namaBarang || "";
        setSelect(kategori, item.kategori);
        tanggalPembelian.value = item.tanggalPembelian || "";
        hargaSatuan.value = item.hargaSatuan ?? "";
        jumlah.value = item.jumlah ?? "";
        setSelect(kondisi, item.kondisi);
        setSelect(lokasi, item.lokasi);
        setSelect(lantai, item.lantai);
        deskripsi.value = item.deskripsi || "";
        setPhoto(item.foto || "");

        document.title = "Ubah Barang | SIIBS";
        const heading = document.querySelector("header h1");
        if (heading) heading.innerHTML = '<i class="fa-solid fa-pen"></i> Ubah Barang';
        saveButton.innerHTML = '<i class="fa-solid fa-check"></i> Simpan perubahan';
    }

    init();


    /* =====================================================
       DEFAULT DATE
    ====================================================== */

    const today =
        new Date().toISOString().split("T")[0];

    if (tanggalPembelian) {
        tanggalPembelian.max = today;
    }


    /* =====================================================
       GET BARANG
    ====================================================== */

    function getBarang() {
        return barangCache;
    }


    /* =====================================================
       SAVE BARANG
    ====================================================== */

    function saveBarang() { /* tidak dipakai lagi: simpan lewat SIIBS.db */ }


    /* =====================================================
       SHOW TOAST
    ====================================================== */

    function showToast(
        message,
        title = "Berhasil"
    ) {

        toastTitle.textContent =
            title;

        toastMessage.textContent =
            message;

        toast.classList.add("show");

        setTimeout(() => {

            toast.classList.remove("show");

        }, 3500);
    }


    /* =====================================================
       CLOSE TOAST
    ====================================================== */

    if (toastClose) {

        toastClose.addEventListener(
            "click",
            () => {

                toast.classList.remove(
                    "show"
                );

            }
        );

    }


    /* =====================================================
       CLEAR ERROR
    ====================================================== */

    function clearErrors() {

        const groups =
            document.querySelectorAll(
                ".form-group"
            );

        groups.forEach(group => {

            group.classList.remove(
                "error"
            );

        });

        const errors =
            document.querySelectorAll(
                ".error-message"
            );

        errors.forEach(error => {

            error.textContent = "";

        });

    }


    /* =====================================================
       SET ERROR
    ====================================================== */

    function setError(
        input,
        message
    ) {

        const group =
            input.closest(
                ".form-group"
            );

        if (!group) {
            return;
        }

        group.classList.add(
            "error"
        );

        const error =
            group.querySelector(
                ".error-message"
            );

        if (error) {

            error.textContent =
                message;

        }

    }


    /* =====================================================
       VALIDATE
    ====================================================== */

    function validateForm() {

        clearErrors();

        let valid = true;


        /* Kode Barang */

        if (
            kodeBarang.value.trim() === ""
        ) {

            setError(
                kodeBarang,
                "Kode barang wajib diisi."
            );

            valid = false;

        }


        /* Nama Barang */

        if (
            namaBarang.value.trim() === ""
        ) {

            setError(
                namaBarang,
                "Nama barang wajib diisi."
            );

            valid = false;

        }


        /* Kategori */

        if (
            kategori.value === ""
        ) {

            setError(
                kategori,
                "Kategori wajib dipilih."
            );

            valid = false;

        }


        const categories = readMaster("siibs_kategori");
        const listCategories = categories.length ? categories : DEFAULT_CATEGORIES;
        if (!listCategories.some(item => item.nama === kategori.value)) {
            setError(kategori, "Pilih kategori yang valid.");
            valid = false;
        }

        const rooms = readMaster("siibs_ruangan");
        const listRooms = rooms.length ? rooms : DEFAULT_ROOMS;
        if (!listRooms.some(item => item.nama === lokasi.value)) {
            setError(lokasi, "Pilih lokasi ruangan yang valid.");
            valid = false;
        }

        /* Tanggal */

        if (
            tanggalPembelian.value === ""
        ) {

            setError(
                tanggalPembelian,
                "Tanggal pembelian wajib diisi."
            );

            valid = false;

        }


        /* Harga */

        if (
            hargaSatuan.value === "" ||
            Number(hargaSatuan.value) < 0
        ) {

            setError(
                hargaSatuan,
                "Harga satuan tidak valid."
            );

            valid = false;

        }


        /* Jumlah */

        if (
            jumlah.value === "" ||
            Number(jumlah.value) < 1
        ) {

            setError(
                jumlah,
                "Jumlah minimal 1."
            );

            valid = false;

        }


        /* Kondisi */

        if (
            kondisi.value === ""
        ) {

            setError(
                kondisi,
                "Kondisi wajib dipilih."
            );

            valid = false;

        }


        /* Lokasi */

        if (
            lokasi.value === ""
        ) {

            setError(
                lokasi,
                "Lokasi wajib dipilih."
            );

            valid = false;

        }


        /* Lantai */

        if (
            lantai.value === ""
        ) {

            setError(
                lantai,
                "Lantai wajib dipilih."
            );

            valid = false;

        }


        return valid;
    }


   
/* =====================================================
   CHECK DUPLICATE CODE - VALIDASI UNIK
===================================================== */

function normalizeBarangCode(value) {
    return String(value || "")
        .trim()
        .toUpperCase();
}

function isDuplicateCode(code) {
    const normalizedCode = normalizeBarangCode(code);

    return getBarang().some(item => {
        const existingCode = normalizeBarangCode(item.kodeBarang);

        // Saat edit, barang yang sedang diedit tidak dihitung duplikat.
        const sameItem = editingItem &&
            String(item.id) === String(editingItem.id);

        return existingCode === normalizedCode && !sameItem;
    });
}


    /* =====================================================
       FORM SUBMIT
    ====================================================== */

   
/* =====================================================
   FORM SUBMIT - VALIDASI DAN SIMPAN BARANG
===================================================== */

form.addEventListener("submit", async event => {

    event.preventDefault();

    // Cegah pengiriman berulang.
    if (saveButton.disabled) return;

    // Validasi seluruh formulir.
    if (!validateForm()) {
        showToast(
            "Silakan periksa kembali data yang wajib diisi.",
            "Data belum lengkap"
        );
        return;
    }

    // Normalisasi kode barang.
    const code = normalizeBarangCode(kodeBarang.value);

    kodeBarang.value = code;

    if (!code) {
        setError(kodeBarang, "Kode barang wajib diisi.");
        kodeBarang.focus();
        return;
    }

    // Ambil data barang terbaru sebelum memeriksa duplikat.
    try {
        const latestBarang = await SIIBS.db.list("barang");

        if (!Array.isArray(latestBarang)) {
            throw new Error("Format data barang tidak valid.");
        }

        barangCache = latestBarang;

    } catch (error) {
        showToast(
            "Data barang gagal diperiksa. Silakan coba kembali.",
            "Gagal memeriksa kode"
        );
        return;
    }

    // Tolak kode barang yang sudah digunakan.
    if (isDuplicateCode(code)) {

        setError(
            kodeBarang,
            "Kode barang sudah digunakan. Silakan gunakan kode lain."
        );

        kodeBarang.focus();

        showToast(
            "Kode barang sudah terdaftar. Data tidak dapat disimpan.",
            "Gagal menyimpan"
        );

        return;
    }

    // Siapkan data barang.
    const payload = {
        kodeBarang: code,
        namaBarang: namaBarang.value.trim(),
        kategori: kategori.value,
        tanggalPembelian: tanggalPembelian.value,
        hargaSatuan: Number(hargaSatuan.value),
        jumlah: Number(jumlah.value),
        kondisi: kondisi.value,
        lokasi: lokasi.value,
        lantai: lantai.value,
        deskripsi: deskripsi.value.trim(),
        foto: fotoData
    };

    // Aktifkan loading.
    saveButton.disabled = true;
    saveButton.classList.add("loading");
    saveButton.innerHTML =
        '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

    function resetSaveButton() {
        saveButton.disabled = false;
        saveButton.classList.remove("loading");

        saveButton.innerHTML = editingItem
            ? '<i class="fa-solid fa-check"></i> Simpan perubahan'
            : '<i class="fa-solid fa-check"></i> Simpan';
    }

    try {

        // Simpan atau perbarui barang.
        if (editingItem) {

            await SIIBS.db.update(
                "barang",
                editingItem.id ?? editingItem.kodeBarang,
                payload
            );

        } else {

            await SIIBS.db.create("barang", payload);

        }

        // Muat ulang daftar barang setelah berhasil.
        barangCache = await SIIBS.db.list("barang");

        const message = editingItem
            ? "Barang berhasil diperbarui."
            : "Barang berhasil ditambahkan.";

        sessionStorage.setItem("siibs_flash_message", message);

        showToast(message, "Data berhasil disimpan");

        // Jangan aktifkan kembali tombol karena halaman akan berpindah.
        setTimeout(() => {
            window.location.href = "Semua_barang.html";
        }, 900);

    } catch (error) {

        resetSaveButton();

        // Tangani pesan duplikat dari backend.
        const errorText = [
            error.message || "",
            ...(error.errors ? Object.values(error.errors) : [])
        ].join(" ").toLowerCase();

        if (
            errorText.includes("duplicate") ||
            errorText.includes("already exists") ||
            errorText.includes("sudah digunakan") ||
            errorText.includes("sudah terdaftar") ||
            errorText.includes("1062")
        ) {

            setError(
                kodeBarang,
                "Kode barang sudah digunakan. Gunakan kode lain."
            );

            kodeBarang.focus();

            showToast(
                "Kode barang sudah terdaftar dan tidak dapat digunakan kembali.",
                "Kode barang duplikat"
            );

        } else {

            showToast(
                error.message || "Data barang gagal disimpan.",
                "Gagal menyimpan"
            );

        }

    }

});


    /* =====================================================
       CANCEL
    ====================================================== */

    cancelButton.addEventListener(
        "click",
        async () => {
            const confirmCancel = await SIIBS.ui.confirm({
                title: "Batalkan pengisian?",
                message: "Data yang sudah Anda isi pada form ini tidak akan disimpan.",
                confirmText: "Ya, batalkan",
                cancelText: "Lanjut mengisi"
            });

            if (confirmCancel) {

                form.reset();

                window.location.href = returnPage;

            }

        }
    );




    /* =====================================================
       FORMAT HARGA
    ====================================================== */

    hargaSatuan.addEventListener(
        "input",
        () => {

            if (
                hargaSatuan.value < 0
            ) {

                hargaSatuan.value = 0;

            }

        }
    );


    /* =====================================================
       JUMLAH
    ====================================================== */

    jumlah.addEventListener(
        "input",
        () => {

            if (
                jumlah.value < 1
            ) {

                jumlah.value = 1;

            }

        }
    );


    /* =====================================================
       UPPERCASE KODE BARANG
    ====================================================== */

    kodeBarang.addEventListener(
        "input",
        () => {

            kodeBarang.value =
                kodeBarang.value.toUpperCase();

        }
    );


    /* =====================================================
       REMOVE ERROR WHEN USER TYPES
    ====================================================== */

    const inputs =
        document.querySelectorAll(
            "input, select, textarea"
        );

    inputs.forEach(input => {

        input.addEventListener(
            "input",
            () => {

                const group =
                    input.closest(
                        ".form-group"
                    );

                if (group) {

                    group.classList.remove(
                        "error"
                    );

                    const error =
                        group.querySelector(
                            ".error-message"
                        );

                    if (error) {

                        error.textContent =
                            "";

                    }

                }

            }
        );

        input.addEventListener(
            "change",
            () => {

                const group =
                    input.closest(
                        ".form-group"
                    );

                if (group) {

                    group.classList.remove(
                        "error"
                    );

                }

            }
        );

    });

});