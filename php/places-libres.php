<?php
require_once __DIR__ . '/init.php';
require_once 'config.php';
header('Content-Type: application/json');
$tid  = (int)($_GET['trajetId'] ?? 0); // id trajectoire
$date = $_GET['date'] ?? '';
$pdo  = getDB();
$stmt = $pdo->prepare("SELECT place FROM reservations WHERE trajet_id=:t AND date_voyage=:d AND statut='confirmee'");
$stmt->execute([':t'=>$tid, ':d'=>$date]);
echo json_encode(array_map('intval', array_column($stmt->fetchAll(), 'place'))); // pour retourner en js ex: [2,4]