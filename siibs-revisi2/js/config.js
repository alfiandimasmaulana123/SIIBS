
/* =====================================================================
   KONFIGURASI SIIBS
   Mode MOCK  : memakai data simulasi browser.
   Mode REAL  : memakai API CodeIgniter dan database MySQL.
   ===================================================================== */

window.SIIBS_CONFIG = {
    // Jangan ubah ke false sebelum endpoint backend selesai diuji.
    USE_MOCK: true,

    // Alamat API CodeIgniter.
    API_BASE_URL: "http://127.0.0.1:8080/api",

    // Batas waktu permintaan API (30 detik).
    REQUEST_TIMEOUT: 30000
};
