<?php

namespace App\Controllers;

class DbTest extends BaseController
{
    public function index()
    {
        $db = \Config\Database::connect();

        return $this->response->setJSON([
            'status' => 'success',
            'message' => 'Database SIIBS berhasil terhubung',
            'jumlah_tabel' => count($db->listTables()),
            'tabel' => $db->listTables()
        ]);
    }
}