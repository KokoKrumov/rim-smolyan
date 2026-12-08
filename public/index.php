<?php
require_once __DIR__ . '/seo.php';

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path = rawurldecode($path);
$path = $path === '/' ? '/' : rtrim($path, '/');
$query = $_GET;

$staticPaths = [
    '/',
    '/funds',
    '/collections',
    '/main-collections',
    '/virtual-collections',
    '/exhibitions',
    '/news-and-events',
    '/news',
    '/events',
    '/about-us',
    '/museum-games',
    '/museum-games/regulation',
    '/services',
    '/prices',
    '/contact-us',
    '/support-us',
    '/administrative',
    '/privacy-policy',
    '/terms',
    '/house-museum-laszlo-nagy',
];
$validPath = in_array($path, $staticPaths, true);
$article = null;
$articleRoute = preg_match('#^/(news-and-events|news|events|exhibitions)/([^/]+)$#u', $path, $articleMatch);
$collectionItemRoute = preg_match(
    '#^/(main-collections|virtual-collections)/detail/([^/]+)/([^/]+)$#u',
    $path,
    $collectionMatch
);

if (!$validPath && preg_match('#^/about-us/[^/]+$#', $path)) {
    $validPath = true;
}
if (!$validPath && preg_match('#^/administrative/[^/]+/[^/]+$#', $path)) {
    $validPath = true;
}
if (!$validPath && preg_match('#^/(main-collections|virtual-collections)/intro/[^/]+$#', $path)) {
    $validPath = true;
}
if ($articleRoute || $collectionItemRoute) {
    $slug = $articleRoute ? $articleMatch[2] : $collectionMatch[3];
    try {
        $article = museum_fetch_wordpress_post(rawurldecode($slug));
        if ($article === null) {
            http_response_code(404);
            header('X-Robots-Tag: noindex');
        } else {
            $validPath = true;
        }
    } catch (RuntimeException $error) {
        error_log($error->getMessage());
        http_response_code(503);
        header('Retry-After: 60');
        header('Cache-Control: no-store');
    }
}

// Security headers
header("Content-Security-Policy: frame-ancestors 'self'");
header("Strict-Transport-Security: max-age=63072000; includeSubdomains; preload");
header("X-Frame-Options: SAMEORIGIN");
header("X-XSS-Protection: 1; mode=block");
header("X-Content-Type-Options: nosniff");
header("Referrer-Policy: strict-origin-when-cross-origin");
header("Cache-Control: must-revalidate, proxy-revalidate");

if (!$validPath && http_response_code() !== 503) {
    http_response_code(404);
    header('X-Robots-Tag: noindex');
} elseif ($validPath) {
    http_response_code(200);
}

$canonical = museum_canonical_path($path, $query, $article);
$metadata = museum_static_metadata($path);
$metadata['canonical'] = $canonical;

if ($article !== null) {
    $title = museum_html_text($article['title']['rendered'] ?? '');
    $description = museum_html_text($article['excerpt']['rendered'] ?? '');
    if ($description === '') {
        $description = museum_html_text($article['content']['rendered'] ?? '');
    }
    $siteName = 'Регионален исторически музей „Стою Шишков“ – Смолян';
    $metadata['title'] = $title . ' | ' . $siteName;
    $metadata['description'] = museum_truncate_description($description ?: $title);
    $metadata['type'] = 'article';
    $media = $article['_embedded']['wp:featuredmedia'][0]['source_url'] ?? '';
    if (filter_var($media, FILTER_VALIDATE_URL) && str_starts_with($media, 'https://')) {
        $metadata['image'] = $media;
    }
}

ob_start();
include __DIR__ . '/react.html';
$html = ob_get_clean();
echo museum_render_seo_html($html, $metadata);
