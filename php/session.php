<?php
require_once __DIR__ . '/init.php';
demarrerSessionSecurisee();
header('Content-Type: application/json');
echo json_encode($_SESSION['utilisateur'] ?? null);
