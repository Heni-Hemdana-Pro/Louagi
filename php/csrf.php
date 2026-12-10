<?php
require_once __DIR__ . '/init.php';
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['ok' => true, 'csrf_token' => getCsrfToken()]);
