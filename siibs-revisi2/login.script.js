
/* =====================================================
   SIIBS LOGIN SCRIPT
   Revisi: validasi, remember username, dan pembatasan
   percobaan login untuk MODE MOCK.
===================================================== */

document.addEventListener("DOMContentLoaded", function () {
    if (!window.SIIBS || !SIIBS.auth) {
        alert("Sistem SIIBS belum berhasil dimuat. Periksa file JavaScript.");
        return;
    }

    // Jika sudah login, langsung ke dashboard.
    if (SIIBS.auth.isLoggedIn()) {
        window.location.replace("Dashboard.html");
        return;
    }

    const loginForm = document.getElementById("loginForm");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const togglePassword = document.getElementById("togglePassword");
    const loginButton = document.getElementById("loginButton");
    const buttonText = document.getElementById("buttonText");
    const loginMessage = document.getElementById("loginMessage");
    const usernameError = document.getElementById("usernameError");
    const passwordError = document.getElementById("passwordError");
    const forgotPassword = document.getElementById("forgotPassword");
    const rememberInput = document.getElementById("remember");

    // Enam kegagalan = lebih dari lima kali percobaan gagal.
    const MAX_ATTEMPTS = 6;

    // Penghitung browser hanya untuk simulasi/mock, bukan keamanan produksi.
    const IS_MOCK = window.SIIBS_CONFIG?.USE_MOCK === true;
    const ATTEMPT_PREFIX = "siibs_login_attempts_";
    const BLOCK_PREFIX = "siibs_login_blocked_";

    function normalizeUsername(value) {
        return String(value || "").trim().toLowerCase();
    }

    function attemptKey(username) {
        return ATTEMPT_PREFIX + normalizeUsername(username);
    }

    function blockKey(username) {
        return BLOCK_PREFIX + normalizeUsername(username);
    }

    function showMessage(message, type = "error") {
        loginMessage.className = "login-message " + type;
        loginMessage.textContent = message;
    }

    function clearMessage() {
        loginMessage.className = "login-message";
        loginMessage.textContent = "";
    }

    function setLoading(loading) {
        loginButton.disabled = loading;
        loginButton.classList.toggle("loading", loading);
        buttonText.textContent = loading ? "Memproses..." : "Masuk";
    }

    function clearFieldErrors() {
        usernameError.textContent = "";
        passwordError.textContent = "";
        usernameInput.style.borderColor = "";
        passwordInput.style.borderColor = "";
    }

    function validateUsername(username) {
        return /^[A-Za-z0-9._-]{3,}$/.test(username);
    }

    function getMockAttempts(username) {
        return Number(localStorage.getItem(attemptKey(username)) || 0);
    }

    function isMockBlocked(username) {
        return IS_MOCK && localStorage.getItem(blockKey(username)) === "1";
    }

    function blockMockAccount(username) {
        localStorage.setItem(blockKey(username), "1");
    }

    function clearMockAttempts(username) {
        localStorage.removeItem(attemptKey(username));
        localStorage.removeItem(blockKey(username));
    }

    function showBlockedMessage() {
        showMessage(
            "Akun ini telah diblokir karena terlalu banyak percobaan login yang gagal. Silakan hubungi Admin sekolah untuk meminta bantuan membuka blokir atau mengatur ulang password.",
            "error"
        );
        loginButton.disabled = true;
    }

    // Tampilkan / sembunyikan password.
    if (togglePassword) {
        togglePassword.addEventListener("click", function () {
            const show = passwordInput.type === "password";
            passwordInput.type = show ? "text" : "password";
            togglePassword.innerHTML = show
                ? '<i class="fa-regular fa-eye-slash"></i>'
                : '<i class="fa-regular fa-eye"></i>';
            togglePassword.setAttribute(
                "aria-label",
                show ? "Sembunyikan password" : "Tampilkan password"
            );
        });
    }

    // Hapus pesan kesalahan saat pengguna mengetik.
    usernameInput.addEventListener("input", function () {
        usernameError.textContent = "";
        usernameInput.style.borderColor = "";
        clearMessage();
    });

    passwordInput.addEventListener("input", function () {
        passwordError.textContent = "";
        passwordInput.style.borderColor = "";
        clearMessage();
    });

    // Pulihkan username yang pernah disimpan.
    const savedUsername = localStorage.getItem("siibs_username");
    if (savedUsername) {
        usernameInput.value = savedUsername;
        rememberInput.checked = true;
    }

    // Periksa apakah akun mock sudah diblokir.
    function checkCurrentBlock() {
        const username = normalizeUsername(usernameInput.value);
        if (username && isMockBlocked(username)) {
            showBlockedMessage();
            return true;
        }
        loginButton.disabled = false;
        return false;
    }

    usernameInput.addEventListener("change", function () {
        checkCurrentBlock();
    });

    // Proses login.
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        clearFieldErrors();
        clearMessage();

        const username = usernameInput.value.trim();

        // Jangan trim password: spasi bisa saja bagian dari password.
        const password = passwordInput.value;

        let valid = true;

        if (!username) {
            usernameError.textContent = "Username wajib diisi.";
            usernameInput.style.borderColor = "#dc3545";
            valid = false;
        } else if (!validateUsername(username)) {
            usernameError.textContent =
                "Username minimal 3 karakter dan hanya boleh menggunakan huruf, angka, titik, garis bawah, atau tanda hubung.";
            usernameInput.style.borderColor = "#dc3545";
            valid = false;
        }

        if (!password) {
            passwordError.textContent = "Password wajib diisi.";
            passwordInput.style.borderColor = "#dc3545";
            valid = false;
        }

        if (!valid) return;

        if (isMockBlocked(username)) {
            showBlockedMessage();
            return;
        }

        setLoading(true);

        try {
            await SIIBS.auth.login(username, password);

            // Login berhasil: reset penghitung mock.
            if (IS_MOCK) {
                clearMockAttempts(username);
            }

            if (rememberInput.checked) {
                localStorage.setItem("siibs_username", username);
            } else {
                localStorage.removeItem("siibs_username");
            }

            showMessage("Login berhasil. Mengarahkan ke dashboard...", "success");

            window.setTimeout(function () {
                window.location.href = "Dashboard.html";
            }, 500);

        } catch (error) {
            const message = String(error?.message || "Username atau password salah.");
            const lowerMessage = message.toLowerCase();

            // Jika backend menyatakan akun diblokir, tampilkan informasi admin.
            if (
                lowerMessage.includes("terblokir") ||
                lowerMessage.includes("diblokir") ||
                lowerMessage.includes("locked") ||
                lowerMessage.includes("terkunci")
            ) {
                showMessage(
                    message + " Jika membutuhkan bantuan, silakan hubungi Admin sekolah.",
                    "error"
                );
                return;
            }

            // Penghitung percobaan lokal hanya berlaku pada mode mock.
            if (IS_MOCK) {
                const attempts = getMockAttempts(username) + 1;
                localStorage.setItem(attemptKey(username), String(attempts));

                if (attempts >= MAX_ATTEMPTS) {
                    blockMockAccount(username);
                    showBlockedMessage();
                    return;
                }

                const remaining = MAX_ATTEMPTS - attempts;
                showMessage(
                    "Username atau password salah. Sisa percobaan: " +
                    remaining + " kali sebelum akun mock diblokir.",
                    "error"
                );
            } else {
                // Dalam mode database, server harus mengelola jumlah percobaan.
                showMessage(message, "error");
            }

        } finally {
            if (!isMockBlocked(username)) {
                setLoading(false);
            }
        }
    });

    // Lupa password.
    if (forgotPassword) {
        forgotPassword.addEventListener("click", function (event) {
            event.preventDefault();

            showMessage(
                "Untuk mengatur ulang password, silakan hubungi Admin sekolah. Admin akan membantu memverifikasi akun dan melakukan reset password.",
                "info"
            );
        });
    }

    checkCurrentBlock();
});
