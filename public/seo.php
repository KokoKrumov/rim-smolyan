<?php

function museum_site_url() {
    $host = strtolower((string) parse_url('https://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
    $allowedHosts = ['museumsmolyan.eu', 'staging.museumsmolyan.eu'];
    return 'https://' . (in_array($host, $allowedHosts, true) ? $host : 'museumsmolyan.eu');
}

function museum_wordpress_api_url() {
    $host = strtolower((string) parse_url('https://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
    return $host === 'staging.museumsmolyan.eu'
        ? 'https://api-staging.museumsmolyan.eu/wp-json/wp/v2'
        : 'https://api.museumsmolyan.eu/wp-json/wp/v2';
}

function museum_escape_html($value) {
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function museum_fetch_wordpress_post($slug) {
    if (!function_exists('curl_init')) {
        throw new RuntimeException('The PHP cURL extension is required to resolve article routes.');
    }

    $url = museum_wordpress_api_url() . '/posts?' . http_build_query(
        [
            'slug' => $slug,
            '_fields' => 'slug,title,excerpt,content,categories,_embedded',
            '_embed' => 'true',
        ],
        '',
        '&',
        PHP_QUERY_RFC3986
    );
    $request = curl_init($url);
    curl_setopt_array($request, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_USERAGENT => 'RIM-Smolyan-SEO/1.0',
    ]);

    $body = curl_exec($request);
    $status = curl_getinfo($request, CURLINFO_RESPONSE_CODE);
    $error = curl_error($request);
    curl_close($request);

    if ($body === false || $status < 200 || $status >= 300) {
        throw new RuntimeException(
            'WordPress article lookup failed' . ($error ? ': ' . $error : ' (HTTP ' . $status . ').')
        );
    }

    $posts = json_decode($body, true);
    if (!is_array($posts)) {
        throw new RuntimeException('WordPress returned an invalid article response.');
    }

    return $posts[0] ?? null;
}

function museum_html_text($html) {
    $text = html_entity_decode(strip_tags((string) $html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = preg_replace('/\s+/u', ' ', $text);
    return trim($text);
}

function museum_truncate_description($text) {
    if (function_exists('mb_strlen') && function_exists('mb_substr')) {
        return mb_strlen($text, 'UTF-8') > 160
            ? rtrim(mb_substr($text, 0, 157, 'UTF-8')) . '...'
            : $text;
    }

    preg_match_all('/./us', $text, $characters);
    return count($characters[0]) > 160
        ? rtrim(implode('', array_slice($characters[0], 0, 157))) . '...'
        : $text;
}

function museum_article_is_exhibition($article) {
    $terms = $article['_embedded']['wp:term'] ?? [];
    foreach ($terms as $taxonomyTerms) {
        foreach ($taxonomyTerms as $term) {
            if (in_array($term['slug'] ?? '', ['exhibitions', 'temporary-exhibitions'], true)) {
                return true;
            }
        }
    }
    return false;
}

function museum_canonical_path($path, $query, $article = null) {
    $segments = array_values(array_filter(explode('/', trim($path, '/')), 'strlen'));

    if (count($segments) === 2 && in_array($segments[0], ['news', 'events', 'news-and-events'], true)) {
        $prefix = museum_article_is_exhibition($article ?? [])
            ? '/exhibitions/'
            : '/news-and-events/';
        return $prefix . rawurlencode(rawurldecode($segments[1]));
    }

    if (count($segments) === 2 && $segments[0] === 'about-us') {
        return '/about-us';
    }

    $page = $query['page'] ?? null;
    if (
        is_string($page) &&
        preg_match('/^[2-9][0-9]*$/', $page) &&
        in_array($path, ['/news-and-events', '/news', '/events'], true)
    ) {
        return $path . '?page=' . $page;
    }

    return $path;
}

function museum_static_metadata($path) {
    $siteName = 'Регионален исторически музей „Стою Шишков“ – Смолян';
    $defaultDescription =
        'Регионален исторически музей „Стою Шишков“ – Смолян съхранява и представя историята и културното наследство на Средните Родопи.';
    $pages = [
        '/' => [
            $siteName,
            'Най-големият музей, съхраняващ знаците на паметта на населението, обитавало централната част на Родопската област през различните исторически епохи.',
        ],
        '/collections' => [
            'Фондове | РИМ – Смолян',
            'Разгледайте основните и виртуалните колекции на Регионалния исторически музей – Смолян.',
        ],
        '/main-collections' => [
            'Основни фондове | РИМ – Смолян',
            'Основните музейни фондове на Регионалния исторически музей – Смолян.',
        ],
        '/virtual-collections' => [
            'Виртуални колекции | РИМ – Смолян',
            'Разгледайте музейни предмети от виртуалните колекции на музея.',
        ],
        '/exhibitions' => [
            'Експозиции | РИМ – Смолян',
            'Постоянни и временни експозиции в Регионалния исторически музей – Смолян.',
        ],
        '/news-and-events' => [
            'Новини и събития | РИМ – Смолян',
            'Последните новини и събития на Регионалния исторически музей – Смолян.',
        ],
        '/news' => [
            'Новини | РИМ – Смолян',
            'Новини от Регионалния исторически музей – Смолян.',
        ],
        '/events' => [
            'Събития | РИМ – Смолян',
            'Събития на Регионалния исторически музей – Смолян.',
        ],
        '/about-us' => [
            'За музея | РИМ – Смолян',
            'Научете повече за историята, сградата и дейността на Регионалния исторически музей „Стою Шишков“ – Смолян.',
        ],
        '/contact-us' => [
            'Контакти | РИМ – Смолян',
            'Адрес и информация за връзка с Регионалния исторически музей – Смолян.',
        ],
        '/house-museum-laszlo-nagy' => [
            'Къща музей „Ласло Наги“ | РИМ – Смолян',
            'Информация за къща музей „Ласло Наги“ в Смолян.',
        ],
        '/services' => [
            'Услуги | РИМ – Смолян',
            'Образователни програми, беседи и услуги на музея в Смолян.',
        ],
        '/prices' => [
            'Цени | РИМ – Смолян',
            'Цени на входните билети, беседите и услугите на музея.',
        ],
        '/support-us' => [
            'Подкрепете музея | РИМ – Смолян',
            'Научете как можете да подкрепите дейността на музея в Смолян.',
        ],
        '/administrative' => [
            'Административна информация | РИМ – Смолян',
            'Административна информация и документи на Регионалния исторически музей – Смолян.',
        ],
        '/privacy-policy' => [
            'Политика за поверителност | РИМ – Смолян',
            'Политика за поверителност на уебсайта на Регионалния исторически музей – Смолян.',
        ],
        '/terms' => [
            'Условия за ползване | РИМ – Смолян',
            'Условия за ползване на уебсайта на Регионалния исторически музей – Смолян.',
        ],
        '/museum-games' => [
            'Музейни игри | РИМ – Смолян',
            'Образователни игри за историята и колекциите на музея.',
        ],
        '/museum-games/regulation' => [
            'Правила на музейните игри | РИМ – Смолян',
            'Правила за участие в образователните игри на музея.',
        ],
        '/funds' => [
            'Фондове | РИМ – Смолян',
            'Информация за фондовете на Регионалния исторически музей – Смолян.',
        ],
    ];

    if (isset($pages[$path])) {
        return ['title' => $pages[$path][0], 'description' => $pages[$path][1]];
    }
    if (preg_match('#^/administrative/[^/]+/[^/]+$#', $path)) {
        return ['title' => 'Административна информация | РИМ – Смолян', 'description' => $defaultDescription];
    }
    if (preg_match('#^/(main-collections|virtual-collections)/(intro|detail)/#', $path)) {
        return ['title' => 'Музейни колекции | РИМ – Смолян', 'description' => $defaultDescription];
    }

    return ['title' => $siteName, 'description' => $defaultDescription];
}

function museum_render_seo_html($html, $metadata) {
    $title = museum_escape_html($metadata['title']);
    $description = museum_escape_html($metadata['description']);
    $canonical = museum_escape_html(museum_site_url() . $metadata['canonical']);
    $image = museum_escape_html($metadata['image'] ?? museum_site_url() . '/images/share-image.jpg');
    $type = museum_escape_html($metadata['type'] ?? 'website');

    return str_replace(
        ['__SEO_TITLE__', '__SEO_DESCRIPTION__', '__SEO_CANONICAL__', '__SEO_IMAGE__', '__SEO_TYPE__'],
        [$title, $description, $canonical, $image, $type],
        $html
    );
}
