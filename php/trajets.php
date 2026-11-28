<?php
require_once 'config.php';
header('Content-Type: application/json');

$pdo = getDB();

$depart      = $_GET['depart'] ?? '';
$destination = $_GET['destination'] ?? '';

if ($depart && $destination) {
    $stmt = $pdo->prepare('SELECT id, depart, destination, heure, prix, places_totales FROM trajets WHERE depart = :d AND destination = :dest ORDER BY heure');
    $stmt->execute([':d' => $depart, ':dest' => $destination]);
} else { // utilisable pour admin peut etre
    $stmt = $pdo->query('SELECT id, depart, destination, heure, prix, places_totales FROM trajets ORDER BY depart, destination, heure');
}

$trajets = $stmt->fetchAll();

// conversion numerique 
foreach ($trajets as &$t) {
    $t['id']              = (int)$t['id'];
    $t['prix']            = (float)$t['prix'];
    $t['places_totales']  = (int)$t['places_totales'];
}

echo json_encode($trajets);