// TBG app kit 1.0 (19.12.2026). The same file ships in every TBG Play app (TWA).
// 1. Events: TBG.track(name, params). Sent to GA4 when TBG_CONFIG.ga4 holds a web
//    stream ID (G-XXXX); always kept on the phone in <prefix>_events (last 200), so
//    nothing is lost while no stream exists.
//    Core events: app_open, primary_action_completed, review_prompt_shown, paywall_viewed.
// 2. Review ask (TBG.win()): after N wins, "Is it helping?" -> Play review or an email.
//    Apps that already run the older GK review card set TBG_CONFIG.review = false.
// Never stores what the user typed. Event params are counts and names only.
(function () {
  'use strict';
  var C = window.TBG_CONFIG || {};
  var P = C.prefix || 'tbg';
  var EV = P + '_events';
  var PLAY = 'https://play.google.com/store/apps/details?id=';

  function ls(k, d) { try { var v = localStorage.getItem(P + '_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(P + '_' + k, JSON.stringify(v)); } catch (e) {} }

  if (C.ga4 && /^G-[A-Z0-9]+$/.test(C.ga4)) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', C.ga4, { send_page_view: false, app_name: C.app });
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + C.ga4;
    document.head.appendChild(s);
  }

  function track(name, params) {
    var p = {}; var k;
    params = params || {};
    for (k in params) if (Object.prototype.hasOwnProperty.call(params, k)) p[k] = params[k];
    p.app = C.app;
    p.surface = /android-app:\/\//.test(document.referrer) || matchMedia('(display-mode: standalone)').matches ? 'app' : 'web';
    try { if (C.ga4 && typeof window.gtag === 'function') window.gtag('event', name, p); } catch (e) {}
    try {
      var l = JSON.parse(localStorage.getItem(EV) || '[]');
      l.push([Date.now(), name, p]);
      while (l.length > 200) l.shift();
      localStorage.setItem(EV, JSON.stringify(l));
    } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('tbg:event', { detail: { name: name, params: p } })); } catch (e) {}
  }

  function css() {
    var a = C.accent || '#7EC8A4', bg = C.bg || '#101318', ink = C.ink || '#EDF1F5';
    var st = document.createElement('style');
    st.textContent =
      '.tbg-ov{position:fixed;inset:0;z-index:950;background:rgba(5,6,8,.72);display:flex;align-items:flex-end;justify-content:center;padding:0 12px calc(12px + env(safe-area-inset-bottom))}' +
      '.tbg-card{width:100%;max-width:420px;background:' + bg + ';color:' + ink + ';border:1px solid ' + a + '55;border-radius:18px;padding:22px 20px 14px;font-family:inherit;box-shadow:0 24px 60px -24px rgba(0,0,0,.6)}' +
      '.tbg-h{font-size:20px;font-weight:700;line-height:1.25;margin:0 0 8px}' +
      '.tbg-p{font-size:15px;line-height:1.55;opacity:.8;margin:0 0 16px}' +
      '.tbg-b{display:block;width:100%;min-height:48px;border:none;border-radius:12px;background:' + a + ';color:' + bg + ';font:inherit;font-size:16px;font-weight:700;cursor:pointer}' +
      '.tbg-g{display:block;width:100%;min-height:44px;margin-top:6px;border:none;background:transparent;color:' + ink + ';opacity:.7;font:inherit;font-size:15px;cursor:pointer}';
    document.head.appendChild(st);
  }

  function reviewAsk(wins) {
    if (!document.body) return;
    var ov = document.createElement('div'); ov.className = 'tbg-ov'; ov.setAttribute('role', 'dialog');
    ov.innerHTML = '<div class="tbg-card"><p class="tbg-h">Is ' + C.app + ' helping?</p><p class="tbg-p">One honest answer is enough.</p>' +
      '<button class="tbg-b" data-tbg="yes">Yes, it helps</button><button class="tbg-g" data-tbg="no">Not really</button></div>';
    document.body.appendChild(ov);
    track('review_prompt_shown', { wins: wins });
    ov.addEventListener('click', function (e) {
      var t = e.target.getAttribute && e.target.getAttribute('data-tbg');
      if (e.target === ov) { lset('review', 'later'); lset('nextAsk', wins + 10); ov.remove(); return; }
      if (t === 'yes') {
        ov.querySelector('.tbg-card').innerHTML = '<p class="tbg-h">Would you leave a review?</p><p class="tbg-p">30 seconds on Google Play is what keeps a small app like this alive.</p>' +
          '<button class="tbg-b" data-tbg="rate">Leave a review</button><button class="tbg-g" data-tbg="later">Maybe later</button>';
      } else if (t === 'rate') {
        lset('review', 'done'); track('review_link_opened', {});
        window.open('market://details?id=' + C.pkg); ov.remove();
      } else if (t === 'later') {
        var again = ls('review', 'pending') === 'later';
        lset('review', again ? 'never' : 'later'); lset('nextAsk', wins + 10); ov.remove();
      } else if (t === 'no') {
        lset('review', 'never');
        ov.querySelector('.tbg-card').innerHTML = '<p class="tbg-h">What is not working?</p><p class="tbg-p">I read every email and fix things fast.</p>' +
          '<button class="tbg-b" data-tbg="mail">Email the developer</button><button class="tbg-g" data-tbg="skip">Skip</button>';
      } else if (t === 'mail') {
        location.href = 'mailto:support@tigerbrandsglobal.com?subject=' + encodeURIComponent('[' + C.app + '] Something is not working'); ov.remove();
      } else if (t === 'skip') { ov.remove(); }
    });
  }

  function win() {
    var wins = ls('wins', 0) + 1; lset('wins', wins);
    if (C.review === false) return wins;
    var state = ls('review', 'pending');
    if (state === 'done' || state === 'never') return wins;
    var at = state === 'later' ? ls('nextAsk', 999) : (C.askAfterWins || 3);
    if (wins >= at) setTimeout(function () { reviewAsk(wins); }, 900);
    return wins;
  }

  function primary(action, params) {
    var p = params || {}; p.action = action;
    track('primary_action_completed', p);
    return win();
  }

  window.TBG = { track: track, win: win, primary: primary, playUrl: PLAY + C.pkg, events: function () { try { return JSON.parse(localStorage.getItem(EV) || '[]'); } catch (e) { return []; } } };
  if (C.review !== false) { if (document.head) css(); }
  track('app_open', { returning: ls('opened', 0) > 0 ? 1 : 0 });
  lset('opened', ls('opened', 0) + 1);
})();
