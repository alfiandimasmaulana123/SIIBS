
document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const list = document.getElementById("accountList");
    const message = document.getElementById("message");

    const user = SIIBS.auth.user();

    if (!user || String(user.role).toLowerCase() !== "admin") {
        document.body.innerHTML =
            "<h2>Akses ditolak. Halaman ini khusus Admin.</h2>";
        return;
    }

    const accounts = JSON.parse(
        localStorage.getItem("siibs_pengguna") || "[]"
    );

    function render() {
        list.innerHTML = "";

        accounts.forEach(account => {
            const username = String(account.username || "").trim().toLowerCase();

            const blocked =
                localStorage.getItem("siibs_login_blocked_" + username) === "1";

            const row = document.createElement("tr");

            const values = [
                account.username,
                account.nama,
                account.role,
                blocked ? "TERBLOKIR" : "Aktif"
            ];

            values.forEach((value, index) => {
                const cell = document.createElement("td");
                cell.textContent = value || "-";

                if (index === 3) {
                    cell.className = blocked
                        ? "status-blocked"
                        : "status-active";
                }

                row.appendChild(cell);
            });

            const action = document.createElement("td");
            const button = document.createElement("button");

            button.className = "btn-unblock";
            button.textContent = blocked ? "Buka Blokir" : "Tidak Terblokir";
            button.disabled = !blocked;

            button.addEventListener("click", () => {
                if (account.username.toLowerCase() ===
                    String(user.username).toLowerCase()) {
                    message.textContent =
                        "Admin tidak perlu membuka blokir akunnya sendiri melalui menu ini.";
                    return;
                }

                localStorage.removeItem(
                    "siibs_login_attempts_" + username
                );

                localStorage.removeItem(
                    "siibs_login_blocked_" + username
                );

                message.textContent =
                    "Blokir akun " + account.username + " berhasil dibuka.";

                render();
            });

            action.appendChild(button);
            row.appendChild(action);
            list.appendChild(row);
        });
    }

    render();
});
