/* ============================================================
   SIIBS - HALAMAN PENGAJUAN PEMINJAMAN
   Disesuaikan dengan Pengajuan.html dan siibs-core.js
   ============================================================ */

(function () {
    "use strict";

    /* ==================== 1. KONFIGURASI ==================== */

    const CFG = {
        resource: "peminjaman",
        borrowerResource: "peminjam",
        itemResource: "barang"
    };

    const $ = id => document.getElementById(id);

    if (!window.SIIBS) {
        alert("SIIBS Core belum berhasil dimuat.");
        return;
    }

    if (!SIIBS.auth.requireLogin()) return;

    const { db, norm, rules } = SIIBS;

    SIIBS.auth.fillUserInfo();

    let records = [];
    let borrowers = [];
    let items = [];
    let editingId = null;
    let saving = false;

    /* ==================== 2. UTILITAS ==================== */

    const esc = value => SIIBS.esc(
        value === null || value === undefined || value === ""
            ? "—"
            : value
    );

    function toast(message) {
        const el = $("toast");

        if (!el) {
            alert(message);
            return;
        }

        el.textContent = message;
        el.classList.add("show");

        clearTimeout(window.siibsPengajuanToast);

        window.siibsPengajuanToast = setTimeout(() => {
            el.classList.remove("show");
        }, 3000);
    }

    function showError(error) {
        console.error("SIIBS Pengajuan:", error);

        toast(
            error?.message ||
            "Terjadi kesalahan. Silakan coba kembali."
        );
    }

    function formatDate(date, time) {
        if (!date) return "—";

        const d = new Date(date + "T00:00:00");

        const formatted = isNaN(d.getTime())
            ? date
            : d.toLocaleDateString("id-ID", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });

        return time
            ? `${formatted}, ${time}`
            : formatted;
    }

    function borrowerType(value) {
        const type = norm(value);

        if (type === "guru") return "Guru";
        if (type === "siswa") return "Siswa";

        return value || "—";
    }

    function borrowerIdentity(p) {
        const type = norm(p.jenis_peminjam);

        if (type === "guru") {
            return p.nomor_identitas
                ? `NIP: ${p.nomor_identitas}`
                : "NIP belum diisi";
        }

        if (type === "siswa") {
            return p.nomor_identitas
                ? `NIS: ${p.nomor_identitas}`
                : "NIS belum diisi";
        }

        return p.nomor_identitas || "—";
    }

    function isActiveBorrower(p) {
        return (
            ["guru", "siswa"].includes(norm(p.jenis_peminjam)) &&
            norm(p.status) === "aktif"
        );
    }

    function findBorrower(id) {
        return borrowers.find(
            p => String(p.id) === String(id)
        );
    }

    function findItem(name) {
        return items.find(
            i => norm(i.namaBarang) === norm(name)
        );
    }

    function findRecord(id) {
        return records.find(
            r => String(r.id) === String(id)
        );
    }

    function statusClass(status) {
        const s = norm(status);

        if (
            s.includes("selesai") ||
            s.includes("dikembalikan") ||
            s.includes("disetujui")
        ) return "good";

        if (
            s.includes("pengajuan") ||
            s.includes("pending")
        ) return "pending";

        if (
            s.includes("ditolak") ||
            s.includes("terlambat")
        ) return "bad";

        if (s.includes("dipinjam")) return "dipinjam";

        return "";
    }

    function displayStatus(record) {
        return rules.displayStatus(record) || "Belum diatur";
    }

    /* ==================== 3. MEMUAT DATA ==================== */

    async function loadData() {
        try {
            const results = await Promise.all([
                db.list(CFG.resource),
                db.list(CFG.borrowerResource),
                db.list(CFG.itemResource)
            ]);

            records = Array.isArray(results[0])
                ? results[0]
                : [];

            borrowers = Array.isArray(results[1])
                ? results[1]
                : [];

            items = Array.isArray(results[2])
                ? results[2]
                : [];

            enrichRecords();

            render();

        } catch (error) {
            records = [];

            render();

            showError(error);
        }
    }

    function enrichRecords() {
        records = records.map(record => {
            const borrower = findBorrower(
                record.peminjam_id ?? record.peminjamId
            );

            const item = findItem(record.namaBarang);

            return {
                ...record,

                namaPeminjam:
                    record.namaPeminjam ||
                    borrower?.nama ||
                    "—",

                nomorIdentitas:
                    borrower?.nomor_identitas ||
                    record.nomorIdentitas ||
                    "",

                jenisPeminjam:
                    borrower?.jenis_peminjam ||
                    record.jenisPeminjam ||
                    "",

                kelasPeminjam:
                    borrower?.kelas ||
                    record.kelasPeminjam ||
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
    }

    async function reloadBorrowers() {
        const result = await db.list(CFG.borrowerResource);

        borrowers = Array.isArray(result)
            ? result
            : [];

        return borrowers;
    }

    /* ==================== 4. DROPDOWN PEMINJAM ==================== */

    async function fillBorrowerSelect(select) {
        await reloadBorrowers();

        const active = borrowers.filter(isActiveBorrower);

        select.innerHTML =
            '<option value="">Pilih nama peminjam...</option>' +
            active.map(p => {
                const type = norm(p.jenis_peminjam);

                const identity = type === "guru"
                    ? `NIP: ${p.nomor_identitas || "-"}`
                    : `NIS: ${p.nomor_identitas || "-"}`;

                const classInfo = type === "siswa"
                    ? ` | Kelas ${p.kelas || "-"}`
                    : "";

                const label =
                    `${p.nama} | ${identity} | ${borrowerType(p.jenis_peminjam)}${classInfo}`;

                return `
                    <option value="${esc(p.id)}">
                        ${esc(label)}
                    </option>
                `;
            }).join("");

        select.disabled = active.length === 0;

        if (active.length === 0) {
            select.innerHTML =
                '<option value="">Tidak ada peminjam aktif</option>';
        }
    }

    /* ==================== 5. FORM PENGAJUAN ==================== */

    function openForm() {
        editingId = null;

        $("modalTitle").textContent = "Ajukan Peminjaman";

        $("formFields").innerHTML = `
            <div class="field full">
                <label for="f_peminjam_id">
                    Nama Peminjam (NIP/NIS) *
                </label>

                <select
                    id="f_peminjam_id"
                    name="peminjam_id"
                    required
                >
                    <option value="">Memuat data peminjam...</option>
                </select>
            </div>

            <div class="field full">
                <label for="f_namaBarang">
                    Nama Barang *
                </label>

                <input
                    type="text"
                    id="f_namaBarang"
                    name="namaBarang"
                    list="daftarBarang"
                    placeholder="Masukkan nama barang"
                    required
                    autocomplete="off"
                >

                <datalist id="daftarBarang">
                    ${items.map(item => `
                        <option value="${esc(item.namaBarang)}">
                            ${esc(item.kodeBarang || "")}
                        </option>
                    `).join("")}
                </datalist>
            </div>

            <div class="field">
                <label for="f_jumlah">Jumlah *</label>

                <input
                    type="number"
                    id="f_jumlah"
                    name="jumlah"
                    min="1"
                    step="1"
                    value="1"
                    required
                >
            </div>

            <div class="field">
                <label for="f_tanggalPinjam">
                    Tanggal Pinjam *
                </label>

                <input
                    type="date"
                    id="f_tanggalPinjam"
                    name="tanggalPinjam"
                    value="${rules.today()}"
                    required
                >
            </div>

            <div class="field">
                <label for="f_tanggalKembali">
                    Rencana Kembali
                </label>

                <input
                    type="date"
                    id="f_tanggalKembali"
                    name="tanggalKembali"
                >
            </div>

            <div class="field">
                <label for="f_status">Status *</label>

                <select
                    id="f_status"
                    name="status"
                    required
                >
                    <option value="Pengajuan">Pengajuan</option>
                </select>
            </div>
        `;

        const borrowerSelect = $("f_peminjam_id");

        fillBorrowerSelect(borrowerSelect)
            .then(() => {
                $("modalBackdrop").classList.add("open");
            })
            .catch(error => {
                showError(error);
                $("modalBackdrop").classList.add("open");
            });
    }

    function closeForm() {
        $("modalBackdrop").classList.remove("open");

        $("recordForm").reset();

        editingId = null;
        saving = false;
    }

    /* ==================== 6. SIMPAN PENGAJUAN ==================== */

    async function saveForm(event) {
        event.preventDefault();

        if (saving) return;

        const form = $("recordForm");

        if (!form.reportValidity()) return;

        const borrowerId = $("f_peminjam_id").value;
        const namaBarang = $("f_namaBarang").value.trim();
        const jumlah = Number($("f_jumlah").value);
        const tanggalPinjam = $("f_tanggalPinjam").value;
        const tanggalKembali = $("f_tanggalKembali").value;

        if (!borrowerId) {
            toast("Silakan pilih peminjam.");
            return;
        }

        if (!namaBarang) {
            toast("Nama barang wajib diisi.");
            return;
        }

        if (!Number.isInteger(jumlah) || jumlah < 1) {
            toast("Jumlah minimal 1 unit.");
            return;
        }

        if (
            tanggalKembali &&
            tanggalKembali < tanggalPinjam
        ) {
            toast("Tanggal kembali tidak boleh sebelum tanggal pinjam.");
            return;
        }

        saving = true;

        try {
            await reloadBorrowers();

            const borrower = findBorrower(borrowerId);

            if (!borrower || !isActiveBorrower(borrower)) {
                throw new Error(
                    "Peminjam tidak ditemukan atau sudah tidak aktif."
                );
            }

            const item = findItem(namaBarang);

            if (!item) {
                throw new Error(
                    "Barang tidak ditemukan. Periksa nama barang pada inventaris."
                );
            }

            const payload = {
                peminjam_id: Number(borrower.id),

                namaPeminjam: borrower.nama,

                nomorIdentitas:
                    borrower.nomor_identitas || "",

                jenisPeminjam:
                    borrower.jenis_peminjam || "",

                kelasPeminjam:
                    borrower.kelas || "",

                kodeBarang:
                    item.kodeBarang || "",

                namaBarang: item.namaBarang,

                lokasi: item.lokasi || "",

                lantai: item.lantai || "",

                jumlah: jumlah,

                tanggalPinjam: tanggalPinjam,

                tanggalKembali: tanggalKembali || "",

                status: "Pengajuan"
            };

            await db.create(CFG.resource, payload);

            closeForm();

            await loadData();

            toast("Pengajuan peminjaman berhasil disimpan.");

        } catch (error) {
            showError(error);

        } finally {
            saving = false;
        }
    }

    /* ==================== 7. FILTER DATA ==================== */

    function getFilteredRecords() {
        const search = norm($("searchRecords")?.value);
        const filter = norm($("statusFilter")?.value);

        return records.filter(record => {
            const status = norm(displayStatus(record));

            // Halaman ini hanya menampilkan pengajuan.
            const isApplication =
                status.includes("pengajuan") ||
                status === "pending";

            if (!isApplication) return false;

            const searchable = [
                record.id,
                record.namaPeminjam,
                record.nomorIdentitas,
                record.jenisPeminjam,
                record.kelasPeminjam,
                record.namaBarang,
                record.lokasi,
                record.lantai,
                record.status
            ].map(norm).join(" ");

            return (
                (!search || searchable.includes(search)) &&
                (!filter || status === filter)
            );
        });
    }

    /* ==================== 8. TAMPILKAN TABEL ==================== */

    function render() {
        const body = $("recordsBody");

        if (!body) return;

        const data = getFilteredRecords();

        if (data.length === 0) {
            body.innerHTML = `
                <tr>
                    <td colspan="12" class="empty">
                        Belum ada pengajuan peminjaman.
                    </td>
                </tr>
            `;
        } else {
            body.innerHTML = data.map(record => {
                const status = displayStatus(record);

                return `
                    <tr>
                        <td>${esc(record.id)}</td>

                        <td>${esc(record.namaPeminjam)}</td>

                        <td>${esc(record.nomorIdentitas)}</td>

                        <td>${esc(borrowerType(record.jenisPeminjam))}</td>

                        <td>
                            ${norm(record.jenisPeminjam) === "siswa"
                                ? esc(record.kelasPeminjam)
                                : "—"
                            }
                        </td>

                        <td>${esc(record.namaBarang)}</td>

                        <td>${esc(record.lokasi)}</td>

                        <td>${esc(record.lantai)}</td>

                        <td>${esc(record.jumlah)}</td>

                        <td>
                            ${esc(formatDate(
                                record.tanggalPinjam,
                                record.jamPinjam
                            ))}
                        </td>

                        <td>
                            <span class="tag ${statusClass(status)}">
                                ${esc(status)}
                            </span>
                        </td>

                        <td>
                            <button
                                type="button"
                                class="btn btn-primary"
                                data-action="approve"
                                data-id="${esc(record.id)}"
                            >
                                Setujui
                            </button>

                            <button
                                type="button"
                                class="btn"
                                data-action="reject"
                                data-id="${esc(record.id)}"
                            >
                                Tolak
                            </button>
                        </td>
                    </tr>
                `;
            }).join("");
        }

        if ($("recordCount")) {
            $("recordCount").textContent =
                `${data.length} pengajuan ditampilkan`;
        }

        if ($("pageSummary")) {
            $("pageSummary").textContent =
                `Total ${data.length} pengajuan`;
        }

        renderStats();
        renderStatusFilter();
    }

    /* ==================== 9. STATISTIK ==================== */

    function renderStats() {
        const applications = records.filter(record => {
            const status = norm(displayStatus(record));

            return (
                status.includes("pengajuan") ||
                status === "pending"
            );
        });

        const approved = records.filter(record =>
            norm(record.status).includes("dipinjam")
        );

        const rejected = records.filter(record =>
            norm(record.status).includes("ditolak")
        );

        const completed = records.filter(record =>
            ["selesai", "dikembalikan"].includes(
                norm(record.status)
            )
        );

        $("moduleStats").innerHTML = [
            [applications.length, "Pengajuan"],
            [approved.length, "Sedang Dipinjam"],
            [rejected.length, "Ditolak"],
            [completed.length, "Selesai"]
        ].map(([number, label]) => `
            <div class="stat">
                <strong>${number}</strong>
                <span>${label}</span>
            </div>
        `).join("");
    }

    /* ==================== 10. FILTER STATUS ==================== */

    function renderStatusFilter() {
        const select = $("statusFilter");

        if (!select || select.dataset.ready) return;

        select.innerHTML = `
            <option value="">Semua status</option>
            <option value="pengajuan">Pengajuan</option>
            <option value="pending">Pending</option>
        `;

        select.dataset.ready = "1";
    }

    /* ==================== 11. SETUJUI / TOLAK ==================== */

    async function handleTableAction(event) {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        const record = findRecord(id);

        if (!record) {
            toast("Data pengajuan tidak ditemukan.");
            return;
        }

        if (
            !["pengajuan", "pending"].includes(
                norm(record.status)
            )
        ) {
            toast("Pengajuan ini sudah diproses.");
            return;
        }

        const approve = action === "approve";

        const confirmed = window.confirm(
            approve
                ? `Setujui pengajuan ${record.namaPeminjam} untuk barang ${record.namaBarang}?`
                : `Tolak pengajuan ${record.namaPeminjam} untuk barang ${record.namaBarang}?`
        );

        if (!confirmed) return;

        try {
            const newStatus = approve
                ? "Sedang Dipinjam"
                : "Ditolak";

            await db.update(
                CFG.resource,
                record.id,
                {
                    status: newStatus
                }
            );

            await loadData();

            toast(
                approve
                    ? "Pengajuan berhasil disetujui."
                    : "Pengajuan berhasil ditolak."
            );

        } catch (error) {
            showError(error);
        }
    }

    /* ==================== 12. EVENT LISTENER ==================== */

    $("addRecord")?.addEventListener(
        "click",
        openForm
    );

    $("closeModal")?.addEventListener(
        "click",
        closeForm
    );

    $("cancelModal")?.addEventListener(
        "click",
        closeForm
    );

    $("modalBackdrop")?.addEventListener(
        "click",
        event => {
            if (event.target.id === "modalBackdrop") {
                closeForm();
            }
        }
    );

    $("recordForm")?.addEventListener(
        "submit",
        saveForm
    );

    $("recordsBody")?.addEventListener(
        "click",
        handleTableAction
    );

    $("searchRecords")?.addEventListener(
        "input",
        render
    );

    $("statusFilter")?.addEventListener(
        "change",
        render
    );

    $("resetSearch")?.addEventListener(
        "click",
        () => {
            $("searchRecords").value = "";
            $("statusFilter").value = "";

            render();
        }
    );

    $("logoutButton")?.addEventListener(
        "click",
        () => SIIBS.auth.logout()
    );

    /* ==================== 13. MULAI HALAMAN ==================== */

    loadData();

    if (SIIBS.config.USE_MOCK) {
        window.addEventListener("storage", event => {
            if (
                !event.key ||
                event.key.startsWith("siibs_")
            ) {
                loadData();
            }
        });
    }

})();