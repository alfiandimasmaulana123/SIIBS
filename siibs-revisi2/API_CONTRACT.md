# Kontrak API SIIBS (untuk tim backend, mis. CodeIgniter 4 + MySQL)

Base URL diatur di `js/config.js` (`API_BASE_URL`, contoh `http://localhost:8080/api`).
Semua body & respons **JSON**. Nama field memakai camelCase persis seperti di bawah (tidak perlu diubah di frontend).

## Format respons
Sukses: `{ "status": true,  "message": "opsional", "data": <objek | array | null> }`
Gagal:  `{ "status": false, "message": "Pesan untuk pengguna", "errors": { "namaField": "pesan" } }` (`errors` opsional, untuk validasi)

| HTTP | Arti | Reaksi frontend |
|---|---|---|
| 200/201 | berhasil | tampilkan data |
| 401 | token tidak ada/kedaluwarsa | hapus sesi, arahkan ke login |
| 403 | role tidak berhak | tampilkan `message` |
| 404 | tidak ditemukan | tampilkan `message` |
| 422 | validasi gagal | tampilkan pesan pertama di `errors`, atau `message` |

## Autentikasi
`POST /auth/login`  body `{ "username", "password" }`
-> `data: { "token": "…", "user": { "username", "nama", "role" } }`
`role` salah satu: `"Admin"`, `"Pengguna"`, `"Kepala Sekolah"`.
Semua endpoint lain: header `Authorization: Bearer <token>`. `username` unik, tidak membedakan huruf besar/kecil. Password harus di-hash (`password_hash`) di server.

`POST /auth/change-password`  body `{ "oldPassword", "newPassword" }` -> 200 bila berhasil; 422 `{ message: "Password lama tidak sesuai." }` bila salah. Berlaku untuk akun yang sedang login.

## Endpoint CRUD (pola sama untuk semua resource)
| Method | Path | Fungsi |
|---|---|---|
| GET | `/{resource}` | daftar (array) |
| GET | `/{resource}/{id}` | satu data |
| POST | `/{resource}` | buat (kembalikan data lengkap + `id`) |
| PUT | `/{resource}/{id}` | ubah (kirim field yang diubah) |
| DELETE | `/{resource}/{id}` | hapus |

`id` dibuat **server** (frontend tidak mengirim `id`/`createdAt`). Server mengisi `createdAt`/`updatedAt` (ISO 8601).

## Resource & field
**barang** `/barang` — (respons juga memuat field baca-saja `dipinjam` & `tersedia`) `id, kodeBarang (boleh kosong: server membuat otomatis BRG-001, BRG-002, …), namaBarang*, kategori*, tanggalPembelian, hargaSatuan, jumlah*, kondisi* (Baik|Rusak|Hilang), lokasi*, lantai, deskripsi, foto`
**kategori** `/kategori` — `id, kode*, nama*, keterangan`
**ruangan** `/ruangan` — `id, kode*, nama*, lantai*, penanggungJawab, keterangan`
**peminjaman** `/peminjaman` — `id, namaPeminjam*, namaBarang*, lokasi, lantai, jumlah*, tanggalPinjam*, tanggalKembali*, peminjamUsername (diisi SERVER dari token), jamPinjam* (HH:MM), jamKembali* (HH:MM, batas kembali), status* (Pengajuan|Sedang Dipinjam|Belum Dikembalikan|Selesai|Ditolak), tanggalAktualKembali, jamAktualKembali`
**mutasi** `/mutasi` — `id, kodeBarang, namaBarang, lokasiAsal, lokasiTujuan*, tanggal, keterangan`
**pengguna** `/pengguna` (hanya Admin) — `id, username* (unik), nama*, role* (Admin|Pengguna|Kepala Sekolah), password` (`password` hanya dikirim saat membuat akun baru atau mengganti password; **server tidak pernah mengembalikan password** di respons; saat PUT tanpa `password` berarti tidak diubah; simpan sebagai hash)
**kondisi** `/kondisi` — `id, nama* (unik), keterangan, sistem` (`sistem: true` = bawaan Baik/Rusak/Hilang: tidak boleh diubah/dihapus; kondisi yang masih dipakai barang tidak boleh dihapus; ganti nama => barang ikut diperbarui). `barang.kondisi` harus berupa `nama` dari resource ini.
**aktivitas** `/aktivitas` (hanya GET; Admin & Kepala Sekolah) — `id, waktu (ISO), username, nama, role, aksi (Masuk|Menambah|Mengubah|Menghapus), objek, ringkasan`, terbaru dulu. **Dicatat oleh server** pada setiap login dan setiap POST/PUT/DELETE.
**penghapusan** `/penghapusan` — `id, kodeBarang, namaBarang, jumlah*, alasan* (Rusak berat|Tidak layak pakai|Hilang|Usang|Lainnya), tanggal, keterangan`
`lokasi` & `lantai` pada peminjaman disalin dari barang yang dipinjam (frontend mengisinya otomatis saat barang dipilih; server sebaiknya mengisi/menimpa dari data barang).
`foto` (barang): string. Frontend mengirim **data URL JPEG** (sudah diperkecil, ±50–200 KB). Backend boleh menyimpannya sebagai file dan mengembalikan **URL** pada field yang sama; frontend menampilkan keduanya lewat `<img src>`.
(* = wajib. Barang dirujuk lewat `kodeBarang`/`namaBarang` seperti pada versi frontend; disarankan nanti diganti relasi `barangId`.)

