<?php
// Serves the React shell with the HTTP status and <head> metadata of the requested URL.
// seo.json is written by the Vite build from src/utilities/seoPages.json.

$seo = json_decode(file_get_contents(__DIR__ . '/seo.json'), true);
// The initial HTML is in Bulgarian; React switches to English metadata when selected.
$content = $seo['bg'];

$path = rawurldecode(explode('?', $_SERVER['REQUEST_URI'] ?? '/', 2)[0]);
$path = rtrim($path, '/') ?: '/';

$status = 404;
$meta = $content['notFound'];
$canonical = $path;
$query = '';
$image = $seo['siteUrl'] . '/images/share-image.jpg';

$pagePath = isset($content['pages'][$path]) ? $path : null;
foreach ($seo['aliases'] as $alias) {
    if ($pagePath === null && preg_match('#' . $alias['pattern'] . '#u', $path)) {
        $pagePath = $alias['page'];
        $canonical = $alias['canonical'] ?? $path;
    }
}
if ($pagePath !== null) {
    $status = 200;
    $meta = $content['pages'][$pagePath];
    $page = $_GET['page'] ?? '';
    if (in_array($pagePath, $seo['paginated'], true) && is_string($page) && preg_match('/^\d+$/', $page) && (int) $page > 1) {
        $query = '?page=' . (int) $page;
    }
} elseif (
    preg_match('#^(/(?:news-and-events|news|events|exhibitions))/[^/]+$#u', $path, $detail)
    || preg_match('#^(/(?:main-collections|virtual-collections))/detail/[^/]+/[^/]+$#u', $path, $detail)
) {
    $status = 200;
    $meta = $content['pages'][$detail[1]];
}

http_response_code($status);
header("Content-Security-Policy: frame-ancestors 'self'");
header("Strict-Transport-Security: max-age=63072000; includeSubdomains; preload");
header("X-Frame-Options: SAMEORIGIN");
header("X-XSS-Protection: 1; mode=block");
header("X-Content-Type-Options: nosniff");
header("Referrer-Policy: strict-origin-when-cross-origin");
header('Cache-Control: must-revalidate, proxy-revalidate');
if ($status === 404) {
    header('X-Robots-Tag: noindex');
}

$canonicalUrl = $seo['siteUrl'] . implode('/', array_map('rawurlencode', explode('/', $canonical))) . $query;
$escape = function ($value) {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
};

echo strtr(file_get_contents(__DIR__ . '/react.html'), [
    '__SEO_TITLE__' => $escape($meta['title']),
    '__SEO_DESCRIPTION__' => $escape($meta['description']),
    '__SEO_CANONICAL__' => $escape($canonicalUrl),
    '__SEO_IMAGE__' => $escape($image),
    '__SEO_TYPE__' => 'website',
]);
