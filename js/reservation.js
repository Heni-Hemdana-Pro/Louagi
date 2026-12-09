// =========================================================================
//  reservation.js — Carte Leaflet + Trajets dynamiques & Places en temps réel
// =========================================================================

var sessionEnCours = utilisateurConnecte();
if (!sessionEnCours) {
  window.location.href = 'connexion.html';
} else if (sessionEnCours.role === 'chauffeur') {
  window.location.href = 'chauffeur.html';
}

var municipalites = [];
var gouvDepartChoisi = null;
var delegDepartChoisie = '';
var gouvDestChoisi = null;
var delegDestChoisie = '';
var dateChoisie = '';
var trajetChoisi = null;
var placeChoisie = null;
var modePaiementChoisi = 'en_ligne';

var mapDepart = null;
var mapDest = null;
var markersDepart = [];
var markersDest = [];

var trajetsTrouves = [];
var rechercheActive = null;
var modeFiltreRecherche = 'gouvernorat';
var timerTrajetsLive = null;
var timerPlacesLive = null;
var snapshotTrajets = '';
var snapshotPlaces = '';

function init() {
  document.querySelector('#btn-confirmer').addEventListener('click', confirmerReservation);

  var dateInput = document.querySelector('#date-voyage');
  if (dateInput) {
    var aujourdhui = new Date().toISOString().split('T')[0];
    dateInput.min = aujourdhui;
    dateInput.value = aujourdhui;
  }

  chargerMunicipalites();
}

function chargerMunicipalites() {
  apiFetch('municipalites.php')
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (Array.isArray(data)) {
        municipalites = data;
      }
      initialiserCartes();
    })
    .catch(function(err) {
      console.error('Erreur municipalités:', err);
      initialiserCartes();
    });
}

