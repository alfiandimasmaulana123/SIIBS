<?php
namespace App\Models;

use CodeIgniter\Model;

class PeminjamModel extends Model
{
    protected $table = 'peminjam';
    protected $primaryKey = 'id';
    protected $returnType = 'array';
    protected $useAutoIncrement = true;

    protected $allowedFields = [
        'nomor_identitas',
        'nama',
        'jenis_peminjam',
        'kelas',
        'status'
    ];

    protected $useTimestamps = false;
}
