/* =====================================================================
   Mutasi Barang — skrip halaman (Mutasi_barang.html)
   File ini mandiri: berisi (1) konfigurasi halaman dan (2) logika tampilan
   (tabel, form, cari, urut kolom, hapus, dll). Akses data & login memakai
   lapisan bersama di js/siibs-core.js (SIIBS.db, SIIBS.auth).
   ===================================================================== */

/* ---------- 1. Konfigurasi halaman ---------- */
window.SIIBS_PAGE = {
    filename: "Mutasi_barang.html",
    title: "Mutasi Barang",
    subtitle: "Catat perpindahan lokasi barang inventaris",
    icon: "fa-right-left",
    key: "siibs_mutasi",

    fields: [
        {
            name: "kodeBarang",
            label: "Barang",
            type: "select",
            source: "barang",
            sourceValue: "kodeBarang",   // dipilih lewat kode (unik), karena nama barang bisa sama
            byName: true,
            fill: { namaBarang: "namaBarang", lokasiAsal: "lokasi" },
            required: true
        },
        { name: "namaBarang", label: "Nama barang", type: "text", readonly: true, required: false },
        { name: "lokasiAsal", label: "Lokasi asal", type: "text", readonly: true, required: false },
        {
            name: "lokasiTujuan",
            label: "Lokasi tujuan",
            type: "select",
            source: "ruangan",
            sourceValue: "nama",
            placeholder: "Pilih lokasi tujuan...",
            required: true
        },
        { name: "tanggal", label: "Tanggal mutasi", type: "date", required: true },
        { name: "keterangan", label: "Keterangan", type: "text", required: false }
    ],
    columns: [
        {
            key: "id",
            label: "ID Mutasi"
        },
        {
            key: "kodeBarang",
            label: "Kode Barang"
        },
        {
            key: "namaBarang",
            label: "Nama Barang"
        },
        {
            key: "lokasiAsal",
            label: "Lokasi Asal"
        },
        {
            key: "lokasiTujuan",
            label: "Lokasi Tujuan"
        },
        {
            key: "tanggal",
            label: "Tanggal"
        },
        {
            key: "keterangan",
            label: "Keterangan"
        }
    ],

    immutable: true,   // catatan transaksi: tidak diubah/dihapus
    mode: "crud"
};

