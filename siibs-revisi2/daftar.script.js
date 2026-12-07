
document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const form = document.getElementById("registerForm");
    const message = document.getElementById("message");
    const button = document.getElementById("registerButton");

    function showMessage(text, type) {
        message.textContent = text;
        message.className = type;
    }

    function normalize(value) {
        return String(value || "").trim().toLowerCase();
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();

        if (window.SIIBS_CONFIG?.USE_MOCK !== true) {
            showMessage(
                "Pendaftaran melalui backend belum dikonfigurasi.",
                "error"
            );
            return;
        }

        const nama = document.getElementById("nama").value.trim();
        const username = normalize(
            document.getElementById("username").value
        );
        const password = document.getElementById("password").value;
        const confirmPassword =
            document.getElementById("confirmPassword").value;

        if (!nama || !username || !password || !confirmPassword) {
            showMessage("Semua kolom wajib diisi.", "error");
            return;
        }

        if (username.length < 3) {
            showMessage("Username minimal 3 karakter.", "error");
            return;
        }

        if (!/^[a-z0-9._-]+$/.test(username)) {
            showMessage(
                "Username hanya boleh menggunakan huruf kecil, angka, titik, garis bawah, dan tanda minus.",
                "error"
            );
            return;
        }

        if (password.length < 8) {
            showMessage("Password minimal 8 karakter.", "error");
            return;
        }

        if (password !== confirmPassword) {
            showMessage("Konfirmasi password tidak cocok.", "error");
            return;
        }

        button.disabled = true;
        button.textContent = "Memproses...";

        try {
            // Memastikan data seed pengguna sudah dimuat.
            await SIIBS.db.list("pengguna");

            const accounts = JSON.parse(
                localStorage.getItem("siibs_pengguna") || "[]"
            );

            if (!Array.isArray(accounts)) {
                throw new Error("Data akun tidak valid.");
            }

            const exists = accounts.some(account =>
                normalize(account.username) === username
            );

            if (exists) {
                showMessage(
                    "Username sudah digunakan. Silakan gunakan username lain.",
                    "error"
                );
                return;
            }

            const newAccount = {
                id: Date.now(),
                nama: nama,
                username: username,
                password: password,
                role: "Pengguna"
            };

            accounts.push(newAccount);

            localStorage.setItem(
                "siibs_pengguna",
                JSON.stringify(accounts)
            );

            showMessage(
                "Pendaftaran berhasil! Silakan masuk menggunakan akun baru.",
                "success"
            );

            form.reset();

            setTimeout(() => {
                window.location.href = "login.html";
            }, 1500);

        } catch (error) {
            showMessage(
                error.message || "Pendaftaran gagal. Silakan coba kembali.",
                "error"
            );
        } finally {
            button.disabled = false;
            button.textContent = "Buat Akun";
        }
    });
});
