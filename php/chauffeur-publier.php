<?php
require_once __DIR__ . '/init.php';
demarrerSessionSecurisee();
require_once 'config.php';
header('Content-Type: application/json; charset=utf-8');

if (!isset($_SESSION['utilisateur']) || ($_SESSION['utilisateur']['role'] ?? '') !== 'chauffeur') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'erreur' => 'Accès réservé aux chauffeurs connectés.']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'erreur' => 'Méthode non autorisée.']);
    exit;
}
verifierCsrf();

$chauffeurId     = (int)$_SESSION['utilisateur']['id'];
$depart          = htmlspecialchars(trim($_POST['depart'] ?? ''), ENT_QUOTES, 'UTF-8');
$delegationDep   = htmlspecialchars(trim($_POST['delegation_depart'] ?? ''), ENT_QUOTES, 'UTF-8');
$destination     = htmlspecialchars(trim($_POST['destination'] ?? ''), ENT_QUOTES, 'UTF-8');
$delegationDest  = htmlspecialchars(trim($_POST['delegation_dest'] ?? ''), ENT_QUOTES, 'UTF-8');
$dateTrajet      = trim($_POST['date_trajet'] ?? '');
$heure           = trim($_POST['heure'] ?? '');
$prix            = (float)($_POST['prix'] ?? 0);
$placesTotales   = (int)($_POST['places_totales'] ?? 8);
$note            = htmlspecialchars(trim($_POST['note'] ?? ''), ENT_QUOTES, 'UTF-8');

if (!$depart || !$delegationDep || !$destination || !$delegationDest || !$dateTrajet || !$heure) {
    echo json_encode(['ok' => false, 'erreur' => 'Veuillez remplir tous les champs obligatoires.']);
    exit;
}

if ($depart === $destination) {
    echo json_encode(['ok' => false, 'erreur' => 'Le gouvernorat de départ et de destination doivent être différents.']);
    exit;
}

if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTrajet)) {
    echo json_encode(['ok' => false, 'erreur' => 'Format de date invalide.']);
    exit;
}

if (!preg_match('/^\d{2}:\d{2}$/', $heure)) {
    echo json_encode(['ok' => false, 'erreur' => 'Format d\'heure invalide.']);
    exit;
}

if ($prix <= 0 || $prix > 500) {
    echo json_encode(['ok' => false, 'erreur' => 'Veuillez saisir un prix valide en DT.']);
    exit;
}

if ($placesTotales < 1 || $placesTotales > 12) {
    $placesTotales = 8;
}

try {
    $pdo = getDB();
    $stmt = $pdo->prepare(
        'INSERT INTO trajets (chauffeur_id, depart, delegation_depart, destination, delegation_dest, date_trajet, heure, prix, note, places_totales)
         VALUES (:cid, :dep, :ddep, :dest, :ddest, :dt, :h, :prix, :note, :places)
         RETURNING id'
    );
    $stmt->execute([
        ':cid'    => $chauffeurId,
        ':dep'    => $depart,
        ':ddep'   => $delegationDep,
        ':dest'   => $destination,
        ':ddest'  => $delegationDest,
        ':dt'     => $dateTrajet,
        ':h'      => $heure,
        ':prix'   => $prix,
        ':note'   => $note !== '' ? $note : null,
        ':places' => $placesTotales,
    ]);
    $newId = (int)$stmt->fetchColumn();

    echo json_encode(['ok' => true, 'id' => $newId, 'message' => 'Trajet publié en temps réel !']);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'erreur' => 'Erreur lors de la publication du trajet.']);
}
