<?php
session_start();
require_once 'config.php';
header('Content-Type: application/json');

// Honeypot anti-bot en priorité : si la checkbox cachée a été cochée, on trompe le robot direct
if (!empty($_POST['newsletter_robot'])) {
    echo json_encode(['ok'=>true, 'code'=>'LG-' . rand(1000, 9999)]);
    exit;
}

if (!isset($_SESSION['utilisateur']) || $_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['ok'=>false, 'erreur'=>'Non connecté.']); exit;
}

$user   = $_SESSION['utilisateur']; // connected
$tid    = (int)($_POST['trajetId'] ?? 0);
$date   = $_POST['date'] ?? '';
$place  = (int)($_POST['place'] ?? 0);
$dep    = htmlspecialchars(trim($_POST['depart'] ?? ''));
$dest   = htmlspecialchars(trim($_POST['destination'] ?? ''));
$heure  = $_POST['heure'] ?? '';
$prix   = (float)($_POST['prix'] ?? 0);
$mode   = in_array($_POST['modePaiement'] ?? '', ['en_ligne','station']) ? $_POST['modePaiement'] : 'en_ligne';

if (!$tid || !$date || !$place || !$dep || !$dest) {
    echo json_encode(['ok'=>false, 'erreur'=>'Données manquantes.']); exit;
}

// race condition 
$pdo   = getDB();
$pdo->beginTransaction();

$check = $pdo->prepare('SELECT id FROM reservations WHERE trajet_id=:t AND date_voyage=:d AND place=:p FOR UPDATE'); // blockage avec for update
$check->execute([':t'=>$tid, ':d'=>$date, ':p'=>$place]);
if ($check->fetch()) {
    $pdo->rollBack();
    echo json_encode(['ok'=>false, 'erreur'=>'Place déjà réservée.']); exit;
}

$code = 'LG-' . rand(1000, 9999);
$ins  = $pdo->prepare(
    'INSERT INTO reservations (utilisateur_id,trajet_id,depart,destination,date_voyage,heure,place,prix,mode_paiement,code)
     VALUES (:u,:t,:dep,:dest,:d,:h,:p,:prix,:m,:c)'
);

try {
    $ins->execute([':u'=>$user['id'],':t'=>$tid,':dep'=>$dep,':dest'=>$dest,':d'=>$date,':h'=>$heure,':p'=>$place,':prix'=>$prix,':m'=>$mode,':c'=>$code]);
    $pdo->commit();
    echo json_encode(['ok'=>true, 'code'=>$code]);
} catch (PDOException $e) {
    $pdo->rollBack();
    echo json_encode(['ok'=>false, 'erreur'=>'Place déjà réservée.']);
}