## Aturan bisnis yang HARUS dikerjakan server
**Rujukan barang = `kodeBarang` (bukan nama)**
Beberapa baris barang boleh **senama** (mis. "Kursi Siswa" di Lantai 1, 2, dan 3 — masing-masing satu baris dengan kode & lokasi sendiri). Karena itu `peminjaman`, `mutasi`, dan `penghapusan` merujuk barang lewat **`kodeBarang`** (unik); `namaBarang` hanya salinan untuk ditampilkan. Server menghitung `dipinjam`/`tersedia`, memindahkan lokasi, dan mengurangi jumlah **per baris barang**, bukan per nama. (Data lama tanpa `kodeBarang` dicocokkan lewat nama sebagai cadangan.) Di database sebaiknya memakai foreign key `barang_id`.

**Stok & peminjaman**
- `dipinjam` = total `jumlah` peminjaman aktif (status Sedang Dipinjam / Belum Dikembalikan / Terlambat) untuk barang itu; `tersedia = jumlah − dipinjam`. Kembalikan keduanya pada `GET /barang` dan `/barang/{id}`.
- `POST /peminjaman` (dan `PUT` yang membuat status aktif, mis. "Setujui") harus ditolak **422** bila `jumlah` > `tersedia` (abaikan peminjaman itu sendiri saat PUT). Pesan contoh: `Stok Printer Epson yang tersedia hanya 2 unit.` Tolak juga bila `tanggalKembali` < `tanggalPinjam`, atau barang tidak ada.
- **Waktu (tanggal + jam)**: batas kembali = `tanggalKembali` + `jamKembali` (zona waktu sekolah, mis. Asia/Jakarta). `jamPinjam` dan `jamKembali` **wajib** pada peminjaman baru (format `HH:MM`) -> 422 bila kosong/salah format. Tolak juga bila waktu kembali <= waktu pinjam (`Waktu kembali tidak boleh sebelum waktu pinjam.`). Peminjaman lama tanpa jam dianggap berlaku sampai 23:59.
- **Jam sebenarnya diambil dari jam SERVER**, bukan dari klien: saat status menjadi Selesai (dikembalikan), server mengisi `tanggalAktualKembali` + `jamAktualKembali` dan tidak mempercayai nilai dari browser. Disarankan server juga mengembalikan `keterlambatanMenit` (read-only): untuk yang masih dipinjam = menit sejak batas kembali; untuk yang sudah selesai = selisih jam kembali sebenarnya dengan batas (0 = tepat waktu). Frontend menghitungnya sendiri bila field ini tidak ada.
- **Terlambat**: peminjaman berstatus Sedang Dipinjam/Belum Dikembalikan yang SEKARANG sudah melewati batas `tanggalKembali` + `jamKembali` dikembalikan dengan `status: "Terlambat"` (dihitung saat dibaca, tidak perlu disimpan). Frontend juga menghitungnya sendiri.
- Role **Pengguna**: `GET /peminjaman` hanya mengembalikan miliknya; pada `POST` server MENGABAIKAN `namaPeminjam`/`status` dari klien — `peminjamUsername` & `namaPeminjam` dari akun pada token, `status` selalu "Pengajuan".

**Mutasi & penghapusan = catatan transaksi (tidak ada PUT/DELETE)**
- `POST /mutasi`: server mengisi `kodeBarang`, `namaBarang`, `lokasiAsal` dari data barang (bukan dari klien); tolak 422 bila `lokasiTujuan` tidak terdaftar di `/ruangan` atau sama dengan lokasi barang saat ini. Lalu ubah `lokasi` barang.
- `POST /penghapusan`: tolak 422 bila `jumlah` > `jumlah` barang. Lalu kurangi `jumlah` barang (0 → `kondisi = "Hilang"`).

