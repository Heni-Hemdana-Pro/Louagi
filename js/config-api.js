window.LOUAGI_BACKEND_URL = 'https://louagi-backend.onrender.com';

function apiUrl(endpoint) {
  var h = window.location.hostname;
  var enLocal = (h === 'localhost' || h === '127.0.0.1' || h === '');
  if (enLocal) {
    var estDansPages = window.location.pathname.indexOf('/pages/') !== -1;
    return (estDansPages ? '../php/' : 'php/') + endpoint;
  }
  return window.LOUAGI_BACKEND_URL.replace(/\/$/, '') + '/php/' + endpoint;
}

function apiFetch(endpoint, options) {
  var opts = options || {};
  opts.credentials = 'include';
  return fetch(apiUrl(endpoint), opts);
}
