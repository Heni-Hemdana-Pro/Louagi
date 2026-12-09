// =========================================================================
//  carte-tunisie.js — Utilitaires partagés pour la carte Leaflet (Client & Chauffeur)
// =========================================================================

var COORDS_GOUVERNORATS = {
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

function normaliserTexte(str) {
  if (!str) return '';
  return str.toString()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

function trouverDataMunicipalite(listeMunicipalites, nomGouv) {
  var n = normaliserTexte(nomGouv);
  for (var i = 0; i < listeMunicipalites.length; i++) {
    if (normaliserTexte(listeMunicipalites[i].nom) === n) return listeMunicipalites[i];
  }
  return { nom: nomGouv, delegations: [] };
}

function creerCarteLeaflet(conteneurId) {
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

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  return map;
}

function remplirSelectDelegations(selectEl, dataMuni, nomVille) {
  selectEl.innerHTML = '<option value="" disabled selected>Choisir une délégation</option>';
  if (dataMuni.delegations && dataMuni.delegations.length > 0) {
    dataMuni.delegations.forEach(function(d) {
      var opt = document.createElement('option');
      opt.value = d.nom || d.valeur;
      opt.textContent = d.nom;
      selectEl.appendChild(opt);
    });
  } else {
    var opt = document.createElement('option');
    opt.value = nomVille + ' Centre';
    opt.textContent = nomVille + ' Centre';
    selectEl.appendChild(opt);
  }
}
