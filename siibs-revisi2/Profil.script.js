/* Halaman "Akun Saya": info akun + ubah password. Data lewat SIIBS.auth. */
(function () {
    'use strict';
    if (!SIIBS.auth.requireLogin()) return;
    SIIBS.auth.fillUserInfo({ link: false });

    const $ = id => document.getElementById(id);
    const user = SIIBS.auth.user();
    $('profUsername').textContent = user.username;
    $('profNama').textContent = user.nama;
    $('profRole').textContent = user.role;

    function toast(msg) {
        const t = $('toast');
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(window._siibsToast);
        window._siibsToast = setTimeout(() => t.classList.remove('show'), 2800);
    }

    $('logoutButton')?.addEventListener('click', () => SIIBS.auth.logout());

    $('passwordForm').addEventListener('submit', async e => {
        e.preventDefault();
        const oldPw = $('oldPassword').value;
        const newPw = $('newPassword').value;
        const confirmPw = $('confirmPassword').value;
        const err = $('passwordError');
        err.textContent = '';

        if (!oldPw || !newPw || !confirmPw) { err.textContent = 'Semua kolom wajib diisi.'; return; }
        if (newPw.length < 6) { err.textContent = 'Password baru minimal 6 karakter.'; return; }
        if (newPw !== confirmPw) { err.textContent = 'Konfirmasi password tidak sama.'; return; }
        if (newPw === oldPw) { err.textContent = 'Password baru harus berbeda dari password lama.'; return; }

        $('savePassword').disabled = true;
        try {
            await SIIBS.auth.changePassword(oldPw, newPw);
            $('passwordForm').reset();
            toast('Password berhasil diubah.');
        } catch (ex) {
            err.textContent = ex.message || 'Password tidak dapat diubah.';
        } finally {
            $('savePassword').disabled = false;
        }
    });
})();
