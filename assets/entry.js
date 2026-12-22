/* Sahlahaly — one way into a system (teachers, menu).
   Signed in: the system button goes straight to the dashboard.
   Signed out: it opens a short email -> code sheet on the same page, then the dashboard.
   No separate login page, and nothing here prints the database host.
   Load it with data-system="teachers" (default) or data-system="menu". */
(function () {
  var SYS = {
    teachers: {
      url: 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co',
      key: 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB',
      skey: 'sahlahaly.teachers.sess.v1',
      dash: '/teachers/app#/teacher/overview',
      login: '/teachers/app#/teacher/login',
      alt: 'google'
    },
    menu: {
      url: 'https://jnyyjbezwmmliosktxsa.supabase.co',
      key: 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J',
      skey: 'shm:session',
      dash: '/menu/app.html',
      login: '/menu/index.html?pw=1',
      alt: 'password'
    }
  };
  var name = (document.currentScript && document.currentScript.getAttribute('data-system')) || 'teachers';
  var C = SYS[name] || SYS.teachers;
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };

  function readSess() { try { return JSON.parse(localStorage.getItem(C.skey) || 'null'); } catch (e) { return null; } }
  function signedIn() {
    var s = readSess();
    if (!s) return false;
    if (name === 'menu') return !!(s.access_token || s.user);
    return !!(s.tok || s.id);
  }
  function go() { location.href = signedIn() ? C.dash : C.login; }

  /* keep every system link pointing at the right place */
  function relink() {
    var links = document.querySelectorAll('a[href^="/teachers/app"], a[data-system-entry]');
    for (var i = 0; i < links.length; i++) {
      if (name === 'menu') continue;
      links[i].setAttribute('href', signedIn() ? C.dash : C.login);
    }
  }

  var CSS = '' +
    '.szx-scrim{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:18px;' +
    'background:rgba(6,6,12,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font-family:Cairo,system-ui,sans-serif}' +
    '.szx-card{width:min(420px,100%);border-radius:22px;padding:22px;color:#f4f1ff;' +
    'background:linear-gradient(160deg,#191527,#0f0d18);border:1px solid rgba(255,255,255,.12);box-shadow:0 30px 80px -30px #000}' +
    '.szx-card h3{margin:0 0 4px;font-size:1.16rem}' +
    '.szx-card p{margin:0 0 14px;font-size:.85rem;color:#a9a3c4;line-height:1.7}' +
    '.szx-card label{display:block;font-size:.78rem;color:#a9a3c4;margin:12px 0 6px}' +
    '.szx-card input{width:100%;box-sizing:border-box;padding:13px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.14);' +
    'background:rgba(255,255,255,.06);color:#fff;font:inherit;font-size:.95rem}' +
    '.szx-card input:focus{outline:2px solid rgba(255,255,255,.28);outline-offset:1px}' +
    '.szx-card .szx-go{width:100%;margin-top:16px;padding:13px;border:0;border-radius:14px;font:inherit;font-weight:800;cursor:pointer;' +
    'background:linear-gradient(90deg,#7b5cff,#c14bff);color:#fff}' +
    '.szx-card .szx-go[disabled]{opacity:.6;cursor:default}' +
    '.szx-card .szx-msg{min-height:18px;margin-top:10px;font-size:.8rem;color:#ffb4a8}' +
    '.szx-card .szx-msg.ok{color:#9ff0c8}' +
    '.szx-card .szx-x{position:absolute;inset-inline-end:14px;inset-block-start:12px;background:none;border:0;color:#a9a3c4;' +
    'font-size:20px;cursor:pointer;line-height:1}' +
    '.szx-card{position:relative}' +
    '.szx-alt{margin-top:12px;font-size:.8rem;color:#a9a3c4;text-align:center}' +
    '.szx-alt a{color:#bda6ff;text-decoration:none}';

  function style() {
    if (document.getElementById('szx-style')) return;
    var s = document.createElement('style');
    s.id = 'szx-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  var scrim = null;
  var afterDone = null;
  function close() { if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim); scrim = null; }

  function openSheet() {
    style();
    close();
    scrim = document.createElement('div');
    scrim.className = 'szx-scrim';
    scrim.innerHTML =
      '<div class="szx-card" role="dialog" aria-modal="true" aria-label="' + T('الدخول للنظام', 'Enter the system') + '">' +
        '<button class="szx-x" type="button" aria-label="' + T('إغلاق', 'Close') + '">&#215;</button>' +
        '<h3>' + T('ادخل نظامك', 'Enter your system') + '</h3>' +
        '<p>' + T('اكتب إيميلك ونجهّزلك كود دخول. مفيش باسورد.', 'Write your email and we send a sign-in code. No password.') + '</p>' +
        '<div class="szx-step1">' +
          '<label for="szx-email">' + T('الإيميل', 'Email') + '</label>' +
          '<input id="szx-email" type="email" inputmode="email" autocomplete="email" dir="ltr" placeholder="you@example.com">' +
          '<button class="szx-go" id="szx-send" type="button">' + T('ابعت الكود', 'Send the code') + '</button>' +
        '</div>' +
        '<div class="szx-step2" hidden>' +
          '<label for="szx-code">' + T('الكود اللي وصلك', 'The code you received') + '</label>' +
          '<input id="szx-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" placeholder="123456">' +
          '<button class="szx-go" id="szx-verify" type="button">' + T('ادخل', 'Enter') + '</button>' +
        '</div>' +
        '<div class="szx-msg" id="szx-msg"></div>' +
        '<div class="szx-alt"><a href="#" id="szx-alt">' +
          (C.alt === 'password' ? T('أو ادخل بالباسورد', 'Or sign in with a password') : T('أو ادخل بجوجل', 'Or use Google')) +
        '</a></div>' +
      '</div>';
    document.body.appendChild(scrim);
    var q = function (id) { return document.getElementById(id); };
    q('szx-email').focus();
    scrim.addEventListener('click', function (e) { if (e.target === scrim) close(); });
    q('szx-send').addEventListener('click', function () { sendCode(q); });
    q('szx-verify').addEventListener('click', function () { verifyCode(q); });
    q('szx-email').addEventListener('keydown', function (e) { if (e.key === 'Enter') sendCode(q); });
    q('szx-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') verifyCode(q); });
    q('szx-alt').addEventListener('click', function (e) {
      e.preventDefault();
      if (C.alt === 'password' && typeof window.szOpenPassword === 'function') { close(); window.szOpenPassword(); return; }
      location.href = C.login;
    });
    var x = scrim.querySelector('.szx-x');
    if (x) x.addEventListener('click', close);
  }

  function say(q, msg, ok) {
    var m = q('szx-msg');
    if (!m) return;
    m.textContent = msg || '';
    m.className = ok ? 'szx-msg ok' : 'szx-msg';
  }

  function timedFetch(url, opts, ms) {
    var ctl = (typeof AbortController === 'function') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 14000);
    if (ctl) opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) { clearTimeout(timer); return r; },
      function (e) { clearTimeout(timer); e.szTimeout = true; throw e; });
  }

  function sendCode(q) {
    var email = (q('szx-email').value || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say(q, T('اكتب إيميل صحيح.', 'Write a valid email.')); return; }
    var btn = q('szx-send');
    btn.disabled = true;
    say(q, T('بنبعت الكود…', 'Sending the code…'), true);
    timedFetch(C.url + '/auth/v1/otp', {
      method: 'POST',
      headers: { apikey: C.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, create_user: false })
    }).then(function (r) { return r.ok; }).then(function (ok) {
      btn.disabled = false;
      if (!ok) { say(q, T('مقدرناش نبعت الكود. اتأكد من الإيميل.', 'We could not send the code. Check the email.')); return; }
      say(q, T('بعتنالك كود على ' + email, 'We sent a code to ' + email), true);
      var s2 = scrim.querySelector('.szx-step2');
      if (s2) s2.hidden = false;
      var c = q('szx-code');
      if (c) c.focus();
    }).catch(function (e) { btn.disabled = false; say(q, e && e.szTimeout ? T('خد وقت أطول من المتوقع. جرّب تاني.', 'That took too long. Try again.') : T('مشكلة في الاتصال. جرّب تاني.', 'Connection problem. Try again.')); });
  }

  function finish(b, email) {
    var u = b.user || {};
    var s;
    if (name === 'menu') {
      s = {
        access_token: b.access_token, refresh_token: b.refresh_token || null,
        expires_at: Math.floor(Date.now() / 1000) + (b.expires_in || 3600),
        token_type: b.token_type || 'bearer', user: u
      };
    } else {
      s = { role: 'teacher', id: '', tok: b.access_token, ref: b.refresh_token || null, uid: u.id || null, email: u.email || email };
    }
    try { localStorage.setItem(C.skey, JSON.stringify(s)); } catch (e) {}
    if (typeof afterDone === 'function') { afterDone(s); return; }
    location.href = C.dash;
  }

  function verifyCode(q) {
    var email = (q('szx-email').value || '').trim();
    var code = (q('szx-code').value || '').trim();
    if (!code) { say(q, T('اكتب الكود اللي وصلك.', 'Write the code you received.')); return; }
    var btn = q('szx-verify');
    btn.disabled = true;
    say(q, T('بنتأكد من الكود…', 'Checking the code…'), true);
    timedFetch(C.url + '/auth/v1/verify', {
      method: 'POST',
      headers: { apikey: C.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', email: email, token: code })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
      .then(function (res) {
        btn.disabled = false;
        var b = res.body || {};
        if (!res.ok || !b.access_token) { say(q, T('الكود غلط أو خلص وقته.', 'The code is wrong or has expired.')); return; }
        finish(b, email);
      })
      .catch(function (e) { btn.disabled = false; say(q, e && e.szTimeout ? T('خد وقت أطول من المتوقع. جرّب تاني.', 'That took too long. Try again.') : T('مشكلة في الاتصال. جرّب تاني.', 'Connection problem. Try again.')); });
  }

  function boot() {
    relink();
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href^="/teachers/app"], a[data-system-entry]') : null;
      if (!a) return;
      e.preventDefault();
      if (signedIn()) { location.href = C.dash; return; }
      openSheet();
    }, true);
  }

  window.szEnterSystem = function (opts) {
    afterDone = (opts && typeof opts.onDone === 'function') ? opts.onDone : null;
    if (signedIn()) { if (afterDone) afterDone(readSess()); else location.href = C.dash; return; }
    openSheet();
  };
  window.szSignedIn = signedIn;
  window.szGoSystem = go;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  /* links injected later still point at the right place */
  setTimeout(relink, 1200);
})();
