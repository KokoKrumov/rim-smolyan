<?php
// Serves the React shell with the HTTP status and <head> metadata of the requested URL.
// seo.json is written by the Vite build from src/utilities/seoPages.json.

$seo = json_decode(file_get_contents(__DIR__ . '/seo.json'), true);

function seo_text($html)
{
    $text = html_entity_decode(strip_tags((string) $html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    return trim((string) preg_replace('/\s+/u', ' ', $text));
}

// Returns the post, null when WordPress has no such post, or false when WordPress cannot answer.
function seo_find_post($apiUrl, $slug)
{
    $request = curl_init($apiUrl . '/posts?' . http_build_query([
        'slug' => $slug,
        // WordPress returns no _embedded data unless _links is also listed in _fields.
        '_fields' => 'slug,title,excerpt,content,_links,_embedded',
        '_embed' => 'wp:featuredmedia,wp:term',
    ]));
    curl_setopt_array($request, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 5,
    ]);
    $body = curl_exec($request);
    $status = curl_getinfo($request, CURLINFO_RESPONSE_CODE);
    $posts = $status === 200 ? json_decode($body, true) : null;
    if (!is_array($posts)) {
        error_log('WordPress post lookup failed: ' . (curl_error($request) ?: 'HTTP ' . $status));
        return false;
    }
    return $posts[0] ?? null;
}

$path = rawurldecode(explode('?', $_SERVER['REQUEST_URI'] ?? '/', 2)[0]);
$path = rtrim($path, '/') ?: '/';

$status = 404;
$meta = $seo['notFound'];
$canonical = $path;
$query = '';
$type = 'website';
$image = $seo['siteUrl'] . '/images/share-image.jpg';

$pagePath = isset($seo['pages'][$path]) ? $path : null;
foreach ($seo['aliases'] as $alias) {
    if ($pagePath === null && preg_match('#' . $alias['pattern'] . '#u', $path)) {
        $pagePath = $alias['page'];
        $canonical = $alias['canonical'] ?? $path;
    }
}
$isArticle = preg_match('#^/(?:news-and-events|news|events|exhibitions)/([^/]+)$#u', $path, $article);
$isCollectionItem = preg_match('#^/(main-collections|virtual-collections)/detail/([^/]+)/([^/]+)$#u', $path, $item);

if ($pagePath !== null) {
    $status = 200;
    $meta = $seo['pages'][$pagePath];
    $page = $_GET['page'] ?? '';
    if (in_array($pagePath, $seo['paginated'], true) && is_string($page) && preg_match('/^\d+$/', $page) && (int) $page > 1) {
        $query = '?page=' . (int) $page;
    }
} elseif ($isArticle || $isCollectionItem) {
    $requestedSlug = $isArticle ? $article[1] : $item[3];
    $post = seo_find_post($seo['apiUrl'], $requestedSlug);
    if ($post === false) {
        $status = 503;
        $meta = $seo['pages']['/'];
    } elseif ($post !== null) {
        $status = 200;
        $type = 'article';

        $title = seo_text($post['title']['rendered'] ?? '');
        $description = seo_text($post['excerpt']['rendered'] ?? '')
            ?: seo_text($post['content']['rendered'] ?? '')
            ?: $title;
        if (preg_match('/^(.{157}).{4}/us', $description, $match)) {
            $description = rtrim($match[1]) . '...';
        }
        $meta = [
            'title' => $title === '' ? $seo['siteName'] : $title . ' | ' . $seo['siteName'],
            'description' => $description,
        ];

        // Same rule as articleCanonicalPath() in src/utilities/seo.js and scripts/generate-sitemap.js.
        $slug = rawurldecode($post['slug'] ?? $requestedSlug);
        $terms = array_column(array_merge([], ...array_values($post['_embedded']['wp:term'] ?? [])), 'slug');
        if ($isCollectionItem) {
            $canonical = '/' . $item[1] . '/detail/' . $item[2] . '/' . $slug;
        } elseif (array_intersect(['exhibitions', 'temporary-exhibitions'], $terms)) {
            $canonical = '/exhibitions/' . $slug;
        } else {
            $canonical = '/news-and-events/' . $slug;
        }

        $media = $post['_embedded']['wp:featuredmedia'][0]['source_url'] ?? '';
        if (is_string($media) && strpos($media, 'https://') === 0) {
            // Upload names are often Cyrillic; encode them as the React app does.
            $image = preg_replace_callback('/[^\x21-\x7e]+/', function ($match) {
                return rawurlencode($match[0]);
            }, $media);
        }
    }
}

http_response_code($status);
header("Content-Security-Policy: frame-ancestors 'self'");
header("Strict-Transport-Security: max-age=63072000; includeSubdomains; preload");
header("X-Frame-Options: SAMEORIGIN");
header("X-XSS-Protection: 1; mode=block");
header("X-Content-Type-Options: nosniff");
header("Referrer-Policy: strict-origin-when-cross-origin");
if ($status === 503) {
    header('Cache-Control: no-store');
    header('Retry-After: 60');
} else {
    header('Cache-Control: must-revalidate, proxy-revalidate');
}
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
    '__SEO_TYPE__' => $escape($type),
]);
