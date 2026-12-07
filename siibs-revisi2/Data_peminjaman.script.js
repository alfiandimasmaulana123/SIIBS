
/* =====================================================================
   SIIBS - DATA PEMINJAMAN
   Perbaikan identitas peminjam:
   1. Nama sama dibedakan dengan NIP/NIS, jenis, kelas, dan status.
   2. Dropdown menyimpan peminjam_id, bukan nama.
   3. Alumni/nonaktif tetap terlihat, tetapi tidak bisa dipilih untuk
      pengajuan baru.
   4. Identitas terisi berdasarkan data peminjam yang dipilih.
   5. Admin dapat mengelola transaksi.
   6. Guru/non-admin hanya dapat mengajukan dan melihat transaksi
      sesuai aturan visibleLoans yang sudah tersedia.
   7. Tanggal dan jam diisi manual.
   ===================================================================== */

window.SIIBS_PAGE = {
    filename: "Data_peminjaman.html",
    title: "Data Peminjaman",
    subtitle: "Kelola seluruh transaksi peminjaman barang",
    icon: "fa-hand-holding",
    key: "siibs_peminjaman",
    mode: "loans"
};

(function initDataPeminjaman() {
    "use strict";

    const $ = id => document.getElementById(id);

    if (!window.SIIBS) {
        console.error("SIIBS belum dimuat. Periksa urutan script HTML.");
        return;
    }

    if (!SIIBS.auth.requireLogin()) return;

    const { db, norm } = SIIBS;
    const resource = "peminjaman";

    let cache = [];
    let borrowers = [];
    let inventory = [];
    let editingId = null;
    let sortState = { key: null, dir: 1 };

    document.body.classList.add("mode-loans");

    if (SIIBS.auth.fillUserInfo) {
        SIIBS.auth.fillUserInfo();
    }

    /* ============================================================
       1. UTILITAS DAN HAK AKSES
       ============================================================ */

    function esc(value) {
        if (value === undefined || value === null || value === "") {
            return "—";
        }
        return SIIBS.esc(String(value));
    }

    function getUser() {
        return SIIBS.auth.user() || {};
    }

    function getRole() {
        const user = getUser();
        return norm(user.role || user.jenis || user.level || "");
    }

    function isAdmin() {
        return getRole() === "admin";
    }

    function isGuru() {
        return getRole() === "guru";
    }

    function toast(message) {
        const element = $("toast");
        if (!element) return;

        element.textContent = message;
        element.classList.add("show");

        clearTimeout(window._siibsToast);
        window._siibsToast = setTimeout(() => {
            element.classList.remove("show");
        }, 3000);
    }

    function showError(error) {
        console.error("SIIBS Data Peminjaman:", error);
        toast(error?.message || "Terjadi kesalahan. Silakan coba kembali.");
    }

    function displayType(value) {
        const type = norm(value);

        if (type === "guru") return "Guru";
        if (type === "siswa") return "Siswa";
        if (type === "alumni") return "Alumni";

        return value || "Tidak diketahui";
    }

    function displayBorrowerStatus(value) {
        const status = norm(value);

        if (status === "aktif" || status === "active") return "Aktif";
        if (status === "alumni" || status === "lulus") return "Alumni";
        if (status === "nonaktif" || status === "tidak aktif") return "Nonaktif";

        return value || "Status belum diatur";
    }

    function isBorrowerActive(borrower) {
        const status = norm(borrower?.status);
        return status === "aktif" || status === "active";
    }

    function isAlumni(borrower) {
        const status = norm(borrower?.status);
        const type = norm(borrower?.jenis_peminjam);

        return status === "alumni" ||
            status === "lulus" ||
            type === "alumni";
    }

    function getBorrowerById(id) {
        return borrowers.find(item => String(item.id) === String(id));
    }

    function getItemByCode(code) {
        return inventory.find(item =>
            String(item.kodeBarang) === String(code)
        );
    }

    function getItemByName(name) {
        return inventory.find(item =>
            norm(item.namaBarang) === norm(name)
        );
    }

    function getAvailableStock(item) {
        if (!item) return 0;

        const value = item.tersedia ?? item.jumlah ?? 0;
        return Math.max(0, Number(value) || 0);
    }

    function getBorrowerIdentity(record) {
        const borrower = getBorrowerById(record.peminjam_id);

        return {
            namaPeminjam:
                borrower?.nama ||
                record.namaPeminjam ||
                "",

            nomorIdentitas:
                borrower?.nomor_identitas ||
                record.nomorIdentitas ||
                record.nomor_identitas ||
                "",

            jenisPeminjam:
                borrower?.jenis_peminjam ||
                record.jenisPeminjam ||
                record.jenis_peminjam ||
                "",

            kelasPeminjam:
                borrower?.kelas ??
                record.kelasPeminjam ??
                record.kelas ??
                "",

            statusPeminjam:
                borrower?.status ||
                record.statusPeminjam ||
                record.status_peminjam ||
                "Tidak diketahui"
        };
    }

    /* ============================================================
       2. MEMUAT DATA
       ============================================================ */

    async function refresh() {
        try {
            const results = await Promise.all([
                db.list(resource),
                db.list("peminjam"),
                db.list("barang")
            ]);

            const loans = Array.isArray(results[0]) ? results[0] : [];
            borrowers = Array.isArray(results[1]) ? results[1] : [];
            inventory = Array.isArray(results[2]) ? results[2] : [];

            cache = loans.map(record => {
                const identity = getBorrowerIdentity(record);
                const item =
                    getItemByCode(record.kodeBarang) ||
                    getItemByName(record.namaBarang);

                return {
                    ...record,
                    ...identity,

                    namaBarang:
                        record.namaBarang ||
                        item?.namaBarang ||
                        "",

                    lokasi:
                        record.lokasi ||
                        item?.lokasi ||
                        "",

                    lantai:
                        record.lantai ||
                        item?.lantai ||
                        ""
                };
            });

            if (SIIBS.rules?.visibleLoans) {
                cache = SIIBS.rules.visibleLoans(cache, getUser());
            }

        } catch (error) {
            cache = [];
            borrowers = [];
            inventory = [];
            showError(error);
        }
    }

    /* ============================================================
       3. STATUS DAN FORMAT TANGGAL
       ============================================================ */

    function shownStatus(record) {
        return SIIBS.rules?.displayStatus
            ? SIIBS.rules.displayStatus(record)
            : (record.status || "Pengajuan");
    }

    function statusOf(record) {
        return norm(shownStatus(record));
    }

    function statusClass(value) {
        const status = norm(value);

        if (
            status.includes("selesai") ||
            status.includes("dikembalikan") ||
            status.includes("kembali")
        ) return "good";

        if (
            status.includes("pengajuan") ||
            status.includes("pending")
        ) return "pending";

        if (
            status.includes("ditolak") ||
            status.includes("terlambat")
        ) return "bad";

        if (status.includes("pinjam")) return "dipinjam";

        return "";
    }

    function formatDateTime(date, time) {
        if (!date) return "—";

        const parsed = new Date(`${date}T00:00:00`);

        const formatted = Number.isNaN(parsed.getTime())
            ? String(date)
            : parsed.toLocaleDateString("id-ID", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });

        return time ? `${formatted}, ${time}` : formatted;
    }

    /* ============================================================
       4. MEMBANGUN FORM
       ============================================================ */

    function formFields() {
        const fields = [
            {
                name: "peminjam_id",
                label: "Pilih Peminjam",
                type: "select",
                required: true
            },
            {
                name: "namaPeminjam",
                label: "Nama Peminjam",
                type: "text",
                readonly: true
            },
            {
                name: "nomorIdentitas",
                label: "NIP / NIS",
                type: "text",
                readonly: true
            },
            {
                name: "jenisPeminjam",
                label: "Jenis Peminjam",
                type: "text",
                readonly: true
            },
            {
                name: "kelasPeminjam",
                label: "Kelas",
                type: "text",
                readonly: true
            },
            {
                name: "statusPeminjam",
                label: "Status Peminjam",
                type: "text",
                readonly: true
            },
            {
                name: "kodeBarang",
                label: "Pilih Barang",
                type: "select",
                required: true
            },
            {
                name: "namaBarang",
                label: "Nama Barang",
                type: "text",
                readonly: true
            },
            {
                name: "lokasi",
                label: "Lokasi Barang",
                type: "text",
                readonly: true
            },
            {
                name: "lantai",
                label: "Lantai",
                type: "text",
                readonly: true
            },
            {
                name: "jumlah",
                label: "Jumlah Barang",
                type: "number",
                required: true
            },
            {
                name: "tanggalPinjam",
                label: "Tanggal Pinjam",
                type: "date",
                required: true
            },
            {
                name: "jamPinjam",
                label: "Jam Pinjam",
                type: "time",
                required: true
            },
            {
                name: "tanggalKembali",
                label: "Tanggal Kembali",
                type: "date",
                required: true
            },
            {
                name: "jamKembali",
                label: "Batas Jam Kembali",
                type: "time",
                required: true
            }
        ];

        if (isAdmin()) {
            fields.push({
                name: "status",
                label: "Status Peminjaman",
                type: "select",
                required: true
            });
        }

        return fields;
    }

    function fieldValue(field, row) {
        if (row && row[field.name] !== undefined && row[field.name] !== null) {
            return row[field.name];
        }

        return "";
    }

    function buildForm(row = null) {
        const fields = formFields();

        $("formFields").innerHTML = fields.map(field => {
            const required = field.required ? "required" : "";
            const value = fieldValue(field, row);

            let input;

            if (field.type === "select") {
                input = `
                    <select id="f_${field.name}" name="${field.name}" ${required}>
                        <option value="">Memuat pilihan...</option>
                    </select>
                `;
            } else {
                input = `
                    <input
                        id="f_${field.name}"
                        name="${field.name}"
                        type="${field.type}"
                        value="${SIIBS.esc(String(value))}"
                        ${required}
                        ${field.readonly ? 'readonly class="is-readonly" placeholder="Terisi berdasarkan pilihan"' : ""}
                        ${field.type === "number" ? 'min="1" step="1"' : ""}
                    >
                `;
            }

            return `
                <div class="field">
                    <label for="f_${field.name}">
                        ${SIIBS.esc(field.label)}${field.required ? " *" : ""}
                    </label>
                    ${input}
                </div>
            `;
        }).join("");

        fillBorrowerSelect(row);
        fillItemSelect(row);
        fillStatusSelect(row);

        if (row) {
            const borrower = getBorrowerById(row.peminjam_id);
            if (borrower) fillBorrowerFields(borrower);
        }
    }

    /* ============================================================
       5. DROPDOWN PEMINJAM
       ============================================================ */

    function fillBorrowerFields(borrower) {
        const values = {
            namaPeminjam: borrower?.nama || "",
            nomorIdentitas: borrower?.nomor_identitas || "",
            jenisPeminjam: borrower
                ? displayType(borrower.jenis_peminjam)
                : "",
            kelasPeminjam: borrower
                ? (
                    norm(borrower.jenis_peminjam) === "siswa"
                        ? (borrower.kelas ?? "")
                        : "—"
                )
                : "",
            statusPeminjam: borrower
                ? displayBorrowerStatus(borrower.status)
                : ""
        };

        Object.entries(values).forEach(([name, value]) => {
            const input = $("formFields").querySelector(`[name="${name}"]`);
            if (input) input.value = value;
        });
    }

    function borrowerOptionLabel(borrower) {
        const name = borrower.nama || "Tanpa nama";
        const identity = borrower.nomor_identitas || "Tanpa NIP/NIS";
        const type = displayType(borrower.jenis_peminjam);
        const status = displayBorrowerStatus(borrower.status);

        const classText = norm(borrower.jenis_peminjam) === "siswa"
            ? ` | Kelas ${borrower.kelas || "Belum diatur"}`
            : "";

        return `${name} | ${identity} | ${type}${classText} | ${status}`;
    }

    function fillBorrowerSelect(row) {
        const select = $("formFields").querySelector('[name="peminjam_id"]');
        if (!select) return;

        select.innerHTML = '<option value="">Pilih identitas peminjam...</option>';

        const sortedBorrowers = [...borrowers].sort((a, b) => {
            const nameCompare = String(a.nama || "").localeCompare(
                String(b.nama || ""),
                "id",
                { sensitivity: "base" }
            );

            if (nameCompare !== 0) return nameCompare;

            return String(a.nomor_identitas || "").localeCompare(
                String(b.nomor_identitas || ""),
                "id",
                { numeric: true }
            );
        });

        sortedBorrowers.forEach(borrower => {
            const option = document.createElement("option");
            option.value = String(borrower.id);
            option.textContent = borrowerOptionLabel(borrower);

            const active = isBorrowerActive(borrower);
            const currentRecordBorrower =
                row && String(row.peminjam_id) === String(borrower.id);

            /*
             * Alumni/nonaktif tetap ditampilkan agar identitasnya dikenali.
             * Namun, tidak dapat dipilih untuk pengajuan baru.
             * Jika sedang mengedit transaksi lama, identitas lamanya tetap
             * dapat ditampilkan agar transaksi tidak kehilangan relasi.
             */
            option.disabled = !active && !currentRecordBorrower;

            select.appendChild(option);
        });

        select.addEventListener("change", () => {
            const borrower = getBorrowerById(select.value);
            fillBorrowerFields(borrower);
        });

        if (row?.peminjam_id) {
            select.value = String(row.peminjam_id);
            fillBorrowerFields(getBorrowerById(row.peminjam_id));
        } else {
            fillBorrowerFields(null);
        }

        if (!sortedBorrowers.length) {
            select.innerHTML = '<option value="">Data peminjam belum tersedia</option>';
        }
    }

    /* ============================================================
       6. DROPDOWN BARANG
       ============================================================ */

    function fillItemFields(item) {
        const values = {
            namaBarang: item?.namaBarang || "",
            lokasi: item?.lokasi || "",
            lantai: item?.lantai || ""
        };

        Object.entries(values).forEach(([name, value]) => {
            const input = $("formFields").querySelector(`[name="${name}"]`);
            if (input) input.value = value;
        });

        const quantityInput = $("formFields").querySelector('[name="jumlah"]');

        if (quantityInput) {
            if (item) {
                const stock = getAvailableStock(item);
                quantityInput.max = String(stock);
                quantityInput.placeholder = `Maksimal ${stock}`;

                if (quantityInput.value && Number(quantityInput.value) > stock) {
                    quantityInput.value = String(stock);
                }
            } else {
                quantityInput.removeAttribute("max");
                quantityInput.placeholder = "";
            }
        }
    }

    function fillItemSelect(row) {
        const select = $("formFields").querySelector('[name="kodeBarang"]');
        if (!select) return;

        select.innerHTML = '<option value="">Pilih barang...</option>';

        inventory.forEach(item => {
            const option = document.createElement("option");
            const stock = getAvailableStock(item);

            option.value = String(item.kodeBarang || "");
            option.textContent =
                `${item.namaBarang || "Barang tanpa nama"} (${item.kodeBarang || "-"})` +
                ` — ${item.lokasi || "-"} — ${item.lantai || "-"}` +
                ` — Tersedia: ${stock}`;

            select.appendChild(option);
        });

        select.addEventListener("change", () => {
            fillItemFields(getItemByCode(select.value));
        });

        if (row?.kodeBarang) {
            select.value = String(row.kodeBarang);
            fillItemFields(getItemByCode(row.kodeBarang));
        } else if (row?.namaBarang) {
            const item = getItemByName(row.namaBarang);
            if (item) {
                select.value = String(item.kodeBarang);
                fillItemFields(item);
            }
        }
    }

    function fillStatusSelect(row) {
        const select = $("formFields").querySelector('[name="status"]');
        if (!select) return;

        const statuses = [
            "Pengajuan",
            "Sedang Dipinjam",
            "Belum Dikembalikan",
            "Selesai",
            "Ditolak"
        ];

        select.innerHTML = statuses.map(status =>
            `<option value="${SIIBS.esc(status)}">${SIIBS.esc(status)}</option>`
        ).join("");

        select.value = row?.status || "Pengajuan";
    }

    /* ============================================================
       7. BUKA DAN TUTUP MODAL
       ============================================================ */

    function openForm(row = null) {
        if (!borrowers.length) {
            toast("Data peminjam belum berhasil dimuat. Periksa koneksi API peminjam.");
            return;
        }

        if (!inventory.length) {
            toast("Data barang belum berhasil dimuat.");
            return;
        }

        if (row && !isAdmin()) {
            toast("Hanya Admin yang dapat mengubah transaksi.");
            return;
        }

        editingId = row?.id ?? null;

        $("modalTitle").textContent = editingId
            ? "Ubah Data Peminjaman"
            : "Ajukan Peminjaman";

        buildForm(row);
        $("modalBackdrop").classList.add("open");
    }

    function closeForm() {
        $("modalBackdrop").classList.remove("open");
        $("formFields").innerHTML = "";
        editingId = null;
    }

    /* ============================================================
       8. VALIDASI
       ============================================================ */

    function clearFieldErrors() {
        const box = $("formFields");
        if (!box) return;

        box.querySelectorAll(".field-error").forEach(item => item.remove());
        box.querySelectorAll("[aria-invalid]").forEach(item => {
            item.removeAttribute("aria-invalid");
            item.classList.remove("has-error");
        });
    }

    function showFieldErrors(errors) {
        const box = $("formFields");
        let first = null;

        Object.entries(errors).forEach(([name, message]) => {
            const input = box.querySelector(`[name="${name}"]`);
            if (!input) return;

            const paragraph = document.createElement("p");
            paragraph.className = "field-error";
            paragraph.textContent = message;
            paragraph.setAttribute("role", "alert");

            input.closest(".field")?.appendChild(paragraph);
            input.setAttribute("aria-invalid", "true");
            input.classList.add("has-error");

            if (!first) first = input;
        });

        first?.focus();
        return Boolean(first);
    }

    function validateForm() {
        const errors = {};
        const fields = formFields();

        fields.forEach(field => {
            const input = $("formFields").querySelector(`[name="${field.name}"]`);
            if (!input) return;

            const value = String(input.value || "").trim();

            if (field.required && !value) {
                errors[field.name] = `${field.label} wajib diisi.`;
                return;
            }

            if (field.type === "number" && value) {
                const number = Number(value);

                if (!Number.isInteger(number) || number < 1) {
                    errors[field.name] = "Jumlah harus bilangan bulat minimal 1.";
                    return;
                }

                if (input.max && number > Number(input.max)) {
                    errors[field.name] =
                        `Jumlah melebihi stok yang tersedia (${input.max}).`;
                }
            }
        });

        const borrowerId = $("formFields").querySelector('[name="peminjam_id"]')?.value;
        const borrower = getBorrowerById(borrowerId);

        if (!borrower) {
            errors.peminjam_id = "Silakan pilih identitas peminjam.";
        } else if (!isBorrowerActive(borrower)) {
            errors.peminjam_id =
                "Peminjam berstatus alumni/nonaktif dan tidak dapat mengajukan peminjaman baru.";
        }

        const startDate = $("formFields").querySelector('[name="tanggalPinjam"]')?.value;
        const endDate = $("formFields").querySelector('[name="tanggalKembali"]')?.value;
        const startTime = $("formFields").querySelector('[name="jamPinjam"]')?.value;
        const endTime = $("formFields").querySelector('[name="jamKembali"]')?.value;

        if (startDate && endDate && startTime && endTime) {
            const start = new Date(`${startDate}T${startTime}`);
            const end = new Date(`${endDate}T${endTime}`);

            if (end <= start) {
                errors.tanggalKembali =
                    "Tanggal dan jam kembali harus setelah waktu pinjam.";
            }
        }

        return errors;
    }

    /* ============================================================
       9. SIMPAN TRANSAKSI
       ============================================================ */

    async function saveForm(event) {
        event.preventDefault();
        clearFieldErrors();

        const errors = validateForm();

        if (Object.keys(errors).length) {
            showFieldErrors(errors);
            return;
        }

        const formData = new FormData(event.currentTarget);
        const data = Object.fromEntries(formData.entries());

        const borrower = getBorrowerById(data.peminjam_id);
        const item = getItemByCode(data.kodeBarang);

        if (!borrower || !item) {
            toast("Peminjam atau barang tidak ditemukan.");
            return;
        }

        const quantity = Number(data.jumlah);
        const stock = getAvailableStock(item);

        if (!Number.isInteger(quantity) || quantity < 1) {
            toast("Jumlah barang harus minimal 1.");
            return;
        }

        if (quantity > stock && !editingId) {
            toast(`Stok barang tidak mencukupi. Tersedia ${stock}.`);
            return;
        }

        /*
         * Identitas diambil dari data master peminjam.
         * ID peminjam disimpan agar nama yang sama tidak tertukar.
         */
        data.peminjam_id = Number(borrower.id);
        data.namaPeminjam = borrower.nama || "";
        data.nomorIdentitas = borrower.nomor_identitas || "";
        data.jenisPeminjam = borrower.jenis_peminjam || "";
        data.kelasPeminjam = borrower.kelas ?? "";
        data.statusPeminjam = borrower.status || "";

        data.kodeBarang = item.kodeBarang;
        data.namaBarang = item.namaBarang || "";
        data.lokasi = item.lokasi || "";
        data.lantai = item.lantai || "";
        data.jumlah = quantity;

        const user = getUser();
        data.peminjamUsername = user.username || "";

        /*
         * Guru/non-admin hanya boleh membuat pengajuan.
         * Perubahan status transaksi menjadi kewenangan Admin.
         */
        if (!isAdmin()) {
            data.status = "Pengajuan";
        } else if (!data.status) {
            data.status = "Pengajuan";
        }

        const wasEditing = Boolean(editingId);

        try {
            if (wasEditing) {
                await db.update(resource, editingId, data);
            } else {
                await db.create(resource, data);
            }

            closeForm();
            await refresh();
            render();

            toast(
                wasEditing
                    ? "Data peminjaman berhasil diperbarui."
                    : "Pengajuan peminjaman berhasil disimpan."
            );

        } catch (error) {
            console.error("Gagal menyimpan peminjaman:", error);

            if (error.errors && showFieldErrors(error.errors)) return;
            showError(error);
        }
    }

    /* ============================================================
       10. PENCARIAN DAN PENGURUTAN
       ============================================================ */

    function sortValue(record, key) {
        if (key === "status") return shownStatus(record);
        return record[key];
    }

    function sortRows(rows) {
        if (!sortState.key) return rows;

        return [...rows].sort((a, b) => {
            const first = sortValue(a, sortState.key);
            const second = sortValue(b, sortState.key);

            return String(first ?? "").localeCompare(
                String(second ?? ""),
                "id",
                { numeric: true, sensitivity: "base" }
            ) * sortState.dir;
        });
    }

    function setupSorting() {
        const table = $("recordsBody")?.closest("table");
        if (!table) return;

        const headers = [...table.querySelectorAll("thead th")];

        const keys = [
            "id",
            "namaPeminjam",
            "nomorIdentitas",
            "jenisPeminjam",
            "kelasPeminjam",
            "statusPeminjam",
            "namaBarang",
            "lokasi",
            "lantai",
            "jumlah",
            "tanggalPinjam",
            "tanggalKembali",
            "status"
        ];

        keys.forEach((key, index) => {
            const header = headers[index];
            if (!header) return;

            header.classList.add("sortable");
            header.tabIndex = 0;

            const toggle = () => {
                sortState = sortState.key === key
                    ? { key, dir: -sortState.dir }
                    : { key, dir: 1 };

                headers.forEach(item => {
                    item.classList.remove("sorted-asc", "sorted-desc");
                    item.setAttribute("aria-sort", "none");
                });

                header.classList.add(
                    sortState.dir === 1 ? "sorted-asc" : "sorted-desc"
                );

                header.setAttribute(
                    "aria-sort",
                    sortState.dir === 1 ? "ascending" : "descending"
                );

                render();
            };

            header.addEventListener("click", toggle);
            header.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggle();
                }
            });
        });
    }

    /* ============================================================
       11. FILTER DAN STATISTIK
       ============================================================ */

    function renderStats(rows) {
        const count = callback => rows.filter(callback).length;

        const stats = [
            [count(row => statusOf(row).includes("pengajuan")), "Pengajuan"],
            [count(row => statusOf(row).includes("pinjam")), "Sedang Dipinjam"],
            [count(row => statusOf(row).includes("terlambat")), "Terlambat"],
            [
                count(row =>
                    statusOf(row).includes("selesai") ||
                    statusOf(row).includes("kembali")
                ),
                "Selesai / Kembali"
            ]
        ];

        $("moduleStats").innerHTML = stats.map(item => `
            <div class="stat">
                <strong>${item[0]}</strong>
                <span>${item[1]}</span>
            </div>
        `).join("");
    }

    function updateStatusFilter(rows) {
        const select = $("statusFilter");
        if (!select) return;

        const previous = select.value;
        const statuses = [...new Set(
            rows.map(row => shownStatus(row)).filter(Boolean)
        )];

        select.innerHTML =
            '<option value="">Semua status</option>' +
            statuses.map(status => `
                <option value="${SIIBS.esc(status)}">${SIIBS.esc(status)}</option>
            `).join("");

        if (statuses.includes(previous)) select.value = previous;
    }

    /* ============================================================
       12. AKSI TABEL
       ============================================================ */

    function actionButtons(record) {
        if (!isAdmin()) {
            return '<span class="muted">Tidak ada aksi Admin</span>';
        }

        const id = SIIBS.esc(record.id);

        return `
            <button type="button" class="btn action-edit-btn btn-mini"
                    data-action="edit" data-id="${id}" title="Ubah data">
                <i class="fa-solid fa-pen"></i>
            </button>

            <button type="button"
                    class="button button-outline action-delete-btn btn-mini btn-mini-danger"
                    data-action="delete" data-id="${id}" title="Hapus data">
                <i class="fa-solid fa-trash"></i>
            </button>
        `;
    }

    function findRecord(id) {
        return cache.find(row => String(row.id) === String(id));
    }

    async function handleTableAction(event) {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        if (!isAdmin()) {
            toast("Aksi ini hanya tersedia untuk Admin.");
            return;
        }

        const record = findRecord(button.dataset.id);

        if (!record) {
            toast("Data transaksi tidak ditemukan.");
            return;
        }

        if (button.dataset.action === "edit") {
            openForm(record);
            return;
        }

        if (button.dataset.action === "delete") {
            const label = record.namaPeminjam || record.id;

            const confirmed = await SIIBS.ui.confirm({
                title: "Hapus data peminjaman?",
                message: `Transaksi ${label} akan dihapus dan tidak dapat dikembalikan.`,
                confirmText: "Hapus",
                danger: true
            });

            if (!confirmed) return;

            try {
                await db.remove(resource, record.id);
                await refresh();
                render();
                toast("Data peminjaman berhasil dihapus.");
            } catch (error) {
                showError(error);
            }
        }
    }

    /* ============================================================
       13. RENDER TABEL
       ============================================================ */

    function render() {
        const body = $("recordsBody");
        if (!body) return;

        const query = norm($("searchRecords")?.value || "");
        const filter = norm($("statusFilter")?.value || "");

        updateStatusFilter(cache);

        const filtered = cache.filter(record => {
            const searchable = [
                record.id,
                record.namaPeminjam,
                record.nomorIdentitas,
                record.jenisPeminjam,
                record.kelasPeminjam,
                record.statusPeminjam,
                record.namaBarang,
                record.kodeBarang,
                record.lokasi,
                record.lantai,
                record.jumlah,
                shownStatus(record)
            ].map(value => norm(value)).join(" ");

            return (
                (!query || searchable.includes(query)) &&
                (!filter || norm(shownStatus(record)) === filter)
            );
        });

        const sorted = sortRows(filtered);

        if (!sorted.length) {
            body.innerHTML = `
                <tr>
                    <td colspan="14" class="empty">
                        <i class="fa-solid fa-box-open"></i>
                        <strong>Belum ada data peminjaman</strong>
                        Data akan muncul setelah transaksi disimpan.
                    </td>
                </tr>
            `;
        } else {
            body.innerHTML = sorted.map(record => {
                const status = shownStatus(record);
                const borrowerStatus = displayBorrowerStatus(record.statusPeminjam);

                const lateText = SIIBS.rules?.overdueText
                    ? SIIBS.rules.overdueText(record)
                    : "";

                return `
                    <tr>
                        <td>${esc(record.id)}</td>
                        <td>${esc(record.namaPeminjam)}</td>
                        <td>${esc(record.nomorIdentitas)}</td>
                        <td>${esc(displayType(record.jenisPeminjam))}</td>
                        <td>${esc(
                            norm(record.jenisPeminjam) === "siswa"
                                ? (record.kelasPeminjam || "—")
                                : "—"
                        )}</td>
                        <td>${esc(borrowerStatus)}</td>
                        <td>${esc(record.namaBarang)}</td>
                        <td>${esc(record.lokasi)}</td>
                        <td>${esc(record.lantai)}</td>
                        <td>${esc(record.jumlah)}</td>
                        <td>${esc(formatDateTime(record.tanggalPinjam, record.jamPinjam))}</td>
                        <td>${esc(formatDateTime(record.tanggalKembali, record.jamKembali))}</td>
                        <td>
                            <span class="tag ${statusClass(status)}"
                                  ${lateText ? `title="Terlambat ${SIIBS.esc(lateText)}"` : ""}>
                                ${esc(status)}
                            </span>
                            ${lateText ? `<small class="late-note">${SIIBS.esc(lateText)}</small>` : ""}
                        </td>
                        <td>${actionButtons(record)}</td>
                    </tr>
                `;
            }).join("");
        }

        if ($("recordCount")) {
            $("recordCount").textContent = `${sorted.length} data ditampilkan`;
        }

        if ($("pageSummary")) {
            $("pageSummary").textContent = `Total ${sorted.length} data`;
        }

        if ($("moduleStats")) renderStats(cache);
    }

    /* ============================================================
       14. EVENT LISTENER
       ============================================================ */

    $("addRecord")?.addEventListener("click", () => openForm());

    $("closeModal")?.addEventListener("click", closeForm);
    $("cancelModal")?.addEventListener("click", closeForm);

    $("modalBackdrop")?.addEventListener("click", event => {
        if (event.target.id === "modalBackdrop") closeForm();
    });

    $("recordForm")?.setAttribute("novalidate", "");
    $("recordForm")?.addEventListener("submit", saveForm);

    $("formFields")?.addEventListener("input", event => {
        const field = event.target.closest(".field");
        field?.querySelectorAll(".field-error").forEach(error => error.remove());
        event.target.removeAttribute("aria-invalid");
        event.target.classList.remove("has-error");
    });

    $("formFields")?.addEventListener("change", event => {
        const field = event.target.closest(".field");
        field?.querySelectorAll(".field-error").forEach(error => error.remove());
        event.target.removeAttribute("aria-invalid");
        event.target.classList.remove("has-error");
    });

    $("recordsBody")?.addEventListener("click", handleTableAction);
    $("searchRecords")?.addEventListener("input", render);
    $("statusFilter")?.addEventListener("change", render);

    $("resetSearch")?.addEventListener("click", () => {
        if ($("searchRecords")) $("searchRecords").value = "";
        if ($("statusFilter")) $("statusFilter").value = "";
        render();
    });

    $("logoutButton")?.addEventListener("click", () => {
        SIIBS.auth.logout();
    });

    /* ============================================================
       15. MULAI HALAMAN
       ============================================================ */

    async function startPage() {
        await refresh();
        setupSorting();
        render();

        if (!borrowers.length) {
            console.warn(
                "Daftar peminjam kosong. Pastikan API /peminjam mengembalikan seluruh data, termasuk alumni."
            );
        }
    }

    startPage();

    if (SIIBS.config?.USE_MOCK) {
        window.addEventListener("storage", event => {
            if (!event.key || event.key.startsWith("siibs_")) {
                refresh().then(render);
            }
        });
    }
})();
