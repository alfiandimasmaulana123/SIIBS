/* Halaman detail barang (hanya baca). Data lewat SIIBS.db. */
(function () {
    'use strict';
    if (!SIIBS.auth.requireLogin()) return;
    SIIBS.auth.fillUserInfo();

    const $ = id => document.getElementById(id);
    const esc = v => SIIBS.esc(v === undefined || v === null || v === '' ? '—' : v);
    const rupiah = n => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
    const tanggal = iso => iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
    const tagClass = k => ({ baik: 'good', rusak: 'pending', hilang: 'bad' }[SIIBS.norm(k)] || '');

    function toast(msg) {
        const t = $('toast');
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(window._siibsToast);
        window._siibsToast = setTimeout(() => t.classList.remove('show'), 2800);
    }
    $('logoutButton')?.addEventListener('click', () => SIIBS.auth.logout());

    const id = new URLSearchParams(window.location.search).get('id');

    function row(label, valueHtml) {
        return `<div><dt>${label}</dt><dd>${valueHtml}</dd></div>`;
    }

    // Isi QR: alamat halaman detail bila dibuka dari server (http/https/file); selain itu cukup kode barang.
    function qrText(b) {
        try {
            if (/^(https?|file):$/.test(location.protocol)) {
                return new URL('Detail_barang.html', location.href).href.split('?')[0] + '?id=' + encodeURIComponent(b.id ?? b.kodeBarang);
            }
        } catch (e) { /* abaikan */ }
        return String(b.kodeBarang || '');
    }

    function makeQr(text, cell) {
        if (typeof qrcode !== 'function' || !text) return '';
        const qr = qrcode(0, 'M');
        qr.addData(text);
        qr.make();
        return qr.createSvgTag(cell, 2);
    }

    async function load() {
        if (!id) { $('detailBody').innerHTML = '<p class="muted">Barang tidak ditentukan.</p>'; return; }
        let b;
        try {
            b = await SIIBS.db.get('barang', id);
        } catch (err) {
            $('detailBody').innerHTML = `<p class="muted">${SIIBS.esc(err.message || 'Barang tidak ditemukan.')}</p>`;
            return;
        }
        $('editLink').href = 'Tambahbarang.html?from=semua_barang&id=' + encodeURIComponent(b.id ?? b.kodeBarang);
        document.title = (b.namaBarang || 'Detail Barang') + ' | SIIBS';

        const photo = b.foto
            ? `<img class="detail-photo" src="${SIIBS.esc(b.foto)}" alt="Foto ${SIIBS.esc(b.namaBarang)}">`
            : '<div class="detail-photo detail-photo-empty"><i class="fa-regular fa-image"></i><span>Belum ada foto</span></div>';
        const total = (Number(b.hargaSatuan) || 0) * (Number(b.jumlah) || 0);
        const qrSvg = makeQr(qrText(b), 4);

        $('detailBody').innerHTML = `
            <div class="detail-layout">
                <div>
                    ${photo}
                    <div class="qr-box">
                        <div class="qr-code" role="img" aria-label="Kode QR ${SIIBS.esc(b.kodeBarang)}">${qrSvg}</div>
                        <small class="muted">Kode QR barang — pindai untuk membuka detailnya</small>
                        <button class="btn" id="printLabel" type="button"><i class="fa-solid fa-print"></i> Cetak label</button>
                    </div>
                </div>
                <div class="label-print" id="labelPrint">
                    <div class="label-card">
                        <div class="label-qr">${makeQr(qrText(b), 6)}</div>
                        <div class="label-text">
                            <strong>${esc(b.kodeBarang)}</strong>
                            <span>${esc(b.namaBarang)}</span>
                            <small>${esc(b.lokasi)}${b.lantai ? ' · ' + SIIBS.esc(b.lantai) : ''}</small>
                            <small>SMK Wachid Hasyim Surabaya</small>
                        </div>
                    </div>
                </div>
                <div>
                    <h3 class="detail-title">${esc(b.namaBarang)}</h3>
                    <p class="muted">${esc(b.kodeBarang)}</p>
                    <dl class="detail-list">
                        ${row('Kategori', esc(b.kategori))}
                        ${row('Kondisi', `<span class="tag ${tagClass(b.kondisi)}">${esc(b.kondisi)}</span>`)}
                        ${row('Lokasi', esc(b.lokasi))}
                        ${row('Lantai', esc(b.lantai))}
                        ${row('Jumlah', esc(b.jumlah))}
                        ${row('Stok tersedia', b.tersedia === undefined ? '—' : `${b.tersedia} unit <span class="muted">(${b.dipinjam || 0} sedang dipinjam)</span>`)}
                        ${row('Tanggal pembelian', tanggal(b.tanggalPembelian))}
                        ${row('Harga satuan', b.hargaSatuan ? rupiah(b.hargaSatuan) : '—')}
                        ${row('Total nilai', b.hargaSatuan ? rupiah(total) : '—')}
                        ${row('Deskripsi', esc(b.deskripsi))}
                    </dl>
                </div>
            </div>`;
    }
    // Cetak label: hanya area label yang ikut tercetak (lihat CSS @media print).
    document.addEventListener('click', e => {
        if (!e.target.closest('#printLabel')) return;
        document.body.classList.add('printing-label');
        window.print();
        setTimeout(() => document.body.classList.remove('printing-label'), 500);
    });
    window.addEventListener('afterprint', () => document.body.classList.remove('printing-label'));

    load();
})();
