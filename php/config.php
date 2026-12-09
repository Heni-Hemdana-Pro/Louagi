<?php

date_default_timezone_set('Africa/Tunis');

/**
 * Charge les variables d'environnement depuis .env.local ou .env (sans dépendance externe).
 */
function loadEnvFiles(): void {
    $root = dirname(__DIR__);
    foreach ([$root . '/.env.local', $root . '/.env'] as $envFile) {
        if (!is_file($envFile) || !is_readable($envFile)) {
            continue;
        }
        $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || $trimmed[0] === '#') {
                continue;
            }
            $pos = strpos($trimmed, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $pos));
            $val = trim(substr($trimmed, $pos + 1));
            if (strlen($val) >= 2 && (($val[0] === '"' && $val[strlen($val) - 1] === '"') || ($val[0] === "'" && $val[strlen($val) - 1] === "'"))) {
                $val = substr($val, 1, -1);
            }
            if ($key !== '' && getenv($key) === false) {
                putenv("$key=$val");
                $_ENV[$key] = $val;
            }
        }
    }
}

loadEnvFiles();

define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
define('DB_PORT', getenv('DB_PORT') ?: '5432');
define('DB_NAME', getenv('DB_NAME') ?: 'louagi_db');
define('DB_USER', getenv('DB_USER') ?: 'postgres');
define('DB_PASS', getenv('DB_PASS') ?: 'heni2kkk3');

function getDB(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $databaseUrl = trim((string)(getenv('DATABASE_URL') ?: ($_ENV['DATABASE_URL'] ?? $_SERVER['DATABASE_URL'] ?? '')));
        // Nettoyer si copié par erreur avec "psql '...'" ou des guillemets
        if (stripos($databaseUrl, 'psql ') === 0) {
            $databaseUrl = trim(substr($databaseUrl, 5));
        }
        $databaseUrl = trim($databaseUrl, " \t\n\r\0\x0B'\"");

        $pdoOptions = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ];

        if ($databaseUrl !== '') {
            $parts   = parse_url($databaseUrl);
            $host    = $parts['host'] ?? DB_HOST;
            $port    = (string)($parts['port'] ?? '5432');
            $db      = ltrim($parts['path'] ?? '', '/');
            $user    = rawurldecode($parts['user'] ?? '');
            $pass    = rawurldecode($parts['pass'] ?? '');
            $sslmode = 'require';
            $dsn     = "pgsql:host=$host;port=$port;dbname=$db;sslmode=$sslmode";

            try {
                // Connexion standard avec SNI (Render / Linux moderne)
                $pdo = new PDO($dsn, $user, $pass, $pdoOptions);
            } catch (PDOException $e) {
                // Repli pour ancienne libpq sans SNI (ex: XAMPP Windows)
                if (strpos($host, '.neon.tech') !== false && stripos($e->getMessage(), 'Endpoint ID is not specified') !== false) {
                    $firstLabel = explode('.', $host)[0] ?? '';
                    $endpointId = preg_replace('/-pooler$/', '', $firstLabel);
                    try {
                        $pdo = new PDO($dsn . ";options='endpoint=$endpointId'", $user, $pass, $pdoOptions);
                        return $pdo;
                    } catch (PDOException $e2) {
                        $e = $e2;
                    }
                }
                error_log('Louagi DB error: ' . $e->getMessage());
                http_response_code(500);
                echo json_encode(['ok' => false, 'erreur' => 'Connexion BDD échouée.']);
                exit;
            }
        } else {
            $user = DB_USER;
            $pass = DB_PASS;
            $ssl  = (DB_HOST !== 'localhost' && DB_HOST !== '127.0.0.1') ? ';sslmode=require' : '';
            $dsn  = 'pgsql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . $ssl;

            try {
                $pdo = new PDO($dsn, $user, $pass, $pdoOptions);
            } catch (PDOException $e) {
                error_log('Louagi DB error: ' . $e->getMessage());
                http_response_code(500);
                echo json_encode(['ok' => false, 'erreur' => 'Connexion BDD échouée.']);
                exit;
            }
        }
    }
    return $pdo;
}
