// =========================================================================
//  chauffeur.js — Back-Office Chauffeur (Publication Carte + Dashboard Temps Réel)
// =========================================================================

var sessionChauffeur = utilisateurConnecte();
if (!sessionChauffeur) {
  window.location.href = 'connexion.html';
} else if (sessionChauffeur.role !== 'chauffeur') {
  window.location.href = 'reservation.html';
}

var chMunicipalites = [];
var chGouvDepart = null;
var chGouvDest = null;

var chMapDepart = null;
var chMapDest = null;
var chMarkersDepart = [];
var chMarkersDest = [];

var dernierSnapshotDashboard = '';
var timerDashboard = null;

function initChauffeur() {
  var sousTitre = document.querySelector('#chauffeur-sous-titre');
  if (sousTitre && sessionChauffeur && sessionChauffeur.matricule) {
    sousTitre.textContent = 'Véhicule : ' + sessionChauffeur.matricule + ' • Déposez votre trajet et suivez vos réservations en temps réel.';
  }

  // Date minimum = aujourd'hui
  var dateInput = document.querySelector('#ch-date-trajet');
  if (dateInput) {
    var aujourdhui = new Date().toISOString().split('T')[0];
    dateInput.min = aujourdhui;
    dateInput.value = aujourdhui;
  }

  // Charger les municipalités puis initialiser les 2 cartes
  fetch('../php/municipalites.php')
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (Array.isArray(data)) chMunicipalites = data;
      initialiserCartesChauffeur();
    })
    .catch(function() {
      initialiserCartesChauffeur();
    });

  // Charger immédiatement le dashboard puis activer le temps réel (toutes les 2 secondes)
  chargerDashboard(true);
  timerDashboard = setInterval(function() {
    chargerDashboard(false);
  }, 2000);
}

function basculerOnglet(onglet) {
  var estPublier = (onglet === 'publier');
  document.querySelector('#vue-publier').classList.toggle('cache', !estPublier);
  document.querySelector('#vue-dashboard').classList.toggle('cache', estPublier);

  var btnPub = document.querySelector('#btn-tab-publier');
  var btnDash = document.querySelector('#btn-tab-dashboard');
  btnPub.classList.toggle('actif', estPublier);
  btnDash.classList.toggle('actif', !estPublier);
  btnPub.setAttribute('aria-selected', estPublier ? 'true' : 'false');
  btnDash.setAttribute('aria-selected', !estPublier ? 'true' : 'false');

  if (estPublier && chMapDepart && chMapDest) {
    setTimeout(function() {
      chMapDepart.invalidateSize();
      chMapDest.invalidateSize();
    }, 150);
  }
}

