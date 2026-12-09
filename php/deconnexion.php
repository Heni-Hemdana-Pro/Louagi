<?php
require_once __DIR__ . '/init.php';
session_start();
session_destroy();
header('Content-Type: application/json');
echo json_encode(['ok'=>true]);