// =========================================================================
//  reservation.js — Carte Leaflet avec points stables, fluides et sans tremblement
// =========================================================================

var sessionEnCours = utilisateurConnecte();
if (!sessionEnCours) { window.location.href = 'connexion.html'; }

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

// Coordonnées de centrage ajustées pour les gouvernorats (Grand Tunis aéré pour éviter l'encombrement)
var coordsGouvernorats = {
  'Tunis': [36.8065, 10.1815],
  'Ariana': [36.9450, 10.1200],      // Déplacé plus au nord-ouest
  'Ben Arous': [36.6800, 10.2800],    // Déplacé plus au sud/sud-est
  'Manouba': [36.8200, 9.9400],       // Déplacé plus à l'ouest
  'Nabeul': [36.4513, 10.7357],
  'Zaghouan': [36.4029, 10.1429],
  'Bizerte': [37.2746, 9.8739],
  'Béja': [36.7256, 9.1817],
  'Jendouba': [36.5011, 8.7802],
  'Le Kef': [36.1680, 8.7096],
  'Siliana': [36.0849, 9.3708],
  'Sousse': [35.8256, 10.6369],
  'Monastir': [35.7780, 10.8262],
  'Mahdia': [35.5047, 11.0622],
  'Sfax': [34.7406, 10.7603],
  'Kairouan': [35.6781, 10.0963],
  'Kasserine': [35.1676, 8.8365],
  'Sidi Bouzid': [35.0382, 9.4849],
  'Gabès': [33.8815, 10.0982],
  'Médenine': [33.3549, 10.5055],
  'Tataouine': [32.9297, 10.4518],
  'Gafsa': [34.4250, 8.7842],
  'Tozeur': [33.9197, 8.1335],
  'Kébili': [33.7050, 8.9650]
};