function initialiserCartes() {
  mapDepart = creerCarteLeaflet('map-depart');
  mapDest   = creerCarteLeaflet('map-dest');

  Object.keys(COORDS_GOUVERNORATS).forEach(function(nomVille) {
    var coords = COORDS_GOUVERNORATS[nomVille];

    // 1. Marqueur Départ
    var iconDep = L.divIcon({
      className: 'point-gouvernorat',
      html: '<div class="point-pulse"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    var markerDep = L.marker(coords, { icon: iconDep })
      .bindTooltip(nomVille, {
        permanent: false,
        direction: 'top',
        offset: [0, -10],
        className: 'gouv-label'
      })
      .addTo(mapDepart);

    markerDep._nomVille = nomVille;
    markerDep.on('click', function() {
      selectionnerDepart(nomVille, markerDep);
    });
    markersDepart.push(markerDep);

    // 2. Marqueur Destination
    var iconDst = L.divIcon({
      className: 'point-gouvernorat',
      html: '<div class="point-pulse"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    var markerDst = L.marker(coords, { icon: iconDst })
      .bindTooltip(nomVille, {
        permanent: false,
        direction: 'top',
        offset: [0, -10],
        className: 'gouv-label'
      })
      .addTo(mapDest);

    markerDst._nomVille = nomVille;
    markerDst.on('click', function() {
      selectionnerDestination(nomVille, markerDst);
    });
    markersDest.push(markerDst);
  });

  setTimeout(function() {
    mapDepart.invalidateSize();
    mapDest.invalidateSize();
  }, 350);
}

// ---- CLIC DÉPART ----
function selectionnerDepart(nomVille, marker) {
  var dataMuni = trouverDataMunicipalite(municipalites, nomVille);
  gouvDepartChoisi = { nom: nomVille, data: dataMuni };

  markersDepart.forEach(function(m) {
    if (m._icon) m._icon.classList.remove('point-gouvernorat--actif');
  });
  if (marker._icon) marker._icon.classList.add('point-gouvernorat--actif');

  mapDepart.panTo(marker.getLatLng(), { animate: true, duration: 0.5 });

  document.querySelector('#depart-placeholder').style.display = 'none';
  document.querySelector('#gouv-depart-selection').classList.add('visible');
  document.querySelector('#gouv-depart-nom-texte').textContent = nomVille;

  remplirSelectDelegations(document.querySelector('#delegation-depart'), dataMuni, nomVille);

  document.querySelector('#depart-form-fields').style.display = 'block';
  verifierBtnDestination();
}

function verifierBtnDestination() {
  var btn = document.querySelector('#btn-vers-destination');
  var dateVal = document.querySelector('#date-voyage').value;
  var delegVal = document.querySelector('#delegation-depart').value;
  btn.disabled = !(gouvDepartChoisi && dateVal && delegVal);
}

// ---- TRANSITION SLIDE DESTINATION ----
function allerVersDestination() {
  dateChoisie = document.querySelector('#date-voyage').value;
  delegDepartChoisie = document.querySelector('#delegation-depart').value;

  document.querySelector('#recap-depart-ville').textContent =
    gouvDepartChoisi.nom + ' (' + delegDepartChoisie + ')';
  document.querySelector('#recap-depart-date').textContent = dateChoisie;

  markersDest.forEach(function(m) {
    if (m._icon) {
      m._icon.classList.remove('point-gouvernorat--disabled');
      if (normaliserTexte(m._nomVille) === normaliserTexte(gouvDepartChoisi.nom)) {
        m._icon.classList.add('point-gouvernorat--disabled');
      }
    }
  });

  document.querySelector('.map-track').classList.add('map-track--step2');

  setTimeout(function() {
    mapDest.invalidateSize();
  }, 700);
}

function retourDepart() {
  arreterTempsReelTrajets();
  document.querySelector('#filtre-recherche-bar').classList.add('cache');
  document.querySelector('#liste-trajets').classList.add('cache');
  document.querySelector('.map-track').classList.remove('map-track--step2');

  markersDest.forEach(function(m) {
    if (m._icon) {
      m._icon.classList.remove('point-gouvernorat--disabled');
      m._icon.classList.remove('point-gouvernorat--actif');
    }
  });
  gouvDestChoisi = null;

  setTimeout(function() {
    mapDepart.invalidateSize();
  }, 700);
}

// ---- CLIC DESTINATION ----
function selectionnerDestination(nomVille, marker) {
  if (gouvDepartChoisi && normaliserTexte(gouvDepartChoisi.nom) === normaliserTexte(nomVille)) return;

  var dataMuni = trouverDataMunicipalite(municipalites, nomVille);
  gouvDestChoisi = { nom: nomVille, data: dataMuni };

  markersDest.forEach(function(m) {
    if (m._icon && !m._icon.classList.contains('point-gouvernorat--disabled')) {
      m._icon.classList.remove('point-gouvernorat--actif');
    }
  });
  if (marker._icon) marker._icon.classList.add('point-gouvernorat--actif');

  mapDest.panTo(marker.getLatLng(), { animate: true, duration: 0.5 });

  document.querySelector('#dest-placeholder').style.display = 'none';
  document.querySelector('#gouv-dest-selection').classList.add('visible');
  document.querySelector('#gouv-dest-nom-texte').textContent = nomVille;

  remplirSelectDelegations(document.querySelector('#delegation-dest'), dataMuni, nomVille);

  document.querySelector('#dest-form-fields').style.display = 'block';
  verifierBtnRecherche();
}

function verifierBtnRecherche() {
  var btn = document.querySelector('#btn-rechercher-trajets');
  var delegVal = document.querySelector('#delegation-dest').value;
  btn.disabled = !(gouvDestChoisi && delegVal);
}

// ---- RECHERCHE TRAJETS DYNAMIQUES + TEMPS RÉEL ----
function rechercherTrajets() {
  delegDestChoisie = document.querySelector('#delegation-dest').value;
  rechercheActive = {
    depart: gouvDepartChoisi.nom,
    destination: gouvDestChoisi.nom,
    delegDepart: delegDepartChoisie,
    delegDest: delegDestChoisie,
    date: dateChoisie
  };
  snapshotTrajets = '';

  document.querySelector('#filtre-deleg-texte').textContent = delegDepartChoisie + ' → ' + delegDestChoisie;
  document.querySelector('#filtre-recherche-bar').classList.remove('cache');
  mettreAJourBoutonsFiltre();

  var conteneur = document.querySelector('#liste-trajets');
  conteneur.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Recherche des départs en direct...</p>';
  conteneur.classList.remove('cache');

  chargerTrajetsEnDirect(true);

  arreterTempsReelTrajets();
  timerTrajetsLive = setInterval(function() {
    chargerTrajetsEnDirect(false);
  }, 2000);
}

function changerModeFiltre(mode) {
  modeFiltreRecherche = (mode === 'delegation') ? 'delegation' : 'gouvernorat';
  snapshotTrajets = '';
  mettreAJourBoutonsFiltre();
  chargerTrajetsEnDirect(true);
}

function mettreAJourBoutonsFiltre() {
  var estDeleg = (modeFiltreRecherche === 'delegation');
  var btnGouv  = document.querySelector('#btn-filtre-gouv');
  var btnDeleg = document.querySelector('#btn-filtre-deleg');
  var infoBox  = document.querySelector('#filtre-deleg-info');
  if (btnGouv) btnGouv.classList.toggle('actif', !estDeleg);
  if (btnDeleg) btnDeleg.classList.toggle('actif', estDeleg);
  if (infoBox) infoBox.classList.toggle('cache', !estDeleg);
}

function arreterTempsReelTrajets() {
  if (timerTrajetsLive) {
    clearInterval(timerTrajetsLive);
    timerTrajetsLive = null;
  }
}

function arreterTempsReelPlaces() {
  if (timerPlacesLive) {
    clearInterval(timerPlacesLive);
    timerPlacesLive = null;
  }
}

function chargerTrajetsEnDirect(forcer) {
  if (!rechercheActive) return;

  var endpoint = 'trajets.php?depart=' + encodeURIComponent(rechercheActive.depart)
               + '&destination=' + encodeURIComponent(rechercheActive.destination)
               + '&date=' + encodeURIComponent(rechercheActive.date);

  if (modeFiltreRecherche === 'delegation') {
    endpoint += '&delegation_depart=' + encodeURIComponent(rechercheActive.delegDepart)
              + '&delegation_dest=' + encodeURIComponent(rechercheActive.delegDest);
  }

  apiFetch(endpoint)
    .then(function(r) { return r.json(); })
    .then(function(resultats) {
      var snap = JSON.stringify(resultats);
      if (!forcer && snap === snapshotTrajets) return;
      snapshotTrajets = snap;
      trajetsTrouves = Array.isArray(resultats) ? resultats : [];

      if (trajetsTrouves.length === 0) {
        var conteneur = document.querySelector('#liste-trajets');
        var labelRoute = (modeFiltreRecherche === 'delegation')
          ? gouvDepartChoisi.nom + ' (' + delegDepartChoisie + ') &rarr; ' + gouvDestChoisi.nom + ' (' + delegDestChoisie + ')'
          : gouvDepartChoisi.nom + ' &rarr; ' + gouvDestChoisi.nom;
        conteneur.innerHTML =
          '<div class="map-no-result">' +
            'Aucun louage publié pour l\'itinéraire <strong>' + labelRoute + '</strong> le <strong>' + dateChoisie + '</strong>.<br>' +
            '<small style="display:block;margin-top:6px;color:#065F46;">● Écoute en temps réel active : dès qu\'un chauffeur publiera ce départ, il apparaîtra ici automatiquement.</small>' +
          '</div>';
        return;
      }
      afficherTrajets(trajetsTrouves);
    })
    .catch(function() {
      if (forcer) {
        document.querySelector('#liste-trajets').innerHTML = '<div class="alert alert--error">Erreur réseau. Vérifiez que XAMPP tourne.</div>';
      }
    });
}

function afficherTrajets(liste) {
  var conteneur = document.querySelector('#liste-trajets');
  conteneur.innerHTML = '';

  var titre = document.createElement('h3');
  titre.style.cssText = 'font-family:var(--font-title);font-size:1.15rem;color:var(--primary);margin-bottom:14px;text-align:center;';
  titre.innerHTML = liste.length + ' louage' + (liste.length > 1 ? 's' : '') + ' publié' + (liste.length > 1 ? 's' : '') + ' en direct <small style="font-weight:500;color:#15803D;">(● temps réel)</small>';
  conteneur.appendChild(titre);

  liste.forEach(function(trajet) {
    var estComplet = trajet.places_libres <= 0;
    var badgePlaces = estComplet
      ? '<span class="status-pill status-pill--danger">Complet (0/' + trajet.places_totales + ')</span>'
      : '<span class="status-pill status-pill--success">' + trajet.places_libres + ' place' + (trajet.places_libres > 1 ? 's' : '') + ' libre' + (trajet.places_libres > 1 ? 's' : '') + ' / ' + trajet.places_totales + '</span>';

    var noteHtml = trajet.note
      ? '<div class="trajet-note-client">📝 ' + trajet.note + '</div>'
      : '';

    var carte = document.createElement('div');
    carte.className = 'trajet-card';
    carte.innerHTML =
      '<div style="flex:1;">' +
        '<div class="trajet-heure">' + trajet.heure + ' <span style="font-size:0.82rem;font-weight:500;color:var(--text-muted);">(' + trajet.date_trajet + ')</span></div>' +
        '<div class="trajet-villes">' + trajet.depart + ' (' + trajet.delegation_depart + ') &rarr; ' + trajet.destination + ' (' + trajet.delegation_dest + ')</div>' +
        noteHtml +
      '</div>' +
      '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;">' +
        '<span class="trajet-prix">' + parseFloat(trajet.prix).toFixed(2) + ' DT</span>' +
        badgePlaces +
      '</div>' +
      '<button type="button" class="btn btn--primary btn--sm" style="flex-shrink:0;" ' + (estComplet ? 'disabled' : '') + ' onclick="choisirTrajet(' + trajet.id + ')">' + (estComplet ? 'Complet' : 'Choisir') + '</button>';
    conteneur.appendChild(carte);
  });
}

function choisirTrajet(id) {
  trajetChoisi = trajetsTrouves.find(function(t) { return t.id === id; });
  if (!trajetChoisi) return;

  placeChoisie = null;
  snapshotPlaces = '';
  arreterTempsReelTrajets();
  allerEtape(2);
  afficherPlaces();
}

// ---- ÉTAPE 2 : PLACES EN TEMPS RÉEL ----
function afficherPlaces() {
  chargerPlacesEnDirect(true);
  arreterTempsReelPlaces();
  timerPlacesLive = setInterval(function() {
    chargerPlacesEnDirect(false);
  }, 2000);
}

function chargerPlacesEnDirect(forcer) {
  if (!trajetChoisi) return;

  apiFetch('places-libres.php?trajetId=' + trajetChoisi.id + '&date=' + encodeURIComponent(trajetChoisi.date_trajet || dateChoisie))
    .then(function(r) { return r.json(); })
    .then(function(occupeesDB) {
      var snap = JSON.stringify(occupeesDB);
      if (!forcer && snap === snapshotPlaces) return;
      snapshotPlaces = snap;

      var conteneurAvant   = document.querySelector('#places-avant');
      var conteneurMilieu  = document.querySelector('#places-milieu');
      var conteneurArriere = document.querySelector('#places-arriere');
      conteneurAvant.innerHTML = conteneurMilieu.innerHTML = conteneurArriere.innerHTML = '';
      dessinerPlaces(occupeesDB, conteneurAvant, conteneurMilieu, conteneurArriere);
    })
    .catch(function() {
      if (forcer) {
        var conteneurAvant   = document.querySelector('#places-avant');
        var conteneurMilieu  = document.querySelector('#places-milieu');
        var conteneurArriere = document.querySelector('#places-arriere');
        conteneurAvant.innerHTML = conteneurMilieu.innerHTML = conteneurArriere.innerHTML = '';
        dessinerPlaces([], conteneurAvant, conteneurMilieu, conteneurArriere);
      }
    });
}

function dessinerPlaces(occupees, avant, milieu, arriere) {
  var totalPlaces = trajetChoisi.places_totales || 8;
  for (var n = 1; n <= totalPlaces; n++) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'siege-' + n;
    var estOccupee = occupees.indexOf(n) !== -1;
    if (estOccupee) {
      btn.className = 'siege-fauteuil siege-fauteuil--occupe';
      btn.disabled = true;
      btn.innerHTML = '<span class="fauteuil-tete"></span><span class="fauteuil-corps"><span class="fauteuil-num">' + n + '</span><span class="fauteuil-etat">Occupée</span></span><span class="fauteuil-assise"></span>';
    } else {
      var choisi = placeChoisie === n;
      btn.className = 'siege-fauteuil siege-fauteuil--libre' + (choisi ? ' siege-fauteuil--choisi' : '');
      btn.innerHTML = '<span class="fauteuil-tete"></span><span class="fauteuil-corps"><span class="fauteuil-num">' + n + '</span><span class="fauteuil-etat">' + (choisi ? 'Choisie' : 'Libre') + '</span></span><span class="fauteuil-assise"></span>';
      btn.onclick = (function(num) { return function() { choisirPlace(num); }; })(n);
    }
    if (n <= 2) avant.appendChild(btn);
    else if (n <= 5) milieu.appendChild(btn);
    else arriere.appendChild(btn);
  }
}

function choisirPlace(numero) {
  placeChoisie = numero;
  arreterTempsReelPlaces();
  allerEtape(3);
  afficherEtapePaiement();
}

function changerModePaiement(mode) {
  modePaiementChoisi = mode;
  var carteEnLigne = document.querySelector('#carte-mode-en-ligne');
  var carteStation = document.querySelector('#carte-mode-station');
  if (carteEnLigne && carteStation) {
    carteEnLigne.classList.toggle('actif', mode === 'en_ligne');
    carteStation.classList.toggle('actif', mode === 'station');
  }
}

function afficherEtapePaiement() {
  var session = utilisateurConnecte();
  document.querySelector('#paiement-recap-trajet').textContent   = trajetChoisi.depart + ' (' + trajetChoisi.delegation_depart + ') → ' + trajetChoisi.destination + ' (' + trajetChoisi.delegation_dest + ')';
  document.querySelector('#paiement-recap-date').textContent     = trajetChoisi.date_trajet || dateChoisie;
  document.querySelector('#paiement-recap-heure').textContent    = trajetChoisi.heure;
  document.querySelector('#paiement-recap-place').textContent    = 'Place n° ' + placeChoisie;
  document.querySelector('#paiement-recap-voyageur').textContent = session.nom;
  document.querySelector('#paiement-recap-prix').textContent     = parseFloat(trajetChoisi.prix).toFixed(2) + ' DT';

  // Règle anti-scam : si le client a déjà réservé sur ce trajet, forcer le paiement en ligne
  var radioStation = document.querySelector('#mode-station');
  var carteStation = document.querySelector('#carte-mode-station');
  var alerteOblig  = document.querySelector('#alerte-paiement-en-ligne-obligatoire');
  var radioEnLigne = document.querySelector('#mode-en-ligne');

  if (trajetChoisi.deja_reserve_client) {
    if (radioStation) radioStation.disabled = true;
    if (carteStation) {
      carteStation.style.opacity = '0.5';
      carteStation.style.pointerEvents = 'none';
    }
    if (radioEnLigne) radioEnLigne.checked = true;
    changerModePaiement('en_ligne');
    if (alerteOblig) alerteOblig.classList.remove('cache');
  } else {
    if (radioStation) radioStation.disabled = false;
    if (carteStation) {
      carteStation.style.opacity = '';
      carteStation.style.pointerEvents = '';
    }
    if (alerteOblig) alerteOblig.classList.add('cache');
  }
}

function confirmerReservation() {
  var checkbox = document.querySelector('#check-conditions');
  if (checkbox && !checkbox.checked) {
    alert('⚠️ Veuillez accepter les conditions pour valider.');
    checkbox.focus();
    return;
  }

  var data = new FormData();
  var botCheck = document.querySelector('#check-newsletter-robot');
  if (botCheck && botCheck.checked) {
    data.append('newsletter_robot', '1');
  }
  data.append('trajetId',     trajetChoisi.id);
  data.append('depart',       trajetChoisi.depart);
  data.append('destination',  trajetChoisi.destination);
  data.append('date',         trajetChoisi.date_trajet || dateChoisie);
  data.append('heure',        trajetChoisi.heure);
  data.append('place',        placeChoisie);
  data.append('prix',         trajetChoisi.prix);
  data.append('modePaiement', modePaiementChoisi);

  apiFetch('reserver.php', { method: 'POST', body: data })
    .then(function(r) { return r.json(); })
    .then(function(res) {
      if (!res.ok) {
        alert('Erreur : ' + (res.erreur || 'Réservation impossible.'));
        // Si la place vient d'être prise par quelqu'un d'autre en temps réel, revenir à l'étape 2
        allerEtape(2);
        afficherPlaces();
        return;
      }
      trajetChoisi.deja_reserve_client = true;
      remplirBillet(res.code);
      allerEtape(4);
    })
    .catch(function() { alert('Erreur réseau. Vérifiez que XAMPP tourne.'); });
}

function remplirBillet(code) {
  var session = utilisateurConnecte();
  document.querySelector('#billet-code').textContent    = code;
  document.querySelector('#billet-trajet').textContent  = trajetChoisi.depart + ' (' + trajetChoisi.delegation_depart + ') → ' + trajetChoisi.destination + ' (' + trajetChoisi.delegation_dest + ')';
  document.querySelector('#billet-date').textContent    = (trajetChoisi.date_trajet || dateChoisie) + ' à ' + trajetChoisi.heure;
  document.querySelector('#billet-place').textContent   = 'Place n° ' + placeChoisie;
  document.querySelector('#billet-passager').textContent = session.nom;
  document.querySelector('#billet-prix').textContent    = parseFloat(trajetChoisi.prix).toFixed(2) + ' DT';
  var badge = document.querySelector('#billet-mode-paiement');
  if (badge) {
    badge.innerHTML = modePaiementChoisi === 'en_ligne'
      ? '<span class="status-pill status-pill--success">Payé en ligne • Place 100% garantie</span>'
      : '<span class="status-pill status-pill--warning">À régler au guichet • 15-20 min avant</span>';
  }
}

function allerEtape(numero) {
  if (numero === 1) {
    arreterTempsReelPlaces();
    if (rechercheActive) {
      chargerTrajetsEnDirect(true);
      timerTrajetsLive = setInterval(function() { chargerTrajetsEnDirect(false); }, 2000);
    }
  } else if (numero !== 2) {
    arreterTempsReelPlaces();
    arreterTempsReelTrajets();
  }

  [1, 2, 3, 4].forEach(function(i) {
    var panneau = document.querySelector('#etape-' + i);
    var ind     = document.querySelector('#stepper-' + i);
    if (panneau) panneau.classList.toggle('cache', i !== numero);
    if (ind) ind.className = 'step-item' + (i === numero ? ' actif' : i < numero ? ' termine' : '');
  });
  for (var i = 1; i <= 3; i++) {
    var ligne = document.querySelector('#step-line-' + i);
    if (ligne) ligne.classList.toggle('actif', numero > i);
  }
  window.scrollTo({ top: 120, behavior: 'smooth' });
}

init();
