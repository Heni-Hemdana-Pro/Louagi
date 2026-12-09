<?php
require_once __DIR__ . '/init.php';
session_start();
require_once 'config.php';
header('Content-Type: application/json; charset=utf-8');

if (!isset($_SESSION['utilisateur'])) {
    echo json_encode([]);
    exit;
}

$uid = (int)$_SESSION['utilisateur']['id'];
session_write_close();

$pdo  = getDB();
$stmt = $pdo->prepare(
    'SELECT r.*, t.delegation_depart, t.delegation_dest, t.note
     FROM reservations r
     LEFT JOIN trajets t ON t.id = r.trajet_id
     WHERE r.utilisateur_id = :u
     ORDER BY r.date_reservation DESC'
);
$stmt->execute([':u' => $uid]);
echo json_encode($stmt->fetchAll());