**Integritas data master**
- `POST/PUT /barang`: `kategori` harus ada di `/kategori`, `kondisi` di `/kondisi`, `lokasi` di `/ruangan` (nama persis, tidak membedakan huruf besar/kecil) -> 422 bila tidak. Saran: ganti jadi relasi (`kategoriId`, `kondisiId`, `ruanganId`) di database; frontend cukup menampilkan namanya.
- `DELETE /kategori/{id}` dan `DELETE /ruangan/{id}` -> ditolak (**422/409**) bila masih dipakai barang. Pesan contoh: `Kategori "Elektronik" masih dipakai 4 barang.`
- `PUT /kategori/{id}` ganti `nama` -> barang yang memakainya ikut menyesuaikan. `PUT /ruangan/{id}` ganti `nama`/`lantai` -> `lokasi` & `lantai` pada barang dan peminjaman ikut menyesuaikan.
- `POST /mutasi` mengubah `lokasi` **dan `lantai`** barang (lantai diambil dari ruangan tujuan).

**Impor barang dari Excel/CSV**
Frontend membaca file di browser, memvalidasi per baris, lalu memanggil `POST /barang` satu per satu (hasil gagal dilaporkan per baris). Jika ingin satu permintaan saja, boleh disediakan `POST /barang/bulk` (body: array barang; respons: `{ created: n, errors: [{ row, message }] }`) — beri tahu frontend agar dialihkan. Hanya Admin.

**Lainnya**
Di mode mock, aturan ini dijalankan frontend (`afterCreate` di `js/siibs-core.js`). Pada backend nyata:
1. `POST /mutasi` -> ubah `lokasi` barang terkait menjadi `lokasiTujuan`.
2. `POST /penghapusan` -> kurangi `jumlah` barang; jika menjadi 0, set `kondisi = "Hilang"`.
3. `kodeBarang` unik (barang), `kode` unik (kategori, ruangan) -> 422 bila ganda.
4. Peminjaman: `jumlah` tidak boleh melebihi stok; ubah status lewat `PUT` (`Setujui` -> "Sedang Dipinjam", `Tolak` -> "Ditolak", `Tandai kembali` -> "Selesai" + `tanggalAktualKembali`).

## Rekapitulasi per lantai
Halaman Rekapitulasi menjumlahkan barang per **nama** di setiap **lantai** langsung dari `GET /barang` (tidak butuh endpoint khusus). Bila data sangat besar, backend boleh menyediakan `GET /rekapitulasi?q=&kategori=&kondisi=` -> `data: [{ namaBarang, kategori, perLantai: { "Lantai 1": 60, "Lantai 2": 30 }, total }]`; beri tahu frontend agar dialihkan.

## Notifikasi
`GET /notifikasi` -> `data: [{ "type": "info|warn|danger", "text": "…", "detail": "…(opsional)", "href": "Pengajuan.html (opsional)" }]`.
Server menyusun sesuai role: Admin = pengajuan menunggu, peminjaman terlambat, barang rusak/hilang, barang yang seluruhnya sedang dipinjam; Kepala Sekolah = sama tanpa aksi persetujuan; Pengguna = hanya miliknya. Jumlah item menjadi angka pada ikon lonceng.

## QR barang
QR berisi alamat `Detail_barang.html?id={id}` (atau `kodeBarang` bila dibuka tanpa server). Tidak perlu endpoint khusus.

## Hak akses per role (server wajib menegakkan)
| Aksi | Admin | Pengguna | Kepala Sekolah |
|---|---|---|---|
| GET semua resource | ✓ | ✓ | ✓ |
| POST/PUT/DELETE barang, kategori, ruangan, mutasi, penghapusan | ✓ | ✗ | ✗ |
| CRUD `/pengguna` (kelola akun) | ✓ | ✗ | ✗ |
| CRUD `/kondisi` | ✓ | ✗ | ✗ |
| GET `/aktivitas` | ✓ | ✓ | ✗ |
| `POST /auth/change-password` (akun sendiri) | ✓ | ✓ | ✓ |
| POST peminjaman (mengajukan) | ✓ | ✓ | ✗ |
| PUT status peminjaman (setujui/tolak/kembali) | ✓ | ✗ | ✗ |

## CORS (jika frontend & API beda alamat)
Izinkan origin frontend, metode `GET, POST, PUT, DELETE, OPTIONS`, dan header `Authorization, Content-Type`. Di CodeIgniter 4 gunakan filter CORS.

## Catatan opsional
Daftar saat ini mengembalikan semua data. Bila jumlah data besar, tambahkan `?page=&perPage=&q=` dan `meta: { page, perPage, total }` — beri tahu frontend agar halaman barang disesuaikan.
