<?php
namespace Config;

use CodeIgniter\Config\BaseConfig;

class Cors extends BaseConfig
{
    public array $allowedOrigins = [
        'http://127.0.0.1:5500',
        'http://localhost:5500',
    ];

    public array $allowedOriginsPatterns = [];

    public bool $supportsCredentials = false;

    public array $allowedHeaders = [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-Requested-With',
    ];

    public array $exposedHeaders = [];

    public array $allowedMethods = [
        'GET',
        'POST',
        'PUT',
        'PATCH',
        'DELETE',
        'OPTIONS',
    ];

    public int $maxAge = 7200;
}