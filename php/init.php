<?php
/**
 * init.php — Configuration CORS stricte + Sessions + Protection CSRF
 * À inclure tout en haut des endpoints PHP AVANT toute sortie ou session_start().
 */

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

if ($origin !== '') {
    $frontendUrl = rtrim((string)(getenv('FRONTEND_URL') ?: 'https://louagi.netlify.app'), '/');
    $estRender   = (getenv('RENDER') !== false);
    $originHost  = strtolower((string)(parse_url($origin, PHP_URL_HOST) ?? ''));
    $serverHost  = strtolower((string)preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));

    $estMemeOrigine = ($originHost !== '' && $serverHost !== '' && $originHost === $serverHost);
    $estLocal       = !$estRender && (bool)preg_match('/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i', $origin);
    $estLouagiNet   = (bool)preg_match('/^https:\/\/(louagi|[a-z0-9-]+--louagi)\.netlify\.app$/i', $origin);
    $estFrontend    = ($estLouagiNet || strcasecmp($origin, $frontendUrl) === 0);

    if ($estMemeOrigine || $estFrontend || $estLocal) {
        header("Access-Control-Allow-Origin: $origin");
        header('Access-Control-Allow-Credentials: true');
        header('Vary: Origin');
    } elseif (($_SERVER['REQUEST_METHOD'] ?? '') !== 'OPTIONS') {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'erreur' => 'Origine non autorisée (CORS).']);
        exit;
    }
}

header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');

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

function demarrerSessionSecurisee(): void {
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
}

function getCsrfToken(): string {
    demarrerSessionSecurisee();
    return $_SESSION['csrf_token'];
}

function verifierCsrf(): void {
    demarrerSessionSecurisee();
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    $clientToken  = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['csrf_token'] ?? '');
    if ($sessionToken === '' || !is_string($clientToken) || !hash_equals($sessionToken, $clientToken)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'erreur' => 'Jeton CSRF invalide ou manquant.']);
        exit;
    }
}
