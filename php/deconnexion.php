<?php
require_once __DIR__ . '/init.php';
demarrerSessionSecurisee();
header('Content-Type: application/json');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false]);
    exit;
}
verifierCsrf();
session_destroy();
echo json_encode(['ok' => true]);
