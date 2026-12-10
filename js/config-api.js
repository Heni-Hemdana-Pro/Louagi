// =========================================================================
//  config-api.js — Point central pour l'URL du backend PHP & protection CSRF
// =========================================================================

window.LOUAGI_BACKEND_URL = 'https://louagi-backend.onrender.com';
var LOUAGI_CSRF_TOKEN = null;

function apiUrl(endpoint) {
  var h = window.location.hostname;
  var enLocal = (h === 'localhost' || h === '127.0.0.1' || h === '');
  if (enLocal) {
    var estDansPages = window.location.pathname.indexOf('/pages/') !== -1;
    return (estDansPages ? '../php/' : 'php/') + endpoint;
  }
  return window.LOUAGI_BACKEND_URL.replace(/\/$/, '') + '/php/' + endpoint;
}

function setCsrfToken(token) {
  LOUAGI_CSRF_TOKEN = token || null;
}

function recupererCsrfToken(forcer) {
  if (!forcer && LOUAGI_CSRF_TOKEN) {
    return Promise.resolve(LOUAGI_CSRF_TOKEN);
  }
  return fetch(apiUrl('csrf.php'), { credentials: 'include' })
    .then(function(r) { return r.json(); })
    .then(function(data) {
      LOUAGI_CSRF_TOKEN = (data && data.csrf_token) ? data.csrf_token : null;
      return LOUAGI_CSRF_TOKEN;
    });
}

function apiFetch(endpoint, options) {
  var opts = options ? Object.assign({}, options) : {};
  opts.credentials = 'include';
  var methode = (opts.method || 'GET').toUpperCase();

  if (methode !== 'POST') {
    return fetch(apiUrl(endpoint), opts);
  }

  return recupererCsrfToken(false).then(function(token) {
    var headers = new Headers(opts.headers || {});
    if (token) {
      headers.set('X-CSRF-Token', token);
    }
    opts.headers = headers;

    return fetch(apiUrl(endpoint), opts).then(function(resp) {
      if (resp.status !== 403 || opts._csrfRetried) {
        return resp;
      }
      // Si la session a expiré ou tourné côté serveur, rafraîchir le jeton CSRF et réessayer une fois
      return recupererCsrfToken(true).then(function(nouveauToken) {
        var retryOpts = Object.assign({}, opts, { _csrfRetried: true });
        var retryHeaders = new Headers(opts.headers || {});
        if (nouveauToken) {
          retryHeaders.set('X-CSRF-Token', nouveauToken);
        }
        retryOpts.headers = retryHeaders;
        return fetch(apiUrl(endpoint), retryOpts);
      });
    });
  });
}
