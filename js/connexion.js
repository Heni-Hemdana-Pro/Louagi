// Connexion via fetch → php/connexion.php
function seConnecter(event) {
  event.preventDefault();
  const messageErreur = document.querySelector('#message-erreur');
  messageErreur.classList.add('cache');

  apiFetch('connexion.php', { method: 'POST', body: new FormData(event.target) })
    .then(function(r) { return r.json(); })
    .then(function(res) {
      if (res.ok) {
        if (res.csrf_token && typeof setCsrfToken === 'function') {
          setCsrfToken(res.csrf_token);
        }
        localStorage.setItem('louagi_session', JSON.stringify(res.utilisateur));
        sessionStorage.setItem('louagi_session', JSON.stringify(res.utilisateur));
        if (res.utilisateur.role === 'chauffeur') {
          window.location.href = 'chauffeur.html';
        } else {
          window.location.href = 'reservation.html';
        }
      } else {
        messageErreur.textContent = res.erreur || 'Email ou mot de passe incorrect.';
        messageErreur.classList.remove('cache');
      }
    })
    .catch(function() {
      messageErreur.textContent = 'Erreur réseau. Vérifiez que XAMPP tourne.';
      messageErreur.classList.remove('cache');
    });
}

// Afficher message si redirection après inscription réussie
var urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('inscrit') === '1') {
  var msgSucces = document.querySelector('#message-succes');
  if (msgSucces) {
    msgSucces.textContent = 'Votre compte a été créé avec succès ! Connectez-vous pour continuer.';
    msgSucces.classList.remove('cache');
  }
}

document.querySelector('#form-connexion').addEventListener('submit', seConnecter);
