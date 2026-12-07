/* =====================================================================
   Rekapitulasi Barang — skrip halaman (Rekapitulasi.html)
   Menjumlahkan barang per NAMA di setiap LANTAI, lengkap dengan total semua lantai.
   Contoh: Kursi Siswa -> Lantai 1: 60, Lantai 2: 60, Lantai 3: 100, Total: 220.
   Data lewat SIIBS.db (js/siibs-core.js). File ini mandiri.
   ===================================================================== */
(function () {
    'use strict';

    if (!SIIBS.auth.requireLogin()) return;
    SIIBS.auth.fillUserInfo();

    const $ = id => document.getElementById(id);
    const { db, norm } = SIIBS;
    const fmt = n => Number(n || 0).toLocaleString('id-ID');
    const NO_FLOOR = '';                       // kunci untuk barang yang lantainya belum diisi
    const floorLabel = f => (f === NO_FLOOR ? 'Tanpa lantai' : f);

    let items = [];                            // seluruh barang dari server/mock
    let floors = [];                           // daftar lantai (kolom tabel)
    const state = { q: '', kategori: '', kondisi: '', sort: { key: 'nama', dir: 1 }, open: new Set() };

    function toast(msg) {
        const t = $('toast');
        if (!t) return;
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(window._siibsToast);
        window._siibsToast = setTimeout(() => t.classList.remove('show'), 2800);
    }
    $('logoutButton')?.addEventListener('click', () => SIIBS.auth.logout());

    /* ---------- data ---------- */
    const floorNo = l => { const m = /(\d+)/.exec(l || ''); return m ? Number(m[1]) : 9999; };

    async function load() {
        let ruangan = [], kategori = [], kondisi = [];
        try {
            [items, ruangan, kategori, kondisi] = await Promise.all([db.list('barang'), db.list('ruangan'), db.list('kategori'), db.list('kondisi')]);
        } catch (err) {
            toast(err.message || 'Data tidak dapat dimuat.');
        }
        // Kolom lantai = gabungan lantai pada barang dan pada data Ruangan, diurutkan Lantai 1, 2, 3, ...
        const set = new Set([...items.map(b => b.lantai || NO_FLOOR), ...ruangan.map(r => r.lantai).filter(Boolean)]);
        floors = [...set].sort((a, b) => (a === NO_FLOOR) - (b === NO_FLOOR) || floorNo(a) - floorNo(b) || String(a).localeCompare(String(b), 'id'));
        fillSelect($('recapKategori'), 'Semua kategori', [...new Set([...kategori.map(k => k.nama), ...items.map(b => b.kategori)].filter(Boolean))]);
        fillSelect($('recapKondisi'), 'Semua kondisi', [...new Set([...kondisi.map(k => k.nama), ...items.map(b => b.kondisi)].filter(Boolean))]);
        render();
    }

    function fillSelect(sel, placeholder, values) {
        const keep = sel.value;
        sel.innerHTML = `<option value="">${placeholder}</option>` + values.map(v => `<option value="${SIIBS.esc(v)}">${SIIBS.esc(v)}</option>`).join('');
        sel.value = values.includes(keep) ? keep : '';
    }

    /* ---------- hitung ---------- */
    function filtered() {
        const q = norm(state.q);
        return items.filter(b =>
            (!q || [b.namaBarang, b.kodeBarang, b.kategori].some(v => norm(v).includes(q))) &&
            (!state.kategori || b.kategori === state.kategori) &&
            (!state.kondisi || b.kondisi === state.kondisi));
    }

    // Kelompokkan per nama barang: jumlah tiap lantai, total, rincian ruangan & kondisi.
    function group(rows) {
        const map = new Map();
        rows.forEach(b => {
            const key = norm(b.namaBarang), fl = b.lantai || NO_FLOOR, qty = Number(b.jumlah) || 0;
            if (!map.has(key)) map.set(key, { key, nama: b.namaBarang, kategori: new Set(), perFloor: {}, rooms: {}, kondisi: {}, kode: [], total: 0 });
            const g = map.get(key);
            g.kategori.add(b.kategori || '-');
            g.perFloor[fl] = (g.perFloor[fl] || 0) + qty;
            (g.rooms[fl] = g.rooms[fl] || {})[b.lokasi || '-'] = ((g.rooms[fl] || {})[b.lokasi || '-'] || 0) + qty;
            g.kondisi[b.kondisi || '-'] = (g.kondisi[b.kondisi || '-'] || 0) + qty;
            g.kode.push(b.kodeBarang);
            g.total += qty;
        });
        return [...map.values()];
    }

    function sortGroups(groups) {
        const { key, dir } = state.sort;
        const val = g => key === 'nama' ? g.nama : key === 'kategori' ? [...g.kategori].join(', ') : key === 'total' ? g.total : (g.perFloor[key.slice(2)] || 0);
        return [...groups].sort((a, b) => {
            const x = val(a), y = val(b);
            if (typeof x === 'number') return (x - y) * dir || a.nama.localeCompare(b.nama, 'id');
            return String(x).localeCompare(String(y), 'id', { numeric: true, sensitivity: 'base' }) * dir;
        });
    }

    // Beri tanda pada bagian nama yang cocok dengan pencarian (aman dari HTML).
    function highlight(text, q) {
        const raw = String(text ?? ''), at = q ? raw.toLowerCase().indexOf(q.toLowerCase()) : -1;
        if (at < 0) return SIIBS.esc(raw);
        return SIIBS.esc(raw.slice(0, at)) + '<mark class="hl">' + SIIBS.esc(raw.slice(at, at + q.length)) + '</mark>' + SIIBS.esc(raw.slice(at + q.length));
    }

    /* ---------- tampilan ---------- */
    function render() {
        const rows = filtered(), groups = sortGroups(group(rows)), q = state.q.trim();
        const colTotals = {}, grand = groups.reduce((n, g) => n + g.total, 0);
        floors.forEach(f => { colTotals[f] = groups.reduce((n, g) => n + (g.perFloor[f] || 0), 0); });

        // kalimat ringkas: jawaban langsung untuk pencarian
        const parts = floors.filter(f => colTotals[f] > 0).map(f => `${floorLabel(f)}: ${fmt(colTotals[f])}`);
        const filterOn = q || state.kategori || state.kondisi;
        $('recapSentence').innerHTML = filterOn
            ? (groups.length
                ? `${q ? `Total “<strong>${SIIBS.esc(q)}</strong>”` : 'Total hasil filter'}: <strong>${fmt(grand)} unit</strong>` + (parts.length ? ` — ${SIIBS.esc(parts.join(', '))}.` : '.')
                : `Tidak ada barang yang cocok${q ? ` dengan “${SIIBS.esc(q)}”` : ''}.`)
            : '';

        $('recapSummary').innerHTML =
            `<div class="recap-card total"><strong>${fmt(grand)}</strong><span>Total unit${filterOn ? ' (hasil filter)' : ''}</span></div>` +
            `<div class="recap-card"><strong>${fmt(groups.length)}</strong><span>Jenis barang</span></div>` +
            floors.map(f => `<div class="recap-card"><strong>${fmt(colTotals[f])}</strong><span>${SIIBS.esc(floorLabel(f))}</span></div>`).join('');
        $('recapCount').textContent = `${fmt(groups.length)} jenis barang · ${fmt(rows.length)} baris data`;

        const sortCls = k => state.sort.key === k ? (state.sort.dir === 1 ? ' sorted-asc' : ' sorted-desc') : '';
        const aria = k => state.sort.key === k ? (state.sort.dir === 1 ? 'ascending' : 'descending') : 'none';
        const th = (k, label, extra = '') => `<th class="sortable${sortCls(k)} ${extra}" data-sort="${SIIBS.esc(k)}" tabindex="0" aria-sort="${aria(k)}">${SIIBS.esc(label)}</th>`;
        $('recapHead').innerHTML = `<tr><th>No</th>${th('nama', 'Nama Barang')}${th('kategori', 'Kategori')}` +
            floors.map(f => th('f:' + f, floorLabel(f), 'num')).join('') + th('total', 'Total', 'num total-col') + '</tr>';

        const span = floors.length + 4;
        if (!groups.length) {
            $('recapBody').innerHTML = `<tr><td class="empty" colspan="${span}"><i class="fa-solid fa-table-list"></i><strong>Tidak ada data</strong>Coba kata kunci atau filter lain.</td></tr>`;
            $('recapFoot').innerHTML = '';
            return;
        }
        $('recapBody').innerHTML = groups.map((g, i) => {
            const open = state.open.has(g.key);
            const cells = floors.map(f => { const n = g.perFloor[f] || 0; return `<td class="num${n ? '' : ' zero'}">${n ? fmt(n) : '–'}</td>`; }).join('');
            let html = `<tr><td>${i + 1}</td><td><button class="recap-toggle" type="button" data-key="${SIIBS.esc(g.key)}" aria-expanded="${open}" aria-label="Rincian ${SIIBS.esc(g.nama)}"><i class="fa-solid fa-chevron-right"></i></button>${highlight(g.nama, q)}</td>` +
                `<td>${SIIBS.esc([...g.kategori].join(', '))}</td>${cells}<td class="num total-col">${fmt(g.total)}</td></tr>`;
            if (open) {
                const rooms = floors.filter(f => g.rooms[f]).map(f => `<li><strong>${SIIBS.esc(floorLabel(f))}</strong>: ` +
                    Object.entries(g.rooms[f]).map(([r, n]) => `${SIIBS.esc(r)} (${fmt(n)})`).join(', ') + '</li>').join('');
                const kond = Object.entries(g.kondisi).map(([k, n]) => `${SIIBS.esc(k)} ${fmt(n)}`).join(' · ');
                html += `<tr class="recap-detail"><td colspan="${span}"><p class="muted">Kode barang: ${SIIBS.esc(g.kode.join(', '))}</p><ul>${rooms}</ul><p class="muted" style="margin-top:6px">Kondisi: ${kond}</p></td></tr>`;
            }
            return html;
        }).join('');
        $('recapFoot').innerHTML = `<tr><td colspan="3">Total semua lantai</td>${floors.map(f => `<td class="num">${fmt(colTotals[f])}</td>`).join('')}<td class="num total-col">${fmt(grand)}</td></tr>`;
    }

    /* ---------- aksi ---------- */
    let timer;
    $('recapSearch').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value; render(); }, 120); });
    $('recapKategori').addEventListener('change', e => { state.kategori = e.target.value; render(); });
    $('recapKondisi').addEventListener('change', e => { state.kondisi = e.target.value; render(); });
    $('recapReset').addEventListener('click', () => {
        state.q = state.kategori = state.kondisi = '';
        $('recapSearch').value = ''; $('recapKategori').value = ''; $('recapKondisi').value = '';
        render();
    });

    function sortBy(th) {
        const key = th.dataset.sort;
        state.sort = state.sort.key === key ? { key, dir: -state.sort.dir } : { key, dir: key === 'nama' || key === 'kategori' ? 1 : -1 };
        render();
    }
    $('recapHead').addEventListener('click', e => { const th = e.target.closest('th[data-sort]'); if (th) sortBy(th); });
    $('recapHead').addEventListener('keydown', e => {
        const th = e.target.closest('th[data-sort]');
        if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th); }
    });
    $('recapBody').addEventListener('click', e => {
        const b = e.target.closest('.recap-toggle');
        if (!b) return;
        state.open.has(b.dataset.key) ? state.open.delete(b.dataset.key) : state.open.add(b.dataset.key);
        render();
    });

    $('printRecap').addEventListener('click', () => {
        const me = SIIBS.auth.user();
        $('printMeta').textContent = `Dicetak pada ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })} oleh ${me.nama} (${me.role})` +
            (state.q || state.kategori || state.kondisi ? ` — filter: ${[state.q && `“${state.q}”`, state.kategori, state.kondisi].filter(Boolean).join(', ')}` : '');
        window.print();
    });

    $('exportRecap').addEventListener('click', () => {
        const rows = filtered(), groups = sortGroups(group(rows));
        const head = ['No', 'Nama Barang', 'Kategori', ...floors.map(floorLabel), 'Total'];
        const body = groups.map((g, i) => [i + 1, g.nama, [...g.kategori].join(', '), ...floors.map(f => g.perFloor[f] || 0), g.total]);
        const foot = ['', 'Total semua lantai', '', ...floors.map(f => groups.reduce((n, g) => n + (g.perFloor[f] || 0), 0)), groups.reduce((n, g) => n + g.total, 0)];
        const detail = [['Nama Barang', 'Kode', 'Kategori', 'Lantai', 'Lokasi', 'Kondisi', 'Jumlah'],
            ...[...rows].sort((a, b) => String(a.namaBarang).localeCompare(String(b.namaBarang), 'id') || floorNo(a.lantai) - floorNo(b.lantai))
                .map(b => [b.namaBarang, b.kodeBarang, b.kategori, b.lantai, b.lokasi, b.kondisi, Number(b.jumlah) || 0])];
        SIIBS.xlsx.download('rekapitulasi-barang.xlsx', [{ name: 'Rekap per Lantai', rows: [head, ...body, foot] }, { name: 'Rincian', rows: detail }]);
        toast('Rekapitulasi berhasil diekspor');
    });

    load();

    // Mode demo: ikut diperbarui bila data berubah di tab lain.
    if (SIIBS.config.USE_MOCK) window.addEventListener('storage', e => { if (!e.key || e.key.startsWith('siibs_')) load(); });
})();
