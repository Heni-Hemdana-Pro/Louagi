<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');

$cacheFile = __DIR__ . '/cache_municipalites.json';
$cacheDuration = 86400;


if (file_exists($cacheFile) && (time() - filemtime($cacheFile)) < $cacheDuration) {
    readfile($cacheFile);
    exit;
}

$url = 'https://tn-municipality-api.vercel.app/api/municipalities';
$context = stream_context_create([
    'http' => [
        'timeout' => 15,
        'header' => "Accept: application/json\r\n"
    ],
    'ssl' => [
        'verify_peer' => false,
        'verify_peer_name' => false
    ]
]);

$response = @file_get_contents($url, false, $context);

if ($response === false) {
    if (file_exists($cacheFile)) {
        readfile($cacheFile);
        exit;
    }
    http_response_code(502);
    echo json_encode(['erreur' => 'Impossible de joindre l\'API des municipalités.']);
    exit;
}

$data = json_decode($response, true);
if (!is_array($data)) {
    http_response_code(502);
    echo json_encode(['erreur' => 'Réponse API invalide.']);
    exit;
}

$gouvernorats = [];

foreach ($data as $gouv) {
    $nom = $gouv['Name'] ?? '';
    $delegations = $gouv['Delegations'] ?? [];
    $lats = [];
    $lngs = [];
    $delegsUniques = [];
    $delegsVues = [];

    foreach ($delegations as $d) {
        $lat = $d['Latitude'] ?? null;
        $lng = $d['Longitude'] ?? null;
        if ($lat && $lng) {
            $lats[] = $lat;
            $lngs[] = $lng;
        }
        $valeur = $d['Value'] ?? $d['Name'];
        if (!in_array($valeur, $delegsVues)) {
            $delegsVues[] = $valeur;
            $delegsUniques[] = [
                'nom' => $d['Name'],
                'valeur' => $valeur,
                'code_postal' => $d['PostalCode'] ?? ''
            ];
        }
    }

    $centreL = count($lats) > 0 ? array_sum($lats) / count($lats) : 0;
    $centreN = count($lngs) > 0 ? array_sum($lngs) / count($lngs) : 0;

    $gouvernorats[] = [
        'nom' => ucwords(mb_strtolower($nom)),
        'lat' => round($centreL, 6),
        'lng' => round($centreN, 6),
        'delegations' => $delegsUniques
    ];
}

$json = json_encode($gouvernorats, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

// Sauvegarder dans le cache
@file_put_contents($cacheFile, $json);

echo $json;
