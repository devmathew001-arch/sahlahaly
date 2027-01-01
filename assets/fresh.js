/* A push should land on the next load, even for someone who already has the page
   open. GitHub Pages serves HTML from its cache for up to ten minutes, so the page
   asks for a fresh copy of itself and compares the build stamp baked into the HTML.
   If the stamp moved, it reloads once with a cache-busting query and then tidies
   the URL. The sessionStorage guard stops a reload loop if the CDN is still stale. */
(function () {
  var KEY = 'sahlahaly-build';
  var html = document.documentElement;
  var mine = html.getAttribute('data-build');
  if (!mine || !window.fetch) return;

  function tidy() {
    try {
      var u = new URL(location.href);
      if (u.searchParams.get('b') === mine) {
        u.searchParams.delete('b');
        history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
      }
    } catch (e) {}
  }
  tidy();

  function check() {
    fetch(location.pathname + '?_=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (t) {
        var m = t && t.match(/data-build="([^"]+)"/);
        if (!m || m[1] === mine) return;
        if (sessionStorage.getItem(KEY) === m[1]) return;
        sessionStorage.setItem(KEY, m[1]);
        var u = new URL(location.href);
        u.searchParams.set('b', m[1]);
        location.replace(u.toString());
      })
      .catch(function () {});
  }

  if (document.readyState === 'complete') check();
  else window.addEventListener('load', check);
})();
