<?php
require_once __DIR__ . '/init.php';
session_start();
require_once 'config.php';
header('Content-Type: application/json; charset=utf-8');

if (!isset($_SESSION['utilisateur']) || ($_SESSION['utilisateur']['role'] ?? '') !== 'chauffeur') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'erreur' => 'Accès réservé aux chauffeurs connectés.']);
    exit;
}

// Libérer le verrou de session immédiatement pour ne pas bloquer le polling temps réel
$chauffeurId = (int)$_SESSION['utilisateur']['id'];
session_write_close();

try {
    $pdo = getDB();

    // Récupérer uniquement les trajets actifs publiés par ce chauffeur
    $stmt = $pdo->prepare(
        "SELECT id, depart, delegation_depart, destination, delegation_dest, date_trajet, heure, prix, note, places_totales, date_publication
         FROM trajets
         WHERE chauffeur_id = :cid AND statut = 'actif'
         ORDER BY date_trajet ASC, heure ASC, id DESC"
    );
    $stmt->execute([':cid' => $chauffeurId]);
    $trajets = $stmt->fetchAll();

    // Pour chaque trajet, récupérer uniquement les détails anonymes des réservations (AUCUN nom client)
    $stmtRes = $pdo->prepare(
        "SELECT code, place, mode_paiement, prix, TO_CHAR(date_reservation, 'DD/MM/YYYY HH24:MI') AS date_res_formatee
         FROM reservations
         WHERE trajet_id = :tid AND statut = 'confirmee'
         ORDER BY place ASC"
    );

    $maintenant = time();

    foreach ($trajets as &$t) {
        $t['id']             = (int)$t['id'];
        $t['prix']           = (float)$t['prix'];
        $t['places_totales'] = (int)$t['places_totales'];

        $stmtRes->execute([':tid' => $t['id']]);
        $reservations = $stmtRes->fetchAll();

        $sommeRes = 0.0;
        foreach ($reservations as &$r) {
            $r['place'] = (int)$r['place'];
            $r['prix']  = (float)$r['prix'];
            $sommeRes  += $r['prix'];
        }

        $departTs = strtotime($t['date_trajet'] . ' ' . $t['heure'] . ':00');
        $diffHeures = $departTs ? (($departTs - $maintenant) / 3600) : 0;

        $t['reservations']          = $reservations;
        $t['places_reservees']      = count($reservations);
        $t['places_libres']         = max(0, $t['places_totales'] - count($reservations));
        $t['peut_supprimer']        = ($diffHeures >= 12);
        $t['heures_restantes']      = round($diffHeures, 1);
        $t['remboursement_estime']  = round($sommeRes * 0.30, 2);
    }

    echo json_encode([
        'ok'      => true,
        'trajets' => $trajets
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'erreur' => 'Erreur lors du chargement du dashboard.']);
}
