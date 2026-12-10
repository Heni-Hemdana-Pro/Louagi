<?php
require_once __DIR__ . '/init.php';
demarrerSessionSecurisee();
require_once 'config.php';
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['ok'=>false, 'erreur'=>'Méthode non autorisée.']); exit;
}
verifierCsrf();

// Honeypot anti-bot en priorité : si la checkbox cachée a été cochée, on trompe le robot direct
if (!empty($_POST['newsletter_robot'])) {
    echo json_encode(['ok'=>true, 'code'=>'LG-' . rand(1000, 9999)]);
    exit;
}

if (!isset($_SESSION['utilisateur'])) {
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

// race condition + validation serveur du trajet publié par le chauffeur
$pdo   = getDB();
$pdo->beginTransaction();

// Vérifier que le trajet publié par le chauffeur existe bien et est actif (avec verrou)
$tStmt = $pdo->prepare('SELECT id, depart, destination, date_trajet, heure, prix, places_totales, statut FROM trajets WHERE id = :tid FOR UPDATE');
$tStmt->execute([':tid' => $tid]);
$trajetDB = $tStmt->fetch();

if (!$trajetDB || ($trajetDB['statut'] ?? 'actif') !== 'actif') {
    $pdo->rollBack();
    echo json_encode(['ok'=>false, 'erreur'=>'Ce trajet n\'est plus disponible.']); exit;
}

if ($place < 1 || $place > (int)$trajetDB['places_totales']) {
    $pdo->rollBack();
    echo json_encode(['ok'=>false, 'erreur'=>'Numéro de place invalide.']); exit;
}

// Règle anti-scam : si le client a déjà réservé sur ce trajet, la nouvelle place doit obligatoirement être payée en ligne
$userCheck = $pdo->prepare("SELECT COUNT(*) FROM reservations WHERE trajet_id = :t AND utilisateur_id = :u AND statut = 'confirmee'");
$userCheck->execute([':t' => $tid, ':u' => $user['id']]);
if ((int)$userCheck->fetchColumn() > 0 && $mode !== 'en_ligne') {
    $pdo->rollBack();
    echo json_encode([
        'ok'     => false,
        'erreur' => 'Vous avez déjà une réservation sur ce trajet. Pour éviter les abus, toute place supplémentaire doit être payée en ligne.'
    ]);
    exit;
}

$check = $pdo->prepare("SELECT id FROM reservations WHERE trajet_id=:t AND date_voyage=:d AND place=:p AND statut='confirmee' FOR UPDATE"); // blockage avec for update
$check->execute([':t'=>$tid, ':d'=>$trajetDB['date_trajet'], ':p'=>$place]);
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
    $ins->execute([
        ':u'    => $user['id'],
        ':t'    => $tid,
        ':dep'  => $trajetDB['depart'],
        ':dest' => $trajetDB['destination'],
        ':d'    => $trajetDB['date_trajet'],
        ':h'    => $trajetDB['heure'],
        ':p'    => $place,
        ':prix' => (float)$trajetDB['prix'],
        ':m'    => $mode,
        ':c'    => $code
    ]);
    $pdo->commit();
    echo json_encode(['ok'=>true, 'code'=>$code]);
} catch (PDOException $e) {
    $pdo->rollBack();
    echo json_encode(['ok'=>false, 'erreur'=>'Place déjà réservée.']);
}