function normaliser(str) {
  if (!str) return '';
  return str.toString()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

function init() {
  document.querySelector('#btn-confirmer').addEventListener('click', confirmerReservation);
  chargerMunicipalites();
}

function chargerMunicipalites() {
  fetch('../php/municipalites.php')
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

function trouverDataMuni(nomGouv) {
  var n = normaliser(nomGouv);
  for (var i = 0; i < municipalites.length; i++) {
    if (normaliser(municipalites[i].nom) === n) return municipalites[i];
  }
  return { nom: nomGouv, delegations: [] };
}

function creerMap(conteneurId) {
  var map = L.map(conteneurId, {
    center: [34.5, 9.7],
    zoom: 7,
    minZoom: 6,
    maxZoom: 10,
    zoomControl: false,
    attributionControl: false,
    zoomAnimation: true,
    fadeAnimation: true,
    markerZoomAnimation: true
  });

  // Tuiles 100% gratuites sans clé API (OpenStreetMap standard)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  return map;
}

function initialiserCartes() {
  mapDepart = creerMap('map-depart');
  mapDest   = creerMap('map-dest');

  var listeVilles = Object.keys(coordsGouvernorats);

  listeVilles.forEach(function(nomVille) {
    var coords = coordsGouvernorats[nomVille];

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

// ---- CLIC DÉPART (sans secousse ni zoom violent) ----
function selectionnerDepart(nomVille, marker) {
  var dataMuni = trouverDataMuni(nomVille);
  gouvDepartChoisi = { nom: nomVille, data: dataMuni };

  markersDepart.forEach(function(m) {
    if (m._icon) m._icon.classList.remove('point-gouvernorat--actif');
  });
  if (marker._icon) marker._icon.classList.add('point-gouvernorat--actif');

  // Déplacement souple et centré sans changement de zoom brutal
  mapDepart.panTo(marker.getLatLng(), { animate: true, duration: 0.5 });

  document.querySelector('#depart-placeholder').style.display = 'none';
  document.querySelector('#gouv-depart-selection').classList.add('visible');
  document.querySelector('#gouv-depart-nom-texte').textContent = nomVille;

  var selectDeleg = document.querySelector('#delegation-depart');
  selectDeleg.innerHTML = '<option value="" disabled selected>Choisir une délégation</option>';
  if (dataMuni.delegations && dataMuni.delegations.length > 0) {
    dataMuni.delegations.forEach(function(d) {
      var opt = document.createElement('option');
      opt.value = d.valeur || d.nom;
      opt.textContent = d.nom;
      selectDeleg.appendChild(opt);
    });
  } else {
    var opt = document.createElement('option');
    opt.value = nomVille;
    opt.textContent = nomVille + ' Centre';
    selectDeleg.appendChild(opt);
  }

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

  // Griser la ville de départ sur la carte destination
  markersDest.forEach(function(m) {
    if (normaliser(m._nomVille) === normaliser(gouvDepartChoisi.nom)) {
      if (m._icon) m._icon.classList.add('point-gouvernorat--disabled');
    }
  });

  var track = document.querySelector('.map-track');
  track.classList.add('map-track--step2');

  setTimeout(function() {
    mapDest.invalidateSize();
  }, 700);
}

function retourDepart() {
  var track = document.querySelector('.map-track');
  track.classList.remove('map-track--step2');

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
  if (gouvDepartChoisi && normaliser(gouvDepartChoisi.nom) === normaliser(nomVille)) return;

  var dataMuni = trouverDataMuni(nomVille);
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

  var selectDeleg = document.querySelector('#delegation-dest');
  selectDeleg.innerHTML = '<option value="" disabled selected>Choisir une délégation</option>';
  if (dataMuni.delegations && dataMuni.delegations.length > 0) {
    dataMuni.delegations.forEach(function(d) {
      var opt = document.createElement('option');
      opt.value = d.valeur || d.nom;
      opt.textContent = d.nom;
      selectDeleg.appendChild(opt);
    });
  } else {
    var opt = document.createElement('option');
    opt.value = nomVille;
    opt.textContent = nomVille + ' Centre';
    selectDeleg.appendChild(opt);
  }

  document.querySelector('#dest-form-fields').style.display = 'block';
  verifierBtnRecherche();
}

function verifierBtnRecherche() {
  var btn = document.querySelector('#btn-rechercher-trajets');
  var delegVal = document.querySelector('#delegation-dest').value;
  btn.disabled = !(gouvDestChoisi && delegVal);
}

function mapperGouvernorat(nomGouv) {
  var n = normaliser(nomGouv);
  if (n === 'sousse') return 'Sousse';
  if (n === 'tunis') return 'Tunis';
  if (n === 'sfax') return 'Sfax';
  if (n === 'monastir') return 'Monastir';
  return nomGouv;
}

// ---- RECHERCHE TRAJETS ----
function rechercherTrajets() {
  delegDestChoisie = document.querySelector('#delegation-dest').value;

  var villeDepart = mapperGouvernorat(gouvDepartChoisi.nom);
  var villeDest = mapperGouvernorat(gouvDestChoisi.nom);

  var conteneur = document.querySelector('#liste-trajets');
  conteneur.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Recherche en cours...</p>';
  conteneur.classList.remove('cache');

  fetch('../php/trajets.php?depart=' + encodeURIComponent(villeDepart) + '&destination=' + encodeURIComponent(villeDest))
    .then(function(r) { return r.json(); })
    .then(function(resultats) {
      if (!resultats || resultats.length === 0) {
        conteneur.innerHTML =
          '<div class="map-no-result">' +
            '<span class="map-no-result-icon">🔍</span>' +
            'Aucune réservation disponible pour l\'itinéraire <strong>' +
            gouvDepartChoisi.nom + ' (' + delegDepartChoisie + ') → ' +
            gouvDestChoisi.nom + ' (' + delegDestChoisie + ')</strong>.<br>' +
            '<small style="display:block;margin-top:6px;color:#78350F;">Les réservations régulières sont actuellement ouvertes entre Sousse, Tunis, Sfax et Monastir.</small>' +
          '</div>';
        return;
      }
      afficherTrajets(resultats);
    })
    .catch(function() {
      conteneur.innerHTML = '<div class="alert alert--error">Erreur réseau. Vérifiez que XAMPP tourne.</div>';
    });
}

function afficherTrajets(liste) {
  var conteneur = document.querySelector('#liste-trajets');
  conteneur.innerHTML = '';

  var titre = document.createElement('h3');
  titre.style.cssText = 'font-family:var(--font-title);font-size:1.15rem;color:var(--primary);margin-bottom:14px;text-align:center;';
  titre.textContent = liste.length + ' louage' + (liste.length > 1 ? 's' : '') + ' disponible' + (liste.length > 1 ? 's' : '');
  conteneur.appendChild(titre);

  liste.forEach(function(trajet) {
    var carte = document.createElement('div');
    carte.className = 'trajet-card';
    carte.innerHTML =
      '<div>' +
        '<div class="trajet-heure">' + trajet.heure + '</div>' +
        '<div class="trajet-villes">' + trajet.depart + ' &rarr; ' + trajet.destination + '</div>' +
      '</div>' +
      '<div><span class="trajet-prix">' + parseFloat(trajet.prix).toFixed(2) + ' DT</span></div>' +
      '<button type="button" class="btn btn--primary btn--sm" onclick="choisirTrajet(' + trajet.id + ')">Choisir</button>';
    conteneur.appendChild(carte);
  });
}

function choisirTrajet(id) {
  var villeDepart = mapperGouvernorat(gouvDepartChoisi.nom);
  var villeDest = mapperGouvernorat(gouvDestChoisi.nom);

  fetch('../php/trajets.php?depart=' + encodeURIComponent(villeDepart) + '&destination=' + encodeURIComponent(villeDest))
    .then(function(r) { return r.json(); })
    .then(function(liste) {
      trajetChoisi = liste.find(function(t) { return t.id === id; });
      if (trajetChoisi) {
        allerEtape(2);
        afficherPlaces();
      }
    });
}

// ---- ÉTAPE 2 : PLACES ----
function afficherPlaces() {
  var conteneurAvant   = document.querySelector('#places-avant');
  var conteneurMilieu  = document.querySelector('#places-milieu');
  var conteneurArriere = document.querySelector('#places-arriere');
  conteneurAvant.innerHTML = conteneurMilieu.innerHTML = conteneurArriere.innerHTML = '';

  fetch('../php/places-libres.php?trajetId=' + trajetChoisi.id + '&date=' + encodeURIComponent(dateChoisie))
    .then(function(r) { return r.json(); })
    .then(function(occupeesDB) {
      dessinerPlaces(occupeesDB, conteneurAvant, conteneurMilieu, conteneurArriere);
    })
    .catch(function() {
      dessinerPlaces([], conteneurAvant, conteneurMilieu, conteneurArriere);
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
  document.querySelector('#paiement-recap-trajet').textContent   = trajetChoisi.depart + ' → ' + trajetChoisi.destination;
  document.querySelector('#paiement-recap-date').textContent     = dateChoisie;
  document.querySelector('#paiement-recap-heure').textContent    = trajetChoisi.heure;
  document.querySelector('#paiement-recap-place').textContent    = 'Place n° ' + placeChoisie;
  document.querySelector('#paiement-recap-voyageur').textContent = session.nom;
  document.querySelector('#paiement-recap-prix').textContent     = parseFloat(trajetChoisi.prix).toFixed(2) + ' DT';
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
  data.append('date',         dateChoisie);
  data.append('heure',        trajetChoisi.heure);
  data.append('place',        placeChoisie);
  data.append('prix',         trajetChoisi.prix);
  data.append('modePaiement', modePaiementChoisi);

  fetch('../php/reserver.php', { method: 'POST', body: data })
    .then(function(r) { return r.json(); })
    .then(function(res) {
      if (!res.ok) { alert('Erreur : ' + (res.erreur || 'Réservation impossible.')); return; }
      remplirBillet(res.code);
      allerEtape(4);
    })
    .catch(function() { alert('Erreur réseau. Vérifiez que XAMPP tourne.'); });
}

function remplirBillet(code) {
  var session = utilisateurConnecte();
  document.querySelector('#billet-code').textContent    = code;
  document.querySelector('#billet-trajet').textContent  = trajetChoisi.depart + ' → ' + trajetChoisi.destination;
  document.querySelector('#billet-date').textContent    = dateChoisie + ' à ' + trajetChoisi.heure;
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
