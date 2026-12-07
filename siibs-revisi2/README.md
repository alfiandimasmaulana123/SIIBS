# SIIBS Frontend — Sistem Informasi Inventaris Barang Sekolah
SMK Wachid Hasyim Surabaya · HTML + CSS + JavaScript murni (tanpa build tool)

## Menjalankan
Buka lewat server lokal (bukan klik dua kali file), mis. ekstensi *Live Server* VS Code, atau:
```bash
python -m http.server 8000     # lalu buka http://localhost:8000/login.html
```
Akun demo (mode mock): `admin / admin123` · `guru / guru123` · `kepsek / kepsek123`

## Struktur
Setiap halaman punya tiga file sendiri, seperti `login`:
```
login.html  +  login.script.js  +  login.style.css
Kategori.html  +  Kategori.script.js  +  Kategori.style.css      (juga Kondisi, Ruangan, Pengguna, Laporan, dst.)
```
Setiap halaman **mandiri**: file `.script.js` berisi logika halaman itu sendiri (untuk halaman modul: konfigurasi + logika tabel/form di satu file) dan `.style.css` berisi seluruh gayanya. Tidak ada lagi file `modules.*`.
Konsekuensinya, perbaikan pada logika/gaya yang sama (mis. cara tabel mengurutkan) perlu dilakukan di tiap halaman yang memakainya (Data_peminjaman, Pengajuan, Pengembalian, Riwayat_peminjaman, Mutasi_barang, Penghapusan, Ruangan, Kategori, Kondisi, Pengguna, Aktivitas, Laporan).

Berkas bersama:
```
js/config.js        <- SATU-SATUNYA file yang diubah saat backend siap
js/siibs-core.js    <- lapisan Auth (SIIBS.auth) + Data (SIIBS.db) + aturan bisnis (SIIBS.rules)
js/siibs-ui.js      <- dialog konfirmasi (SIIBS.ui.confirm) + notifikasi lonceng
js/siibs-nav.js     <- MENU NAVIGASI di semua halaman (satu daftar menu; sidebar tetap + laci ☰ di HP)
js/xlsx-lite.js     <- pembuat file Excel (.xlsx) tanpa library
js/xlsx-read.js     <- pembaca file Excel (.xlsx) & CSV tanpa library (untuk impor)
js/vendor/qrcode.js <- pembuat QR (qrcode-generator, lisensi MIT)
js/mock-seed.js     <- data & akun demo (hapus saat backend siap)
siibs-core.css      <- gaya bersama semua halaman (role, dialog, notifikasi)
```

Halaman lain: `Detail_barang.html` (detail + foto + QR), `Profil.html` (akun saya & ubah password; klik nama di header). Laporan bisa **Cetak / Simpan PDF** dan **Ekspor Excel**.

## Menyambungkan ke backend (3 langkah)
1. Buka `js/config.js`: `USE_MOCK: false` dan isi `API_BASE_URL`.
2. Backend mengikuti **API_CONTRACT.md** (endpoint, field, format respons).
3. Hapus `js/mock-seed.js` dan tag `<script>`-nya dari HTML (opsional, hanya berisi data/akun demo).

Semua halaman memanggil `SIIBS.db.list/get/create/update/remove` dan `SIIBS.auth.login/logout`. Tidak ada lagi akses `localStorage` langsung di halaman.

## Role (tampilan)
| Role | Hak di UI |
|---|---|
| Admin | Semua fitur |
| Pengguna | Lihat data, ajukan peminjaman |
| Kepala Sekolah | Hanya lihat (read-only) |

Pembatasan di frontend hanya kosmetik. **Backend wajib memeriksa role di setiap endpoint.**

