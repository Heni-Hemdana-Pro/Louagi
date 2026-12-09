<?php
/**
 * init.php — Configuration CORS + Cookies de session cross-domain (Netlify <-> Render)
 * À inclure tout en haut des endpoints PHP AVANT session_start().
 */

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

if ($origin !== '') {
    $frontendEnv = rtrim((string)(getenv('FRONTEND_URL') ?: ''), '/');
    $estLocal    = (bool)preg_match('/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i', $origin);
    $estNetlify  = (bool)preg_match('/^https:\/\/[a-z0-9-]+\.netlify\.app$/i', $origin);
    $estFrontend = ($frontendEnv !== '' && strcasecmp($origin, $frontendEnv) === 0);

    if ($estLocal || $estNetlify || $estFrontend) {
        header("Access-Control-Allow-Origin: $origin");
        header('Access-Control-Allow-Credentials: true');
        header('Vary: Origin');
    }
}

header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Sur Render (HTTPS derrière proxy), activer SameSite=None; Secure pour que le cookie PHPSESSID passe depuis Netlify
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

if ($isHttps) {
    ini_set('session.cookie_samesite', 'None');
    ini_set('session.cookie_secure', '1');
    ini_set('session.cookie_httponly', '1');
}
