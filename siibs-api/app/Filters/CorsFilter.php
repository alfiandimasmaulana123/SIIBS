<?php
namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

class CorsFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        $cors = config('Cors');
        $origin = $request->getHeaderLine('Origin');
        $response = service('response');

        if (in_array($origin, $cors->allowedOrigins, true)) {
            $response->setHeader('Access-Control-Allow-Origin', $origin);
        }

        $response->setHeader('Vary', 'Origin');
        $response->setHeader(
            'Access-Control-Allow-Methods',
            implode(', ', $cors->allowedMethods)
        );
        $response->setHeader(
            'Access-Control-Allow-Headers',
            implode(', ', $cors->allowedHeaders)
        );
        $response->setHeader(
            'Access-Control-Max-Age',
            (string) $cors->maxAge
        );

        if (strtoupper($request->getMethod()) === 'OPTIONS') {
            return $response->setStatusCode(204);
        }

        return null;
    }

    public function after(
        RequestInterface $request,
        ResponseInterface $response,
        $arguments = null
    ) {
        $cors = config('Cors');
        $origin = $request->getHeaderLine('Origin');

        if (in_array($origin, $cors->allowedOrigins, true)) {
            $response->setHeader('Access-Control-Allow-Origin', $origin);
        }

        $response->setHeader('Vary', 'Origin');
        $response->setHeader(
            'Access-Control-Allow-Methods',
            implode(', ', $cors->allowedMethods)
        );
        $response->setHeader(
            'Access-Control-Allow-Headers',
            implode(', ', $cors->allowedHeaders)
        );

        return $response;
    }
}