function initialiserCartesChauffeur() {
  chMapDepart = creerCarteLeaflet('ch-map-depart');
  chMapDest   = creerCarteLeaflet('ch-map-dest');

  Object.keys(COORDS_GOUVERNORATS).forEach(function(nomVille) {
    var coords = COORDS_GOUVERNORATS[nomVille];

    var iconDep = L.divIcon({
      className: 'point-gouvernorat',
      html: '<div class="point-pulse"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
    var mDep = L.marker(coords, { icon: iconDep })
      .bindTooltip(nomVille, { permanent: false, direction: 'top', offset: [0, -10], className: 'gouv-label' })
      .addTo(chMapDepart);
    mDep._nomVille = nomVille;
    mDep.on('click', function() { chSelectionnerDepart(nomVille, mDep); });
    chMarkersDepart.push(mDep);

    var iconDst = L.divIcon({
      className: 'point-gouvernorat',
      html: '<div class="point-pulse"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
    var mDst = L.marker(coords, { icon: iconDst })
      .bindTooltip(nomVille, { permanent: false, direction: 'top', offset: [0, -10], className: 'gouv-label' })
      .addTo(chMapDest);
    mDst._nomVille = nomVille;
    mDst.on('click', function() { chSelectionnerDestination(nomVille, mDst); });
    chMarkersDest.push(mDst);
  });

  setTimeout(function() {
    chMapDepart.invalidateSize();
    chMapDest.invalidateSize();
  }, 350);
}

function chSelectionnerDepart(nomVille, marker) {
  var dataMuni = trouverDataMunicipalite(chMunicipalites, nomVille);
  chGouvDepart = { nom: nomVille, data: dataMuni };

  chMarkersDepart.forEach(function(m) {
    if (m._icon) m._icon.classList.remove('point-gouvernorat--actif');
  });
  if (marker._icon) marker._icon.classList.add('point-gouvernorat--actif');
  chMapDepart.panTo(marker.getLatLng(), { animate: true, duration: 0.5 });

  document.querySelector('#ch-depart-placeholder').style.display = 'none';
  document.querySelector('#ch-gouv-depart-selection').classList.add('visible');
  document.querySelector('#ch-gouv-depart-nom-texte').textContent = nomVille;

  remplirSelectDelegations(document.querySelector('#ch-delegation-depart'), dataMuni, nomVille);
  document.querySelector('#ch-depart-fields').style.display = 'block';
  verifierChBtnDestination();
}

function verifierChBtnDestination() {
  var btn = document.querySelector('#ch-btn-vers-dest');
  var deleg = document.querySelector('#ch-delegation-depart').value;
  var dt = document.querySelector('#ch-date-trajet').value;
  var hr = document.querySelector('#ch-heure-trajet').value;
  btn.disabled = !(chGouvDepart && deleg && dt && hr);
}

function chAllerVersDestination() {
  var deleg = document.querySelector('#ch-delegation-depart').value;
  var dt = document.querySelector('#ch-date-trajet').value;
  var hr = document.querySelector('#ch-heure-trajet').value;

  document.querySelector('#ch-recap-depart').textContent = chGouvDepart.nom + ' (' + deleg + ')';
  document.querySelector('#ch-recap-date-heure').textContent = dt + ' à ' + hr;

  chMarkersDest.forEach(function(m) {
    if (m._icon) {
      m._icon.classList.remove('point-gouvernorat--disabled');
      if (normaliserTexte(m._nomVille) === normaliserTexte(chGouvDepart.nom)) {
        m._icon.classList.add('point-gouvernorat--disabled');
      }
    }
  });

  document.querySelector('#ch-map-track').classList.add('map-track--step2');
  setTimeout(function() { chMapDest.invalidateSize(); }, 700);
}

function chRetourDepart() {
  document.querySelector('#ch-map-track').classList.remove('map-track--step2');
  chMarkersDest.forEach(function(m) {
    if (m._icon) {
      m._icon.classList.remove('point-gouvernorat--disabled');
      m._icon.classList.remove('point-gouvernorat--actif');
    }
  });
  chGouvDest = null;
  document.querySelector('#ch-gouv-dest-selection').classList.remove('visible');
  document.querySelector('#ch-dest-placeholder').style.display = 'block';
  document.querySelector('#ch-dest-fields').style.display = 'none';
  verifierChBtnPublier();

  setTimeout(function() { chMapDepart.invalidateSize(); }, 700);
}

function chSelectionnerDestination(nomVille, marker) {
  if (chGouvDepart && normaliserTexte(chGouvDepart.nom) === normaliserTexte(nomVille)) return;

  var dataMuni = trouverDataMunicipalite(chMunicipalites, nomVille);
  chGouvDest = { nom: nomVille, data: dataMuni };

  chMarkersDest.forEach(function(m) {
    if (m._icon && !m._icon.classList.contains('point-gouvernorat--disabled')) {
      m._icon.classList.remove('point-gouvernorat--actif');
    }
  });
  if (marker._icon) marker._icon.classList.add('point-gouvernorat--actif');
  chMapDest.panTo(marker.getLatLng(), { animate: true, duration: 0.5 });

  document.querySelector('#ch-dest-placeholder').style.display = 'none';
  document.querySelector('#ch-gouv-dest-selection').classList.add('visible');
  document.querySelector('#ch-gouv-dest-nom-texte').textContent = nomVille;

  remplirSelectDelegations(document.querySelector('#ch-delegation-dest'), dataMuni, nomVille);
  document.querySelector('#ch-dest-fields').style.display = 'block';
  verifierChBtnPublier();
}

function verifierChBtnPublier() {
  var btn = document.querySelector('#ch-btn-publier');
  var deleg = document.querySelector('#ch-delegation-dest').value;
  var prix = parseFloat(document.querySelector('#ch-prix').value);
  var places = parseInt(document.querySelector('#ch-places').value, 10);
  btn.disabled = !(chGouvDest && deleg && !isNaN(prix) && prix > 0 && !isNaN(places) && places >= 1);
}

function afficherAlerteChauffeur(texte, estErreur) {
  var el = document.querySelector('#chauffeur-alerte');
  el.textContent = texte;
  el.className = 'alert ' + (estErreur ? 'alert--error' : 'alert--success');
  setTimeout(function() {
    el.classList.add('cache');
  }, 5000);
}

function publierTrajet() {
  var btn = document.querySelector('#ch-btn-publier');
  btn.disabled = true;

  var fd = new FormData();
  fd.append('depart', chGouvDepart.nom);
  fd.append('delegation_depart', document.querySelector('#ch-delegation-depart').value);
  fd.append('destination', chGouvDest.nom);
  fd.append('delegation_dest', document.querySelector('#ch-delegation-dest').value);
  fd.append('date_trajet', document.querySelector('#ch-date-trajet').value);
  fd.append('heure', document.querySelector('#ch-heure-trajet').value);
  fd.append('prix', document.querySelector('#ch-prix').value);
  fd.append('places_totales', document.querySelector('#ch-places').value);
  fd.append('note', document.querySelector('#ch-note').value);

  fetch('../php/chauffeur-publier.php', { method: 'POST', body: fd })
    .then(function(r) { return r.json(); })
    .then(function(res) {
      if (!res.ok) {
        afficherAlerteChauffeur(res.erreur || 'Erreur lors de la publication.', true);
        verifierChBtnPublier();
        return;
      }

      afficherAlerteChauffeur('✅ Trajet publié en temps réel ! Il est maintenant visible aux passagers.', false);
      reinitialiserFormPublication();
      chargerDashboard(true);
      basculerOnglet('dashboard');
    })
    .catch(function() {
      afficherAlerteChauffeur('Erreur réseau. Vérifiez que XAMPP tourne.', true);
      verifierChBtnPublier();
    });
}

function reinitialiserFormPublication() {
  chRetourDepart();
  document.querySelector('#ch-heure-trajet').value = '';
  document.querySelector('#ch-prix').value = '';
  document.querySelector('#ch-places').value = '8';
  document.querySelector('#ch-note').value = '';
  chGouvDepart = null;
  chMarkersDepart.forEach(function(m) {
    if (m._icon) m._icon.classList.remove('point-gouvernorat--actif');
  });
  document.querySelector('#ch-gouv-depart-selection').classList.remove('visible');
  document.querySelector('#ch-depart-placeholder').style.display = 'block';
  document.querySelector('#ch-depart-fields').style.display = 'none';
  verifierChBtnDestination();
}

function chargerDashboard(forcerRendu) {
  fetch('../php/chauffeur-dashboard.php')
    .then(function(r) { return r.json(); })
    .then(function(res) {
      if (!res.ok || !Array.isArray(res.trajets)) return;

      var snapshot = JSON.stringify(res.trajets);
      if (!forcerRendu && snapshot === dernierSnapshotDashboard) return;
      dernierSnapshotDashboard = snapshot;

      afficherDashboard(res.trajets);
    })
    .catch(function() {});
}

function afficherDashboard(trajets) {
  var totalTrajets = trajets.length;
  var totalReservees = 0;
  var totalLibres = 0;

  trajets.forEach(function(t) {
    totalReservees += t.places_reservees;
    totalLibres += t.places_libres;
  });

  document.querySelector('#stat-trajets').textContent = totalTrajets;
  document.querySelector('#stat-reservees').textContent = totalReservees;
  document.querySelector('#stat-libres').textContent = totalLibres;
  document.querySelector('#tab-count-trajets').textContent = totalTrajets;

  var conteneur = document.querySelector('#chauffeur-trajets-liste');
  conteneur.innerHTML = '';

  if (trajets.length === 0) {
    conteneur.innerHTML =
      '<div class="message-vide" style="max-width:100%;">' +
        '<p>Vous n\'avez publié aucun trajet pour le moment.</p>' +
        '<button type="button" class="btn btn--primary btn--sm" onclick="basculerOnglet(\'publier\')">➕ Publier mon premier trajet</button>' +
      '</div>';
    return;
  }

  trajets.forEach(function(t) {
    var carte = document.createElement('article');
    carte.className = 'chauffeur-trajet-card';

    var estComplet = t.places_libres === 0;
    var badgePlacesClass = estComplet ? 'status-pill--danger' : 'status-pill--success';
    var badgePlacesTexte = estComplet
      ? 'Complet (' + t.places_reservees + '/' + t.places_totales + ')'
      : t.places_libres + ' place' + (t.places_libres > 1 ? 's' : '') + ' libre' + (t.places_libres > 1 ? 's' : '') + ' / ' + t.places_totales;

    // Mini pastilles visuelles des places
    var placesOccupeesNums = t.reservations.map(function(r) { return r.place; });
    var siegesHtml = '';
    for (var s = 1; s <= t.places_totales; s++) {
      var occ = placesOccupeesNums.indexOf(s) !== -1;
      siegesHtml += '<span class="mini-siege ' + (occ ? 'mini-siege--occupe' : 'mini-siege--libre') + '" title="Place ' + s + ' : ' + (occ ? 'Réservée' : 'Libre') + '">' + s + '</span>';
    }

    // Liste anonyme des réservations (référence, place, heure de réservation, paiement — PAS de nom)
    var resHtml = '';
    if (t.reservations.length === 0) {
      resHtml = '<p class="chauffeur-no-res">Aucune réservation pour l\'instant. En attente de passagers...</p>';
    } else {
      resHtml = '<div class="chauffeur-res-table-wrap"><table class="chauffeur-res-table"><thead><tr>' +
        '<th>Référence</th><th>Siège</th><th>Réservée le</th><th>Méthode de paiement</th>' +
        '</tr></thead><tbody>';

      t.reservations.forEach(function(r) {
        var paieBadge = r.mode_paiement === 'station'
          ? '<span class="status-pill status-pill--warning">À régler en station</span>'
          : '<span class="status-pill status-pill--success">Payé en ligne</span>';

        resHtml += '<tr>' +
          '<td><span class="res-code">' + r.code + '</span></td>' +
          '<td><strong>Place n° ' + r.place + '</strong></td>' +
          '<td>' + (r.date_res_formatee || '-') + '</td>' +
          '<td>' + paieBadge + '</td>' +
          '</tr>';
      });
      resHtml += '</tbody></table></div>';
    }

    var noteHtml = t.note
      ? '<div class="chauffeur-note-box"><strong>📝 Note de départ :</strong> ' + t.note + '</div>'
      : '';

    var btnSupprimer = t.peut_supprimer
      ? '<button type="button" class="btn btn--danger btn--sm" onclick="supprimerTrajet(' + t.id + ', ' + t.places_reservees + ', ' + (t.remboursement_estime || 0) + ')">Supprimer</button>'
      : '<button type="button" class="btn btn--outline btn--sm" disabled title="Suppression possible uniquement au moins 12h avant le départ">Verrouillé (&lt; 12h)</button>';

    carte.innerHTML =
      '<div class="chauffeur-card-top">' +
        '<div>' +
          '<div class="chauffeur-route">' +
            '<span class="route-ville">' + t.depart + ' <small>(' + t.delegation_depart + ')</small></span>' +
            '<span class="route-arrow">&rarr;</span>' +
            '<span class="route-ville">' + t.destination + ' <small>(' + t.delegation_dest + ')</small></span>' +
          '</div>' +
          '<div class="chauffeur-meta">' +
            '<span>📅 ' + t.date_trajet + '</span>' +
            '<span>🕒 ' + t.heure + '</span>' +
            '<span>💰 <strong>' + parseFloat(t.prix).toFixed(2) + ' DT</strong></span>' +
          '</div>' +
        '</div>' +
        '<div class="chauffeur-card-badges">' +
          '<span class="status-pill ' + badgePlacesClass + '">' + badgePlacesTexte + '</span>' +
          btnSupprimer +
        '</div>' +
      '</div>' +
      noteHtml +
      '<div class="mini-sieges-bar">' +
        '<span class="mini-sieges-label">Occupation :</span>' +
        '<div class="mini-sieges-list">' + siegesHtml + '</div>' +
        '<span class="mini-sieges-resume">' + t.places_reservees + ' réservée(s) &bull; ' + t.places_libres + ' restante(s)</span>' +
      '</div>' +
      resHtml;

    conteneur.appendChild(carte);
  });
}

function supprimerTrajet(id, nbReservees, rembEstime) {
  var msgConfirm = nbReservees > 0
    ? 'Ce trajet a ' + nbReservees + ' réservation(s). En le supprimant, vous devrez rembourser 30% aux clients (soit ' + parseFloat(rembEstime).toFixed(2) + ' DT au total). Confirmer ?'
    : 'Supprimer ce trajet publié ?';
  if (!confirm(msgConfirm)) return;

  var fd = new FormData();
  fd.append('trajetId', id);
  fetch('../php/chauffeur-supprimer.php', { method: 'POST', body: fd })
    .then(function(r) { return r.json(); })
    .then(function(res) {
      if (res.ok) {
        afficherAlerteChauffeur(res.message || 'Trajet supprimé.', false);
        chargerDashboard(true);
      } else {
        afficherAlerteChauffeur(res.erreur || 'Suppression impossible.', true);
      }
    });
}

initChauffeur();
