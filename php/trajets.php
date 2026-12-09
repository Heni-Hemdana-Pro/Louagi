<?php
require_once __DIR__ . '/init.php';
session_start();
require_once 'config.php';
header('Content-Type: application/json; charset=utf-8');

$clientId = (isset($_SESSION['utilisateur']) && ($_SESSION['utilisateur']['role'] ?? 'client') === 'client')
    ? (int)$_SESSION['utilisateur']['id']
    : 0;
session_write_close();

$pdo = getDB();

$depart         = trim($_GET['depart'] ?? '');
$destination    = trim($_GET['destination'] ?? '');
$date           = trim($_GET['date'] ?? '');
$delegDepart    = trim($_GET['delegation_depart'] ?? '');
$delegDest      = trim($_GET['delegation_dest'] ?? '');

$sqlBase = "
    SELECT t.id, t.depart, t.delegation_depart, t.destination, t.delegation_dest,
           t.date_trajet, t.heure, t.prix, t.note, t.places_totales,
           COUNT(r.id) AS places_reservees,
           COALESCE(SUM(CASE WHEN r.utilisateur_id = :cid THEN 1 ELSE 0 END), 0) AS mes_reservations_count
    FROM trajets t
    LEFT JOIN reservations r ON r.trajet_id = t.id AND r.date_voyage = t.date_trajet AND r.statut = 'confirmee'
";

$where  = ["t.statut = 'actif'"];
$params = [':cid' => $clientId];

if ($depart && $destination) {
    $where[]         = 't.depart = :d';
    $where[]         = 't.destination = :dest';
    $params[':d']    = $depart;
    $params[':dest'] = $destination;

    if ($date) {
        $where[]       = 't.date_trajet = :dt';
        $params[':dt'] = $date;
    }

    if ($delegDepart !== '' && $delegDest !== '') {
        $where[]          = 'LOWER(t.delegation_depart) = LOWER(:ddep)';
        $where[]          = 'LOWER(t.delegation_dest) = LOWER(:ddest)';
        $params[':ddep']  = $delegDepart;
        $params[':ddest'] = $delegDest;
    }
}

$sql = $sqlBase . ' WHERE ' . implode(' AND ', $where) . ' GROUP BY t.id ORDER BY t.date_trajet ASC, t.heure ASC, t.id DESC';
$stmt = $pdo->prepare($sql);
$stmt->execute($params);

$trajets = $stmt->fetchAll();

foreach ($trajets as &$t) {
    $t['id']                   = (int)$t['id'];
    $t['prix']                 = (float)$t['prix'];
    $t['places_totales']       = (int)$t['places_totales'];
    $t['places_reservees']     = (int)$t['places_reservees'];
    $t['places_libres']        = max(0, $t['places_totales'] - $t['places_reservees']);
    $t['deja_reserve_client']  = ((int)$t['mes_reservations_count']) > 0;
    unset($t['mes_reservations_count']);
}

echo json_encode($trajets);
