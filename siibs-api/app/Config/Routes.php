
<?php

use CodeIgniter\Router\RouteCollection;

/**
 * @var RouteCollection $routes
 */
$routes->get('/', 'Home::index');
$routes->get('cek-db', 'DbTest::index');

$routes->group('api', function ($routes) {

    // PEMINJAM: GET
    $routes->get('peminjam', 'PeminjamController::index');
    $routes->get('peminjam/(:num)', 'PeminjamController::show/$1');

    // PEMINJAM: POST, PUT, DELETE
    $routes->post('peminjam', 'PeminjamController::create');
    $routes->put('peminjam/(:num)', 'PeminjamController::update/$1');
    $routes->delete('peminjam/(:num)', 'PeminjamController::delete/$1');

    // PEMINJAM: OPTIONS untuk pemeriksaan CORS browser
    $routes->options('peminjam', 'PeminjamController::index');
    $routes->options('peminjam/(:num)', 'PeminjamController::show/$1');
});