## Perubahan dari versi sebelumnya
- Struktur file: setiap halaman punya `.html` + `.script.js` + `.style.css` sendiri (mandiri, tanpa file bersama antarhalaman selain folder `js/` dan `siibs-core.css`).
- Lapisan data & auth terpusat (`js/siibs-core.js`); data demo & password tidak lagi tertanam di login/dashboard.
- Fitur **Ubah barang** (`Tambahbarang.html?id=...`) dan halaman **Kategori** ditambahkan.
- Role Admin/Pengguna/Kepala Sekolah; role tidak lagi disimpan di `localStorage`.
- Peminjaman kini mencatat **Lokasi & Lantai** barang (dipilih dari data barang, terisi otomatis); dashboard "Barang Terbaru" menampilkan kolom **Lantai**.
- Ditambahkan: halaman **Detail barang**, **upload foto** barang, **Manajemen pengguna**, **Ubah password**, **Lupa password** (arahan hubungi Admin), dan **cetak laporan ke PDF**.
- Aturan stok: peminjaman ditolak bila melebihi stok tersedia; status **Terlambat** otomatis; Pengguna hanya melihat peminjamannya sendiri (nama peminjam otomatis); mutasi & penghapusan divalidasi dan menjadi catatan tetap (tidak dapat diubah/dihapus).
- Notifikasi (ikon lonceng) berisi peringatan nyata + angka; dialog konfirmasi bergaya sistem; judul kolom tabel bisa diklik untuk mengurutkan.
- Halaman **Kondisi Barang** (kondisi tambahan selain Baik/Rusak/Hilang) dan **Riwayat Aktivitas** (siapa melakukan apa & kapan; Admin & Kepala Sekolah).
- Kode barang dibuat otomatis (BRG-00N); **QR code** + cetak label di Detail Barang; **Ekspor Excel (.xlsx)** di Laporan.
- **Impor barang dari Excel (.xlsx) / CSV** + tombol **Template** di halaman Semua Barang (Admin): tiap baris divalidasi, yang bermasalah dilewati dan dilaporkan dengan nomor barisnya.
- Kategori & Ruangan yang masih dipakai barang tidak bisa dihapus; ganti nama/lantai otomatis memperbarui barang & peminjaman; mutasi ikut memindahkan lantai.
- Halaman **Rekapitulasi**: jumlah tiap barang per lantai + total semua lantai, bisa dicari (mis. "kursi" -> Lantai 1: 60, Lantai 2: 30, Lantai 3: 100, total 190), difilter, diurutkan, dilihat rincian ruangannya, diekspor ke Excel, dan dicetak.
- Peminjaman, mutasi, dan penghapusan kini memilih barang lewat **kode** (unik), sehingga barang senama di banyak lantai tidak saling mengganggu (stok, lokasi, jumlah dihitung per baris).
- Peminjaman mencatat **tanggal + jam** (pinjam, batas kembali, dan jam dikembalikan). Keterlambatan dihitung sampai jam dan menit (mis. "Terlambat 1 jam 30 menit"), tampil di tabel, notifikasi, Riwayat (kolom Dikembalikan: Tepat waktu / Terlambat berapa lama), dan Excel.
- **Menu navigasi tetap** di semua halaman (sidebar kiri; di layar kecil menjadi laci yang dibuka tombol ☰), lengkap dengan akun dan tombol Keluar. Daftar menu hanya ada di satu tempat: `js/siibs-nav.js` — untuk menambah halaman baru cukup menambah satu baris di daftar `MENU` (bisa dibatasi per role).
- **Pesan kesalahan di bawah kolom** pada semua form modul: kolom wajib, batas jumlah/stok, kode ganda, dan kesalahan dari server tampil tepat di bawah kolom yang bermasalah (bingkai merah, kursor otomatis pindah, terhubung ke pembaca layar lewat `aria-invalid`/`aria-describedby`); pesan hilang begitu kolomnya diperbaiki.
- **Aksesibilitas form:** setiap label terhubung ke isiannya (`for`/`id`), sehingga pembaca layar membacakan nama kolom dan klik pada label memindahkan kursor ke kolomnya. Audit otomatis (axe-core) pada 22 halaman dan form: 0 pelanggaran.
- Login memakai **username** (bukan email).
- Logo dikompres (1,3 MB -> ±150 KB). Tiga README digabung menjadi satu.
- Style inline di JS dipindah ke class CSS.

## Catatan
- Dashboard menghitung tiga kondisi bawaan (Baik/Rusak/Hilang); kondisi tambahan ikut terhitung di total tetapi belum punya irisan sendiri pada grafik.
- Hanya halaman Dashboard yang memiliki sidebar; halaman lain memakai header dan tombol "Kembali ke Dashboard".
- Daftar data dipaginasi di sisi klien; bila data besar, minta backend memaginasi (lihat API_CONTRACT).
- Reset password oleh Admin dilakukan lewat halaman Pengguna (ubah akun, isi password baru).