/* ---------- 2. Logika halaman ---------- */
(function initSIIBSModule() {
    'use strict';

    const cfg = window.SIIBS_PAGE || {};
    const $ = id => document.getElementById(id);

    if (!SIIBS.auth.requireLogin()) return;
    // Halaman khusus role tertentu, mis. roles: ["Admin"] pada Pengguna.html
    if (cfg.roles && !SIIBS.auth.requireRole(cfg.roles)) return;

    const { db, norm } = SIIBS;
    const resource = cfg.key ? cfg.key.replace(/^siibs_/, '') : null;   // "siibs_ruangan" -> "ruangan"
    let editingId = null;
    let cache = [];            // salinan data dari server/mock untuk halaman ini

    document.body.classList.add('mode-' + (cfg.mode || 'none'));
    SIIBS.auth.fillUserInfo();

    /* ---------- util tampilan ---------- */
    const esc = v => SIIBS.esc(v === undefined || v === null || v === '' ? '—' : v);

    const toast = msg => {
        const t = $('toast');
        if (!t) return;
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(window._siibsToast);
        window._siibsToast = setTimeout(() => t.classList.remove('show'), 2800);
    };

    const flash = sessionStorage.getItem('siibs_flash_message');
    if (flash) { toast(flash); sessionStorage.removeItem('siibs_flash_message'); }

    const showError = err => toast(err && err.message ? err.message : 'Terjadi kesalahan. Coba lagi.');

    /* ---------- data ---------- */
    async function refresh() {
        if (!resource) { cache = []; return; }
        try {
            cache = await db.list(resource);
            if (resource === 'peminjaman') {
                await fillLoanLocation();
                cache = SIIBS.rules.visibleLoans(cache, SIIBS.auth.user());   // Pengguna: hanya miliknya
            }
        } catch (err) {
            cache = [];
            showError(err);
        }
    }

    // Peminjaman lama belum punya lokasi/lantai: lengkapi dari data barang (hanya tampilan).
    async function fillLoanLocation() {
        let items = [];
        try { items = await db.list('barang'); } catch (e) { return; }
        cache = cache.map(r => {
            if (r.lokasi && r.lantai) return r;
            const it = items.find(i => norm(i.namaBarang) === norm(r.namaBarang));
            return it ? { ...r, lokasi: r.lokasi || it.lokasi, lantai: r.lantai || it.lantai } : r;
        });
    }
    const findRecord = rid => cache.find(r => String(r.id) === String(rid) || String(r.kodeBarang) === String(rid));

    /* ---------- form ---------- */
    function seedSelect(field, el) {
        if (field.name === 'status') {
            el.innerHTML = ['Pengajuan', 'Sedang Dipinjam', 'Belum Dikembalikan', 'Selesai', 'Ditolak'].map(x => `<option>${x}</option>`).join('');
        }
        if (field.name === 'role') {
            el.innerHTML = ['Admin', 'Pengguna', 'Kepala Sekolah'].map(x => `<option>${x}</option>`).join('');
        }
        if (field.name === 'alasan') {
            el.innerHTML = ['Rusak berat', 'Tidak layak pakai', 'Hilang', 'Usang', 'Lainnya'].map(x => `<option>${x}</option>`).join('');
        }
    }

    // Select yang pilihannya diambil dari resource lain (barang, ruangan).
    // Saat dipilih: field lain terisi otomatis (fill) dan batas jumlah diatur (limit).
    function fillSourceSelect(f, el, row) {
        const key = f.sourceValue || 'nama';
        db.list(f.source).then(items => {
            const stock = i => i.tersedia ?? i.jumlah;
            const label = i => {
                let t = i.namaBarang || i.nama;
                if (i.kodeBarang) t += ` (${i.kodeBarang})`;
                if (i.lokasi) t += ` — ${i.lokasi}${i.lantai ? ', ' + i.lantai : ''}`;
                else if (i.lantai) t += ` — ${i.lantai}`;
                if (f.limit && i.jumlah !== undefined) t += f.limit === 'tersedia' ? ` · tersedia ${stock(i)}` : ` · stok ${i.jumlah}`;
                return t;
            };
            el.innerHTML = `<option value="">${SIIBS.esc(f.placeholder || 'Pilih barang...')}</option>` +
                items.map(i => `<option value="${SIIBS.esc(i[key])}">${SIIBS.esc(label(i))}</option>`).join('');
            // Pilihan awal saat mengubah data. Data lama tanpa kode dicocokkan lewat nama (byName).
            const want = row && (row[f.name] || (f.byName && (items.find(i => norm(i.namaBarang) === norm(row.namaBarang)) || {})[key]));
            if (want) {
                if (![...el.options].some(o => o.value === want)) el.add(new Option(want, want));
                el.value = want;
            }
            el.addEventListener('change', () => {
                const it = items.find(i => String(i[key]) === el.value);
                Object.entries(f.fill || {}).forEach(([target, from]) => {
                    const t = $('formFields').querySelector(`[name="${target}"]`);
                    if (t) t.value = it ? (it[from] || '') : '';
                });
                const qty = f.limit && $('formFields').querySelector('[name="jumlah"]');
                if (qty) {
                    const max = it ? (f.limit === 'tersedia' ? stock(it) : it.jumlah) : '';
                    if (max !== '') { qty.max = max; qty.placeholder = `Maks. ${max}`; qty.dataset.limit = f.limit; } else { qty.removeAttribute('max'); qty.placeholder = ''; delete qty.dataset.limit; }
                }
            });
        }).catch(showError);
    }

    // Field yang tampil sesuai role (mis. Status peminjaman hanya untuk Admin).
    const visibleFields = () => (cfg.fields || []).filter(f => !(f.adminOnly && SIIBS.auth.user().role !== 'Admin'));

    function openForm(row) {
        if (!cfg.fields?.length) return;
        const me = SIIBS.auth.user();
        editingId = row?.id || null;
        $('modalTitle').textContent = editingId ? 'Ubah Data' : (cfg.mode === 'loans' ? 'Ajukan Peminjaman' : 'Tambah Data');
        $('formFields').innerHTML = visibleFields().map(f => {
            const req = f.required || (f.requiredOnCreate && !row);
            // Nama peminjam otomatis dari akun untuk role Pengguna (tidak bisa diubah).
            const locked = f.readonly || (f.autoUser && me.role === 'Pengguna');
            const value = f.type === 'password' ? ''
                : (f.autoUser && me.role === 'Pengguna' && !row) ? me.nama
                : (row?.[f.name] ?? (f.type === 'date' ? SIIBS.rules.today() : (f.type === 'time' && f.defaultNow ? SIIBS.rules.nowTime() : '')));
            const shown = esc(value === '—' ? '' : value);
            let input;
            if (f.type === 'select') {
                input = `<select id="f_${f.name}" name="${f.name}" ${req ? 'required' : ''}></select>`;
            } else if (f.type === 'textarea') {
                input = `<textarea id="f_${f.name}" name="${f.name}" rows="3" class="field-textarea" ${req ? 'required' : ''}>${shown === '—' ? '' : shown}</textarea>`;
            } else {
                input = `<input id="f_${f.name}" name="${f.name}" type="${f.type}" value="${shown === '—' ? '' : shown}" ${req ? 'required' : ''} ${f.type === 'password' ? 'autocomplete="new-password"' : ''} ${locked ? 'readonly tabindex="-1" class="is-readonly"' : ''} ${f.readonly ? 'placeholder="Terisi otomatis"' : ''} ${f.type === 'number' ? 'min="1"' : ''}>`;
            }
            return `<div class="field ${f.type === 'textarea' ? 'full' : ''}"><label for="f_${f.name}">${f.label}${req ? ' *' : ''}</label>${input}</div>`;
        }).join('');
        visibleFields().forEach(f => {
            const el = $('formFields').querySelector(`[name="${f.name}"]`);
            if (f.type === 'select') seedSelect(f, el);
            if (f.source) fillSourceSelect(f, el, row);
            if (el && row && f.type === 'select') el.value = row[f.name] || '';
        });
        $('modalBackdrop').classList.add('open');
    }

    function closeForm() {
        $('modalBackdrop').classList.remove('open');
        editingId = null;
    }

    /* ---------- tabel ---------- */
    let sortState = { key: null, dir: 1 };

    function sortValue(r, key) {
        if (key === 'status') return shownStatus(r);
        const col = (cfg.columns || []).find(c => c.key === key);
        if (col && col.timeKey) return `${r[key] || ''} ${r[col.timeKey] || ''}`;   // urut menurut tanggal + jam
        return r[key];
    }

    function sortRows(rows) {
        if (!sortState.key) return rows;
        const { key, dir } = sortState;
        return [...rows].sort((a, b) => {
            const x = sortValue(a, key), y = sortValue(b, key);
            const numeric = x !== '' && y !== '' && x != null && y != null && !isNaN(Number(x)) && !isNaN(Number(y));
            if (numeric) return (Number(x) - Number(y)) * dir;
            return String(x ?? '').localeCompare(String(y ?? ''), 'id', { numeric: true, sensitivity: 'base' }) * dir;
        });
    }

    // Klik judul kolom untuk mengurutkan (naik / turun).
    function setupSorting() {
        const table = $('recordsBody')?.closest('table');
        if (!table) return;
        const heads = [...table.querySelectorAll('thead th')];
        (cfg.columns || []).forEach((c, i) => {
            const th = heads[i];
            if (!th) return;
            th.classList.add('sortable');
            th.tabIndex = 0;
            th.setAttribute('aria-sort', 'none');
            const toggle = () => {
                sortState = sortState.key === c.key ? { key: c.key, dir: -sortState.dir } : { key: c.key, dir: 1 };
                heads.forEach(h => { h.classList.remove('sorted-asc', 'sorted-desc'); h.setAttribute('aria-sort', 'none'); });
                th.classList.add(sortState.dir === 1 ? 'sorted-asc' : 'sorted-desc');
                th.setAttribute('aria-sort', sortState.dir === 1 ? 'ascending' : 'descending');
                render();
            };
            th.addEventListener('click', toggle);
            th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
        });
    }

    // Status yang ditampilkan: untuk peminjaman, "Terlambat" dihitung otomatis dari tanggal kembali.
    function shownStatus(r) {
        return resource === 'peminjaman' ? SIIBS.rules.displayStatus(r) : (r.status || r.statusPeminjaman || r.aksi || '');
    }
    function statusOf(r) { return norm(shownStatus(r)); }

    function currentRows() {
        let data = cache;
        if (cfg.mode === 'applications') data = data.filter(r => statusOf(r).includes('pengajuan') || statusOf(r) === 'pending');
        if (cfg.mode === 'returns') data = data.filter(r => ['sedang dipinjam', 'belum dikembalikan', 'terlambat', 'dipinjam'].includes(statusOf(r)));
        if (cfg.mode === 'history') data = data.filter(r => ['selesai', 'dikembalikan', 'ditolak'].includes(statusOf(r)));
        return data;
    }

    // "06 Nov 2026, 07:30" (jam hanya ditampilkan bila ada; data lama tampil tanggal saja)
    function fmtDateTime(tanggal, jam) {
        if (!tanggal) return '—';
        const d = new Date(tanggal + 'T00:00:00');
        const t = isNaN(d) ? String(tanggal) : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
        return jam ? `${t}, ${jam}` : t;
    }

    // Kolom "Dikembalikan": waktu kembali sebenarnya + penanda tepat waktu / terlambat berapa lama.
    function returnedCell(r) {
        if (!r.tanggalAktualKembali) return '—';
        const late = SIIBS.rules.returnedLateMinutes(r);
        const done = ['selesai', 'dikembalikan'].includes(norm(r.status));
        const mark = !done ? '' : late > 0
            ? `<br><span class="tag bad">Terlambat ${SIIBS.esc(SIIBS.rules.durationText(late))}</span>`
            : '<br><span class="tag good">Tepat waktu</span>';
        return SIIBS.esc(fmtDateTime(r.tanggalAktualKembali, r.jamAktualKembali)) + mark;
    }

    function statusClass(v) {
        const n = norm(v);
        if (n.includes('baik') || n.includes('selesai') || n.includes('aktif') || n.includes('dikembalikan') || n.includes('disetujui')) return 'good';
        if (n.includes('rusak') || n.includes('pengajuan') || n.includes('pending')) return 'pending';
        if (n.includes('hilang') || n.includes('tolak') || n.includes('terlambat')) return 'bad';
        if (n.includes('pinjam')) return 'dipinjam';
        return '';
    }

    function actionButtons(r) {
        const rid = esc(r.id || r.kodeBarang);
        if (cfg.immutable) return '<span class="tag selesai">Tercatat</span>';
        if (r.sistem) return '<span class="tag selesai">Bawaan</span>';
        if (cfg.mode === 'condition') return `<button class="btn" data-action="condition" data-id="${rid}">Ubah kondisi</button>`;
        if (cfg.mode === 'applications') return `<button class="btn btn-primary" data-action="approve" data-id="${rid}">Setujui</button> <button class="btn" data-action="reject" data-id="${rid}">Tolak</button>`;
        if (cfg.mode === 'returns') return `<button class="btn btn-primary" data-action="return" data-id="${rid}">Tandai kembali</button>`;
        if (cfg.mode === 'history') return '<span class="tag selesai">Arsip</span>';
        return `<button class="btn action-edit-btn btn-mini" data-action="edit" data-id="${rid}" title="Ubah"><i class="fa-solid fa-pen"></i></button> <button class="button button-outline action-delete-btn btn-mini btn-mini-danger" data-action="delete" data-id="${rid}" title="Hapus"><i class="fa-solid fa-trash"></i></button>`;
    }

    function render() {
        if (cfg.mode === 'reports') { renderReports(); return; }
        const q = norm($('searchRecords')?.value);
        const f = norm($('statusFilter')?.value);
        const rows = currentRows();
        const data = sortRows(rows.filter(r => {
            const text = Object.values(r).map(norm).join(' ');
            const status = norm(r.kondisi || shownStatus(r));
            return (!q || text.includes(q)) && (!f || status === f);
        }));
        const body = $('recordsBody');
        if (!body) return;
        const columns = cfg.columns || [];
        if (!data.length) {
            body.innerHTML = `<tr><td class="empty" colspan="${columns.length + (cfg.noActions ? 0 : 1)}"><i class="fa-solid ${cfg.icon}"></i><strong>Belum ada data</strong>Data akan muncul setelah kamu menambahkan atau menyimpan transaksi.</td></tr>`;
        } else {
            body.innerHTML = data.map(r => `<tr>${columns.map(c => {
                const v = r[c.key];
                if (c.key === 'status' || c.key === 'kondisi') {
                    const shown = c.key === 'status' ? shownStatus(r) : v;
                    const lateTxt = c.key === 'status' ? SIIBS.rules.overdueText(r) : '';
                    return `<td><span class="tag ${statusClass(shown)}"${lateTxt ? ` title="Terlambat ${SIIBS.esc(lateTxt)}"` : ''}>${esc(shown || 'Belum diatur')}</span>${lateTxt ? `<small class="late-note">${SIIBS.esc(lateTxt)}</small>` : ''}</td>`;
                }
                if (c.type === 'date-time') return `<td>${SIIBS.esc(fmtDateTime(v, r[c.timeKey]))}</td>`;
                if (c.type === 'returned') return `<td>${returnedCell(r)}</td>`;
                if (c.type === 'datetime') return `<td>${v ? SIIBS.esc(new Date(v).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })) : '—'}</td>`;
                return `<td>${esc(v)}</td>`;
            }).join('')}${cfg.noActions ? '' : `<td>${actionButtons(r)}</td>`}</tr>`).join('');
        }
        if ($('recordCount')) $('recordCount').textContent = `${data.length} data ditampilkan`;
        if ($('pageSummary')) $('pageSummary').textContent = `Total ${data.length} data`;

        const sel = $('statusFilter');
        if (sel && !sel.dataset.ready) {
            const statuses = [...new Set(rows.map(r => r.kondisi || shownStatus(r)).filter(Boolean))];
            if (!statuses.length) {
                sel.style.display = 'none';
            } else {
                sel.style.display = '';
                sel.innerHTML = '<option value="">Semua status</option>' + statuses.map(s => `<option>${SIIBS.esc(s)}</option>`).join('');
            }
            sel.dataset.ready = '1';
        }
        if ($('moduleStats')) renderStats(rows);
    }

    function renderStats(data) {
        const count = fn => data.filter(fn).length;
        let html;
        if (cfg.mode === 'condition') {
            html = [
                [data.length, 'Jenis data barang'],
                [count(r => norm(r.kondisi) === 'baik'), 'Kondisi baik'],
                [count(r => norm(r.kondisi) === 'rusak'), 'Rusak'],
                [count(r => norm(r.kondisi) === 'hilang'), 'Hilang']
            ];
        } else {
            html = [
                [count(r => statusOf(r).includes('pengajuan')), 'Pengajuan'],
                [count(r => statusOf(r).includes('pinjam')), 'Sedang dipinjam'],
                [count(r => statusOf(r) === 'terlambat'), 'Terlambat'],
                [count(r => statusOf(r).includes('selesai') || statusOf(r).includes('kembali')), 'Selesai / kembali']
            ];
        }
        $('moduleStats').innerHTML = html.map(x => `<div class="stat"><strong>${x[0]}</strong><span>${x[1]}</span></div>`).join('');
    }

    async function renderReports() {
        let items = [], loans = [], kategori = [], ruangan = [];
        try {
            [items, loans, kategori, ruangan] = await Promise.all([db.list('barang'), db.list('peminjaman'), db.list('kategori'), db.list('ruangan')]);
            loans = SIIBS.rules.visibleLoans(loans, SIIBS.auth.user());
        } catch (err) { showError(err); }

        const units = fn => items.filter(fn).reduce((s, r) => s + (Number(r.jumlah) || 0), 0);
        const total = units(() => true), good = units(r => norm(r.kondisi) === 'baik'),
            bad = units(r => norm(r.kondisi) === 'rusak'), lost = units(r => norm(r.kondisi) === 'hilang');

        $('reportStats').innerHTML = [
            [total, 'Total barang'], [good, 'Kondisi baik'], [bad, 'Rusak'], [loans.length, 'Transaksi peminjaman']
        ].map(x => `<div class="stat"><strong>${x[0].toLocaleString('id-ID')}</strong><span>${x[1]}</span></div>`).join('');

        $('reportContent').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Indikator</th><th>Jumlah</th></tr></thead><tbody>
            <tr><td>Total unit inventaris</td><td>${total}</td></tr>
            <tr><td>Unit kondisi baik</td><td>${good}</td></tr>
            <tr><td>Unit rusak</td><td>${bad}</td></tr>
            <tr><td>Unit hilang</td><td>${lost}</td></tr>
            <tr><td>Kategori terdaftar</td><td>${kategori.length}</td></tr>
            <tr><td>Ruangan terdaftar</td><td>${ruangan.length}</td></tr></tbody></table></div>`;

        // Daftar inventaris lengkap (ikut tercetak)
        const sorted = [...items].sort((a, b) => String(a.kodeBarang).localeCompare(String(b.kodeBarang)));
        $('inventoryList').innerHTML = sorted.length
            ? `<div class="table-wrap"><table><thead><tr><th>No</th><th>Kode</th><th>Nama Barang</th><th>Kategori</th><th>Jumlah</th><th>Kondisi</th><th>Lokasi</th><th>Lantai</th></tr></thead><tbody>${sorted.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.kodeBarang)}</td><td>${esc(r.namaBarang)}</td><td>${esc(r.kategori)}</td><td>${esc(r.jumlah)}</td><td>${esc(r.kondisi)}</td><td>${esc(r.lokasi)}</td><td>${esc(r.lantai)}</td></tr>`).join('')}</tbody></table></div>`
            : 'Belum ada data barang.';

        const me = SIIBS.auth.user();
        if ($('printMeta')) $('printMeta').textContent = `Dicetak pada ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })} oleh ${me.nama} (${me.role})`;

        const counts = {};
        loans.forEach(r => {
            const s = SIIBS.rules.displayStatus(r) || 'Belum diatur';
            counts[s] = (counts[s] || 0) + (Number(r.jumlah) || 1);
        });
        $('loanReport').innerHTML = Object.keys(counts).length
            ? `<div class="table-wrap"><table><thead><tr><th>Status</th><th>Jumlah unit/transaksi</th></tr></thead><tbody>${Object.entries(counts).map(([s, n]) => `<tr><td><span class="tag ${statusClass(s)}">${SIIBS.esc(s)}</span></td><td>${n}</td></tr>`).join('')}</tbody></table></div>`
            : 'Belum ada transaksi peminjaman.';
    }

    /* ---------- simpan / aksi ---------- */
    /* ---------- pesan kesalahan di bawah kolom ---------- */
    function clearFieldErrors() {
        const box = $('formFields');
        box.querySelectorAll('.field-error').forEach(el => el.remove());
        box.querySelectorAll('[aria-invalid]').forEach(el => {
            el.removeAttribute('aria-invalid');
            el.removeAttribute('aria-describedby');
            el.classList.remove('has-error');
        });
    }

    // Tampilkan pesan tepat di bawah tiap kolom yang bermasalah dan fokuskan kolom pertama.
    // Mengembalikan false bila tidak ada kolom yang cocok (pesan lalu tampil sebagai notifikasi).
    function showFieldErrors(errors) {
        const box = $('formFields');
        let first = null;
        Object.entries(errors || {}).forEach(([name, message]) => {
            const el = box.querySelector(`[name="${name}"]`);
            if (!el || !message) return;
            box.querySelector(`#err_${name}`)?.remove();
            const p = document.createElement('p');
            p.className = 'field-error';
            p.id = 'err_' + name;
            p.setAttribute('role', 'alert');
            p.textContent = message;
            el.closest('.field').appendChild(p);
            el.setAttribute('aria-invalid', 'true');
            el.setAttribute('aria-describedby', p.id);
            el.classList.add('has-error');
            if (!first) first = el;
        });
        if (first) first.focus();
        return Boolean(first);
    }

    // Satu kolom diperbaiki -> pesan kolom itu hilang.
    function clearFieldError(e) {
        const el = e.target, p = el.closest('.field')?.querySelector('.field-error');
        if (!p) return;
        p.remove();
        el.removeAttribute('aria-invalid');
        el.removeAttribute('aria-describedby');
        el.classList.remove('has-error');
    }

    // Pemeriksaan wajib / min / max di sisi klien (pesan seragam di semua browser).
    function validateFields() {
        const errors = {};
        visibleFields().forEach(f => {
            const el = $('formFields').querySelector(`[name="${f.name}"]`);
            if (!el || el.readOnly) return;     // kolom terkunci terisi otomatis; server yang memeriksa
            const v = String(el.value ?? '').trim();
            if (el.required && v === '') { errors[f.name] = `${f.label} wajib diisi.`; return; }
            if (f.type === 'number' && v !== '') {
                if (el.min !== '' && Number(v) < Number(el.min)) errors[f.name] = `${f.label} minimal ${el.min}.`;
                else if (el.max !== '' && Number(v) > Number(el.max)) {
                    const lim = el.dataset.limit || f.limit;
                    errors[f.name] = `${f.label} tidak boleh lebih dari ${el.max}` + (lim ? (lim === 'tersedia' ? ' (stok tersedia).' : ' (stok).') : '.');
                }
            }
        });
        return errors;
    }

    async function saveForm(e) {
        e.preventDefault();
        clearFieldErrors();
        const clientErrors = validateFields();
        if (Object.keys(clientErrors).length) { showFieldErrors(clientErrors); return; }
        const data = Object.fromEntries(new FormData(e.currentTarget).entries());
        cfg.fields.forEach(f => { if (f.type === 'number') data[f.name] = Number(data[f.name] || 0); });
        if (cfg.mode === 'loans') {
            const me = SIIBS.auth.user();
            if (me.role === 'Pengguna') {
                // Pengguna biasa: selalu atas namanya sendiri dan berstatus Pengajuan.
                data.namaPeminjam = me.nama;
                data.peminjamUsername = me.username;
                data.status = 'Pengajuan';
            }
            if (!data.status) data.status = 'Pengajuan';
        }

        // Password kosong saat mengubah akun = tidak diganti.
        if (editingId && 'password' in data && !data.password) delete data.password;

        // Validasi cepat di sisi klien. Backend tetap WAJIB memvalidasi ulang.
        if (cfg.mode === 'crud') {
            const others = cache.filter(r => r.id !== editingId);
            const unique = cfg.unique || ['kode', 'nama'];
            const dup = {};
            for (const name of unique) {
                const f = cfg.fields.find(x => x.name === name);
                if (f && others.some(r => norm(r[name]) === norm(data[name]))) dup[name] = `${f.label} sudah digunakan. Gunakan nilai yang berbeda.`;
            }
            if (Object.keys(dup).length) {
                if (!showFieldErrors(dup)) toast(Object.values(dup)[0]);
                return;
            }
        }

        const wasEditing = Boolean(editingId);
        try {
            if (wasEditing) await db.update(resource, editingId, data);
            else await db.create(resource, data);
        } catch (err) {
            // Backend 422 dapat mengirim err.errors = { kode: "sudah dipakai" } -> tampil di bawah kolomnya.
            if (!showFieldErrors(err.errors)) toast((err.errors && Object.values(err.errors)[0]) || err.message || 'Gagal menyimpan data.');
            return;
        }
        closeForm();
        await refresh();
        render();
        toast(wasEditing ? 'Data berhasil diperbarui' : 'Data berhasil disimpan');
    }

    async function act(e) {
        const b = e.target.closest('[data-action]');
        if (!b) return;
        const action = b.dataset.action;
        const r = findRecord(b.dataset.id);
        if (!r) return;
        const rid = r.id ?? r.kodeBarang;

        try {
            if (action === 'edit') { openForm(r); return; }

            if (action === 'delete') {
                if (resource === 'pengguna' && norm(r.username) === norm(SIIBS.auth.user().username)) {
                    toast('Akun yang sedang dipakai tidak dapat dihapus.');
                    return;
                }
                const label = r.nama || r.namaBarang || r.username || r.namaPeminjam || r.id;
                const yes = await SIIBS.ui.confirm({
                    title: 'Hapus data?',
                    message: `"${label}" akan dihapus dan tidak dapat dikembalikan.`,
                    confirmText: 'Hapus',
                    danger: true
                });
                if (!yes) return;
                await db.remove(resource, rid);
                toast('Data dihapus');
            } else if (action === 'approve' || action === 'reject') {
                await db.update(resource, rid, { status: action === 'approve' ? 'Sedang Dipinjam' : 'Ditolak' });
                toast(action === 'approve' ? 'Pengajuan disetujui' : 'Pengajuan ditolak');
            } else if (action === 'return') {
                await db.update(resource, rid, { status: 'Selesai', tanggalAktualKembali: SIIBS.rules.today(), jamAktualKembali: SIIBS.rules.nowTime() });
                toast('Pengembalian dicatat');
            } else if (action === 'condition') {
                const next = prompt('Masukkan kondisi baru: Baik, Rusak, atau Hilang', r.kondisi || 'Baik');
                if (!next) return;
                if (!['baik', 'rusak', 'hilang'].includes(norm(next))) { toast('Kondisi harus Baik, Rusak, atau Hilang'); return; }
                await db.update(resource, rid, { kondisi: next[0].toUpperCase() + next.slice(1).toLowerCase() });
                toast('Kondisi barang diperbarui');
            }
        } catch (err) { showError(err); return; }

        await refresh();
        render();
    }

    /* ---------- event ---------- */
    $('logoutButton')?.addEventListener('click', () => SIIBS.auth.logout());
    $('addRecord')?.addEventListener('click', () => openForm());
    $('closeModal')?.addEventListener('click', closeForm);
    $('cancelModal')?.addEventListener('click', closeForm);
    $('modalBackdrop')?.addEventListener('click', e => { if (e.target.id === 'modalBackdrop') closeForm(); });
    $('recordForm')?.setAttribute('novalidate', '');   // pesan kesalahan kita sendiri, bukan balon bawaan browser
    $('recordForm')?.addEventListener('submit', saveForm);
    $('formFields')?.addEventListener('input', clearFieldError);
    $('formFields')?.addEventListener('change', clearFieldError);
    $('recordsBody')?.addEventListener('click', act);
    $('searchRecords')?.addEventListener('input', render);
    $('statusFilter')?.addEventListener('change', render);
    $('resetSearch')?.addEventListener('click', () => {
        if ($('searchRecords')) $('searchRecords').value = '';
        if ($('statusFilter')) $('statusFilter').value = '';
        render();
    });

    $('exportExcel')?.addEventListener('click', async () => {
        let items = [], loans = [];
        try {
            [items, loans] = await Promise.all([db.list('barang'), db.list('peminjaman')]);
        } catch (err) { showError(err); return; }
        loans = SIIBS.rules.visibleLoans(loans, SIIBS.auth.user());
        const inventaris = [['No', 'Kode', 'Nama Barang', 'Kategori', 'Jumlah', 'Dipinjam', 'Tersedia', 'Kondisi', 'Lokasi', 'Lantai', 'Harga Satuan (Rp)', 'Total Nilai (Rp)'],
            ...[...items].sort((a, b) => String(a.kodeBarang).localeCompare(String(b.kodeBarang))).map((b, i) => {
                const harga = Number(b.hargaSatuan) || 0, qty = Number(b.jumlah) || 0;
                return [i + 1, b.kodeBarang, b.namaBarang, b.kategori, qty, b.dipinjam ?? 0, b.tersedia ?? qty, b.kondisi, b.lokasi, b.lantai, harga, harga * qty];
            })];
        const dt = (d, j) => d ? d + (j ? ' ' + j : '') : '';
        const peminjaman = [['Peminjam', 'Barang', 'Lokasi', 'Lantai', 'Jumlah', 'Waktu Pinjam', 'Batas Kembali', 'Status', 'Waktu Dikembalikan', 'Keterlambatan'],
            ...loans.map(l => {
                const now = SIIBS.rules.overdueText(l), ret = SIIBS.rules.durationText(SIIBS.rules.returnedLateMinutes(l));
                return [l.namaPeminjam, l.namaBarang, l.lokasi, l.lantai, Number(l.jumlah) || 0, dt(l.tanggalPinjam, l.jamPinjam), dt(l.tanggalKembali, l.jamKembali),
                    SIIBS.rules.displayStatus(l), dt(l.tanggalAktualKembali, l.jamAktualKembali), now ? now + ' (belum kembali)' : ret];
            })];
        SIIBS.xlsx.download('laporan-inventaris.xlsx', [{ name: 'Inventaris', rows: inventaris }, { name: 'Peminjaman', rows: peminjaman }]);
        toast('Laporan Excel berhasil diekspor');
    });
    $('printReport')?.addEventListener('click', () => window.print());
    $('exportReport')?.addEventListener('click', async () => {
        let items = [];
        try { items = await db.list('barang'); } catch (err) { showError(err); return; }
        const csv = [
            ['Kode', 'Nama', 'Kategori', 'Jumlah', 'Kondisi', 'Lokasi', 'Lantai'],
            ...items.map(x => [x.kodeBarang, x.namaBarang, x.kategori, x.jumlah, x.kondisi, x.lokasi, x.lantai])
        ].map(row => row.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }));
        a.download = 'laporan-inventaris.csv';
        a.click();
        URL.revokeObjectURL(a.href);
        toast('Laporan berhasil diekspor');
    });

    /* ---------- mulai ---------- */
    setupSorting();
    refresh().then(render);

    // Mode demo: sinkron antar tab. Tidak dipakai saat memakai backend.
    if (SIIBS.config.USE_MOCK) {
        window.addEventListener('storage', e => {
            if (!e.key || e.key.startsWith('siibs_')) refresh().then(render);
        });
    }
})();
