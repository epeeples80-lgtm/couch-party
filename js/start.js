/* Starts the app. Kept in its own file so the page needs no inline script. */
(function () {
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // The game's security needs a secure page. If someone lands on plain http, move them to https.
  if (location.protocol === 'http:' && !local) { location.replace('https:' + location.href.slice(5)); return; }
  window.Party.start();
})();
