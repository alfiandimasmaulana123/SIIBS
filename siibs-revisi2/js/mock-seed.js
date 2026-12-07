/* =====================================================================
   DATA DEMO (MOCK) — hanya dipakai saat USE_MOCK = true
   ---------------------------------------------------------------------
   Saat backend siap: set USE_MOCK = false di js/config.js, lalu file ini
   boleh dihapus (beserta tag <script> -nya). Password di bawah hanya untuk
   demo; jangan pernah menyimpan password di frontend pada versi produksi.
   ===================================================================== */
// Tanggal "n hari dari hari ini" (format YYYY-MM-DD, zona waktu lokal)
function daysFromNow(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

window.SIIBS_MOCK = {
    seed: {
        "kondisi": [
            { "id": 1, "nama": "Baik",   "keterangan": "Berfungsi normal", "sistem": true },
            { "id": 2, "nama": "Rusak",  "keterangan": "Perlu perbaikan atau tidak berfungsi", "sistem": true },
            { "id": 3, "nama": "Hilang", "keterangan": "Tidak ditemukan", "sistem": true }
        ],
        "aktivitas": [],
        "pengguna": [
            { "id": 1, "username": "admin",  "password": "admin123",  "nama": "Administrator",  "role": "Admin" },
            { "id": 2, "username": "guru",   "password": "guru123",   "nama": "Guru Pengguna",  "role": "Pengguna" },
            { "id": 3, "username": "kepsek", "password": "kepsek123", "nama": "Kepala Sekolah", "role": "Kepala Sekolah" }
        ],
        "kategori": [
            {
                "id": "KAT-001",
                "kode": "ELK",
                "nama": "Elektronik",
                "keterangan": "Peralatan elektronik & IT"
            },
            {
                "id": "KAT-002",
                "kode": "FRN",
                "nama": "Furniture",
                "keterangan": "Meja, kursi, lemari"
            },
            {
                "id": "KAT-003",
                "kode": "ATK",
                "nama": "ATK",
                "keterangan": "Alat tulis kantor & kertas"
            },
            {
                "id": "KAT-004",
                "kode": "PRL",
                "nama": "Peralatan",
                "keterangan": "Alat olahraga & laboratorium"
            },
            {
                "id": "KAT-005",
                "kode": "KDR",
                "nama": "Kendaraan",
                "keterangan": "Kendaraan operasional"
            }
        ],
        "ruangan": [
            {
                "id": "RNG-001",
                "kode": "LAB-KOMP",
                "nama": "Lab Komputer",
                "lantai": "Lantai 2",
                "penanggungJawab": "Bambang S., S.Kom",
                "keterangan": "Laboratorium Komputer & Jaringan"
            },
            {
                "id": "RNG-002",
                "kode": "R-GURU",
                "nama": "Ruang Guru",
                "lantai": "Lantai 1",
                "penanggungJawab": "Siti Rahma, S.Pd",
                "keterangan": "Ruang Guru Utama"
            },
            {
                "id": "RNG-003",
                "kode": "R-TU",
                "nama": "Ruang TU",
                "lantai": "Lantai 1",
                "penanggungJawab": "Agus Pratama",
                "keterangan": "Kantor Tata Usaha"
            },
            {
                "id": "RNG-004",
                "kode": "R-8A",
                "nama": "Ruang 8A",
                "lantai": "Lantai 2",
                "penanggungJawab": "Wali Kelas 8A",
                "keterangan": "Ruang Kelas 8A"
            },
            { "id": 5, "kode": "R-AULA", "nama": "Aula", "lantai": "Lantai 3", "penanggungJawab": "Waka Sarana", "keterangan": "Aula serbaguna lantai 3", "createdAt": "2026-03-10T08:00:00.000Z" }
        ],
        "barang": [
            {
                "id": 1718000001,
                "kodeBarang": "BRG-001",
                "namaBarang": "Komputer Desktop",
                "kategori": "Elektronik",
                "tanggalPembelian": "2026-01-15",
                "hargaSatuan": 8500000,
                "jumlah": 10,
                "kondisi": "Baik",
                "lokasi": "Lab Komputer",
                "lantai": "Lantai 2",
                "deskripsi": "PC Core i5 untuk lab multimedia",
                "createdAt": "2026-01-15T08:00:00.000Z"
            },
            {
                "id": 1718000002,
                "kodeBarang": "BRG-002",
                "namaBarang": "Kursi Siswa",
                "kategori": "Furniture",
                "tanggalPembelian": "2026-02-10",
                "hargaSatuan": 275000,
                "jumlah": 30,
                "kondisi": "Baik",
                "lokasi": "Ruang 8A",
                "lantai": "Lantai 2",
                "deskripsi": "Kursi kayu standar kelas",
                "createdAt": "2026-02-10T09:30:00.000Z"
            },
            {
                "id": 1718000003,
                "kodeBarang": "BRG-003",
                "namaBarang": "Printer Epson",
                "kategori": "Elektronik",
                "tanggalPembelian": "2026-03-01",
                "hargaSatuan": 3200000,
                "jumlah": 2,
                "kondisi": "Rusak",
                "lokasi": "Ruang TU",
                "lantai": "Lantai 1",
                "deskripsi": "Printer L3110 perlu servis head",
                "createdAt": "2026-03-01T11:15:00.000Z"
            },
            { "id": 1718000004, "kodeBarang": "BRG-004", "namaBarang": "Proyektor LCD", "kategori": "Elektronik", "tanggalPembelian": "2026-03-10", "hargaSatuan": 4500000, "jumlah": 3, "kondisi": "Baik", "lokasi": "Ruang Guru", "lantai": "Lantai 1", "deskripsi": "Proyektor untuk ruang kelas dan aula", "createdAt": "2026-03-10T08:00:00.000Z" },
            { "id": 1718000005, "kodeBarang": "BRG-005", "namaBarang": "Kursi Siswa", "kategori": "Furniture", "tanggalPembelian": "2026-02-01", "hargaSatuan": 275000, "jumlah": 60, "kondisi": "Baik", "lokasi": "Ruang Guru", "lantai": "Lantai 1", "deskripsi": "Kursi siswa lantai 1", "createdAt": "2026-02-01T08:00:00.000Z" },
            { "id": 1718000006, "kodeBarang": "BRG-006", "namaBarang": "Kursi Siswa", "kategori": "Furniture", "tanggalPembelian": "2026-02-01", "hargaSatuan": 275000, "jumlah": 100, "kondisi": "Baik", "lokasi": "Aula", "lantai": "Lantai 3", "deskripsi": "Kursi siswa lantai 3", "createdAt": "2026-02-01T08:00:00.000Z" }
        ],
        "peminjaman": [
            // Tanggal dibuat relatif terhadap hari ini agar contoh "Terlambat" selalu terlihat.
            { "id": "PJM-100001", "namaPeminjam": "Ahmad Fauzi (Guru)", "kodeBarang": "BRG-001", "namaBarang": "Komputer Desktop", "lokasi": "Lab Komputer", "lantai": "Lantai 2", "jumlah": 1, "tanggalPinjam": daysFromNow(-14), "jamPinjam": "08:00", "tanggalKembali": daysFromNow(-7), "jamKembali": "15:00", "status": "Sedang Dipinjam", "createdAt": new Date().toISOString() },
            { "id": "PJM-100002", "namaPeminjam": "Nurul Hidayah (Siswa)", "kodeBarang": "BRG-004", "namaBarang": "Proyektor LCD", "lokasi": "Ruang Guru", "lantai": "Lantai 1", "jumlah": 1, "tanggalPinjam": daysFromNow(0), "jamPinjam": "07:30", "tanggalKembali": daysFromNow(1), "jamKembali": "17:00", "status": "Pengajuan", "createdAt": new Date().toISOString() },
            { "id": "PJM-100003", "namaPeminjam": "Guru Pengguna", "peminjamUsername": "guru", "kodeBarang": "BRG-002", "namaBarang": "Kursi Siswa", "lokasi": "Ruang 8A", "lantai": "Lantai 2", "jumlah": 5, "tanggalPinjam": daysFromNow(-1), "jamPinjam": "07:00", "tanggalKembali": daysFromNow(5), "jamKembali": "15:00", "status": "Sedang Dipinjam", "createdAt": new Date().toISOString() }
        ]
    }
};
