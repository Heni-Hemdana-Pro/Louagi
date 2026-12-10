<?php
require_once __DIR__ . '/init.php';
demarrerSessionSecurisee();
require_once 'config.php';
header('Content-Type: application/json; charset=utf-8');

if (!isset($_SESSION['utilisateur']) || ($_SESSION['utilisateur']['role'] ?? '') !== 'chauffeur' || $_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'erreur' => 'Action non autorisée.']);
    exit;
}
verifierCsrf();

$chauffeurId = (int)$_SESSION['utilisateur']['id'];
$trajetId    = (int)($_POST['trajetId'] ?? 0);

if (!$trajetId) {
    echo json_encode(['ok' => false, 'erreur' => 'Trajet invalide.']);
    exit;
}

try {
    $pdo = getDB();
    $pdo->beginTransaction();

    // Vérifier que le trajet appartient au chauffeur et est actif
    $stmt = $pdo->prepare("SELECT id, date_trajet, heure, statut FROM trajets WHERE id = :id AND chauffeur_id = :cid FOR UPDATE");
    $stmt->execute([':id' => $trajetId, ':cid' => $chauffeurId]);
    $trajet = $stmt->fetch();

    if (!$trajet || $trajet['statut'] !== 'actif') {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'erreur' => 'Trajet introuvable ou déjà supprimé.']);
        exit;
    }

    // Règle des 12h : suppression autorisée uniquement >= 12h avant le départ
    $departTs   = strtotime($trajet['date_trajet'] . ' ' . $trajet['heure'] . ':00');
    $diffHeures = ($departTs - time()) / 3600;

    if ($diffHeures < 12) {
        $pdo->rollBack();
        $resteTxt = $diffHeures > 0 ? round($diffHeures, 1) . 'h' : 'départ déjà passé';
        echo json_encode([
            'ok'     => false,
            'erreur' => "Suppression impossible à moins de 12 heures du départ ($resteTxt)."
        ]);
        exit;
    }

    // Vérifier les réservations confirmées sur ce trajet
    $resStmt = $pdo->prepare("SELECT id, prix FROM reservations WHERE trajet_id = :tid AND statut = 'confirmee' FOR UPDATE");
    $resStmt->execute([':tid' => $trajetId]);
    $reservations = $resStmt->fetchAll();

    $nbClients          = count($reservations);
    $remboursementTotal = 0.0;

    if ($nbClients === 0) {
        // Aucune réservation : suppression définitive du trajet
        $del = $pdo->prepare('DELETE FROM trajets WHERE id = :id AND chauffeur_id = :cid');
        $del->execute([':id' => $trajetId, ':cid' => $chauffeurId]);
        $pdo->commit();

        echo json_encode([
            'ok'                  => true,
            'nb_clients'          => 0,
            'remboursement_total' => 0,
            'message'             => 'Trajet supprimé avec succès.'
        ]);
        exit;
    }

    // Rembourser 30% du montant à chaque client réservé et archiver le trajet comme annulé
    $updRes = $pdo->prepare("UPDATE reservations SET statut = 'annulee_chauffeur', remboursement = :remb WHERE id = :rid");
    foreach ($reservations as $r) {
        $rembClient = round((float)$r['prix'] * 0.30, 2);
        $remboursementTotal += $rembClient;
        $updRes->execute([':remb' => $rembClient, ':rid' => $r['id']]);
    }

    $updTrajet = $pdo->prepare("UPDATE trajets SET statut = 'annule' WHERE id = :id AND chauffeur_id = :cid");
    $updTrajet->execute([':id' => $trajetId, ':cid' => $chauffeurId]);

    $pdo->commit();

    echo json_encode([
        'ok'                  => true,
        'nb_clients'          => $nbClients,
        'remboursement_total' => round($remboursementTotal, 2),
        'message'             => 'Trajet supprimé. Remboursement de 30% (' . number_format($remboursementTotal, 2) . ' DT) appliqué pour ' . $nbClients . ' client(s).'
    ]);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode(['ok' => false, 'erreur' => 'Impossible de supprimer ce trajet.']);
}
