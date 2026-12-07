<?php
namespace App\Controllers;

use App\Models\PeminjamModel;
use CodeIgniter\RESTful\ResourceController;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;
use Psr\Log\LoggerInterface;

class PeminjamController extends ResourceController
{
    protected $format = 'json';
    protected $peminjamModel;

    public function initController(
        RequestInterface $request,
        ResponseInterface $response,
        LoggerInterface $logger
    ) {
        parent::initController($request, $response, $logger);

        $this->peminjamModel = new PeminjamModel();
    }

    // GET /api/peminjam
    public function index()
    {
        $jenis = $this->request->getGet('jenis');
        $cari = trim((string) $this->request->getGet('q'));

        $builder = $this->peminjamModel;

        if ($jenis !== null && $jenis !== '') {
            if (!in_array($jenis, ['guru', 'siswa'], true)) {
                return $this->failValidationErrors(
                    'Jenis peminjam hanya boleh guru atau siswa'
                );
            }

            $builder->where('jenis_peminjam', $jenis);
        }

        if ($cari !== '') {
            $builder->groupStart()
                ->like('nama', $cari)
                ->orLike('nomor_identitas', $cari)
                ->groupEnd();
        }

        $data = $builder->orderBy('nama', 'ASC')->findAll();

        return $this->respond([
            'status' => true,
            'message' => 'Data peminjam berhasil diambil',
            'data' => $data
        ]);
    }

    // GET /api/peminjam/{id}
    public function show($id = null)
    {
        $data = $this->peminjamModel->find($id);

        if (!$data) {
            return $this->failNotFound(
                'Data peminjam tidak ditemukan'
            );
        }

        return $this->respond([
            'status' => true,
            'data' => $data
        ]);
    }

    // POST /api/peminjam
    public function create()
    {
        $data = $this->request->getJSON(true);

        if (!is_array($data)) {
            return $this->failValidationErrors(
                'Format JSON tidak valid'
            );
        }

        $rules = [
            'nomor_identitas' => 'required|max_length[50]',
            'nama' => 'required|max_length[150]',
            'jenis_peminjam' => 'required|in_list[guru,siswa]',
            'kelas' => 'permit_empty|max_length[50]',
            'status' => 'permit_empty|in_list[aktif,nonaktif]'
        ];

        if (!$this->validateData($data, $rules)) {
            return $this->failValidationErrors(
                $this->validator->getErrors()
            );
        }

        $nomor = trim($data['nomor_identitas']);
        $nama = trim($data['nama']);
        $jenis = $data['jenis_peminjam'];

        if ($nomor === '' || $nama === '') {
            return $this->failValidationErrors(
                'Nama dan nomor identitas wajib diisi'
            );
        }

        $kelas = isset($data['kelas'])
            ? trim($data['kelas'])
            : null;

        if ($jenis === 'guru') {
            $kelas = null;
        }

        if ($jenis === 'siswa' && ($kelas === null || $kelas === '')) {
            return $this->failValidationErrors([
                'kelas' => 'Kelas wajib diisi untuk siswa'
            ]);
        }

        // Identitas harus unik untuk jenis peminjam yang sama.
        $duplikat = $this->peminjamModel
            ->where('jenis_peminjam', $jenis)
            ->where('nomor_identitas', $nomor)
            ->first();

        if ($duplikat) {
            return $this->respond([
                'status' => false,
                'message' => 'Nomor identitas sudah terdaftar'
            ], 409);
        }

        $id = $this->peminjamModel->insert([
            'nomor_identitas' => $nomor,
            'nama' => $nama,
            'jenis_peminjam' => $jenis,
            'kelas' => $kelas,
            'status' => $data['status'] ?? 'aktif'
        ]);

        if (!$id) {
            return $this->failValidationErrors(
                $this->peminjamModel->errors()
            );
        }

        return $this->respondCreated([
            'status' => true,
            'message' => 'Peminjam berhasil ditambahkan',
            'data' => $this->peminjamModel->find($id)
        ]);
    }

    // PUT /api/peminjam/{id}
    public function update($id = null)
    {
        $existing = $this->peminjamModel->find($id);

        if (!$existing) {
            return $this->failNotFound(
                'Data peminjam tidak ditemukan'
            );
        }

        $data = $this->request->getJSON(true);

        if (!is_array($data)) {
            return $this->failValidationErrors(
                'Format JSON tidak valid'
            );
        }

        $rules = [
            'nomor_identitas' => 'required|max_length[50]',
            'nama' => 'required|max_length[150]',
            'jenis_peminjam' => 'required|in_list[guru,siswa]',
            'kelas' => 'permit_empty|max_length[50]',
            'status' => 'required|in_list[aktif,nonaktif]'
        ];

        if (!$this->validateData($data, $rules)) {
            return $this->failValidationErrors(
                $this->validator->getErrors()
            );
        }

        $nomor = trim($data['nomor_identitas']);
        $nama = trim($data['nama']);
        $jenis = $data['jenis_peminjam'];

        if ($nomor === '' || $nama === '') {
            return $this->failValidationErrors(
                'Nama dan nomor identitas wajib diisi'
            );
        }

        $kelas = isset($data['kelas'])
            ? trim($data['kelas'])
            : null;

        if ($jenis === 'guru') {
            $kelas = null;
        }

        if ($jenis === 'siswa' && ($kelas === null || $kelas === '')) {
            return $this->failValidationErrors([
                'kelas' => 'Kelas wajib diisi untuk siswa'
            ]);
        }

        $duplikat = $this->peminjamModel
            ->where('jenis_peminjam', $jenis)
            ->where('nomor_identitas', $nomor)
            ->where('id !=', $id)
            ->first();

        if ($duplikat) {
            return $this->respond([
                'status' => false,
                'message' => 'Nomor identitas sudah digunakan'
            ], 409);
        }

        $berhasil = $this->peminjamModel->update($id, [
            'nomor_identitas' => $nomor,
            'nama' => $nama,
            'jenis_peminjam' => $jenis,
            'kelas' => $kelas,
            'status' => $data['status']
        ]);

        if (!$berhasil) {
            return $this->failValidationErrors(
                $this->peminjamModel->errors()
            );
        }

        return $this->respond([
            'status' => true,
            'message' => 'Data peminjam berhasil diperbarui',
            'data' => $this->peminjamModel->find($id)
        ]);
    }

    // DELETE /api/peminjam/{id}
    public function delete($id = null)
    {
        $peminjam = $this->peminjamModel->find($id);

        if (!$peminjam) {
            return $this->failNotFound(
                'Data peminjam tidak ditemukan'
            );
        }

        $db = \Config\Database::connect();

        $pengajuan = $db->table('pengajuan')
            ->where('peminjam_id', $id)
            ->countAllResults();

        $peminjaman = $db->table('peminjaman')
            ->where('peminjam_id', $id)
            ->countAllResults();

        if ($pengajuan > 0 || $peminjaman > 0) {
            return $this->respond([
                'status' => false,
                'message' => 'Peminjam memiliki riwayat transaksi. Ubah status menjadi nonaktif.'
            ], 409);
        }

        if (!$this->peminjamModel->delete($id)) {
            return $this->failServerError(
                'Gagal menghapus data peminjam'
            );
        }

        return $this->respondDeleted([
            'status' => true,
            'message' => 'Data peminjam berhasil dihapus'
        ]);
    }
}
