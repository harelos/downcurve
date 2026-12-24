/* TBG app counter, the phone side (24.12.2026). Counts, never people: no id of any kind leaves the phone.
   Set before this file:  window.TBG_COUNT = { app: 'halflife', on: true, ver: '3.1', data: ['dc_'], hooks: { addBook: 'book_added' } }
     on     false = nothing is sent and nothing is stored (the switch of the whole file)
     data   the app's own storage prefixes: found on the first run = the app was here before counting began (age unknown)
     hooks  global functions of the app: counted when a call changed the app's saved data ("name!" = count every call)
   Load it FIRST in <head>, before the app writes anything. Off for a phone that asks not to be tracked (GPC / DNT). */
(function () {
  'use strict';
  var C = window.TBG_COUNT || {}, URL_ = C.url || 'https://tbg-apps-events.tigerbrands-funnel.workers.dev/e';
  if (!C.app || C.on !== true) return;
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
  var K = 'tbgc_' + C.app, MAX = 30, errors = 0;
  function get() { try { return JSON.parse(localStorage.getItem(K)) || null; } catch (e) { return null; } }
  function put(s) { try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) {} }
  function today() { return Math.floor(Date.now() / 864e5); }
  function mine() { var out = ''; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if ((C.data || []).some(function (p) { return k.indexOf(p) === 0; })) out += k + '=' + localStorage.getItem(k) + ';'; } } catch (e) {} return out; }
  var S = get();
  if (!S) { S = { first: mine() ? null : today(), last: null, q: [] }; put(S); }
  var surface = /^android-app:/.test(document.referrer) || (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.Capacitor ? 'app' : 'web';
  var qa = /[?&]qa=1\b/.test(location.search);
  var sending = false;
  function flush() {
    if (sending || !S.q.length || navigator.onLine === false) return;
    sending = true;
    var batch = S.q.slice(0, 20), t = today();
    var body = { a: C.app, s: surface, v: C.ver, e: batch.map(function (x) { var o = { n: x[1] }; if (x[2]) o.d = x[2]; if (x[3] !== null) o.g = x[3]; if (x[4] !== null) o.p = x[4]; if (t > x[0]) o.o = Math.min(30, t - x[0]); return o; }) };
    if (qa) body.q = 1;
    fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (r) { if (r.ok || r.status === 400 || r.status === 413) { S.q = S.q.slice(batch.length); put(S); return S.q.length > 0; } }).catch(function () {}).then(function (more) { sending = false; if (more) flush(); });
  }
  function send(name, code, age, gap) {
    code = code == null ? null : String(code).toLowerCase().replace(/[^a-z0-9_.-]+/g, '_').replace(/^[_.-]+/, '').slice(0, 40) || null;
    S.q.push([today(), name, code, age === undefined ? null : age, gap === undefined ? null : gap]);
    S.q = S.q.slice(-MAX); put(S); flush();
  }
  function open_() {
    var t = today(); if (S.last === t) return flush();
    var age = S.first === null ? -1 : Math.max(0, t - S.first), gap = S.last === null ? -1 : t - S.last;
    S.last = t; send('open', null, age, gap);
  }
  open_();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) open_(); });
  window.addEventListener('online', flush);
  window.addEventListener('error', function (e) { if (errors++ < 3 && e && e.lineno) send('error', String((e.filename || '').split('/').pop().split('?')[0] || 'index') + '.' + e.lineno); });
  window.addEventListener('unhandledrejection', function () { if (errors++ < 3) send('error', 'promise'); });
  // The shared app kit (tbg.js) already announces what happens; only names on this list are counted.
  var MAP = { primary_action_completed: ['action', 'action'], paywall_viewed: ['paywall', 'trigger'], checkout_started: ['checkout', 'sku'], purchase_completed: ['purchase', 'sku'],
    review_prompt_shown: ['review_ask'], review_link_opened: ['review_open'], share_card_created: ['share'], challenge_started: ['action', null, 'challenge_started'], starter_started: ['action', null, 'starter_started'], reminder_added: ['action', null, 'reminder_added'], report_created: ['action', null, 'report_created'], backup_created: ['action', null, 'backup_made'] };
  var CALM = { pain_logged: 'entry_logged' }; // a health app reports that something was logged, never what
  document.addEventListener('tbg:event', function (e) { var d = e.detail || {}, m = MAP[d.name]; if (!m) return; var c = m[2] || (m[1] && d.params ? d.params[m[1]] : null); send(m[0], CALM[c] || c); });
  window.addEventListener('load', function () {
    var h = C.hooks || {};
    Object.keys(h).forEach(function (fn) {
      var always = /!$/.test(h[fn]), code = h[fn].replace(/!$/, ''), real = window[fn]; if (typeof real !== 'function') return;
      window[fn] = function () { var before = always ? null : mine(), out = real.apply(this, arguments); if (always || mine() !== before) send('action', code); return out; };
    });
    // Apps without the kit: the pay window's own functions.
    var B = window.Billing;
    if (B && !window.TBG && typeof B.openPaywall === 'function') {
      var open0 = B.openPaywall, buy0 = B._buy;
      B.openPaywall = function (why) { send('paywall', why || 'unknown'); return open0.apply(this, arguments); };
      if (typeof buy0 === 'function') B._buy = function () { send('checkout', null); return buy0.apply(this, arguments); };
    }
  });
  window.TBGCount = { send: send };
})();
