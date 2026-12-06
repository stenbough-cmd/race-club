/* Race Club RaceRoom site: shared shell and shared building blocks.
   Draws the top bar (with Back, Forward, Home and the admin log in icon),
   page title row, sub-tabs and bottom bar on
   every page from ONE menu list, so they are identical everywhere.
   Also holds the only builders for tables, cards, tiles and options (RR.*),
   so every list and option on the site looks the same.

   A page tells the shell what it is with attributes on <body>:
     data-rr-main="news|leaderboards|profiles"   which main menu item is active (any other word, such as home, highlights none)
     data-rr-tabs="leaderboards|profile"         which sub-tab set to show (optional)
     data-rr-title="Page title"                  starting page title
     data-rr-crumb="back"                        start with a breadcrumb back to the page the visitor came from (driver.html)
   Sub-tab content lives in <section data-rr-view="tab-id"> inside <main>. */
(function () {
  'use strict';

  /* ---- The one menu list. Change the site menu here and nowhere else. ---- */
  var MENU = [
    { id: 'news', label: 'News', href: 'news.html' },
    { id: 'leaderboards', label: 'League', href: 'leaderboards.html' },
    { id: 'profiles', label: 'Drivers', href: 'drivers.html' }
  ];
  /* The short legal notice shown at the bottom of every page. The full text is on legal.html. */
  /* The site version, shown in the footer of every page. Change it here and nowhere else each time the site is updated. */
  var VERSION = '2.23.3';
  /* The league's Discord invite and admin email. The one place to change them is js/config.js; these are only the fallback. */
  var DISCORD_URL = (window.RC_CONFIG && window.RC_CONFIG.discord) || 'https://discord.gg/UxWgwDwc9U';
  var ADMIN_EMAIL = (window.RC_CONFIG && window.RC_CONFIG.email) || 'admin@raceclubonline.com';
  var LEGAL_SHORT = 'Race Club is an independent community-run sim racing league and is not affiliated with, endorsed by, or sponsored by RaceRoom, KW Studios, RaceRoom Entertainment AG, any racing team, vehicle manufacturer, race circuit, racing series, or trademark owner. All trademarks, logos, team names, liveries, vehicle names, and circuit names are the property of their respective owners and are used for identification and informational purposes only.';
  var TABSETS = {
    leaderboards: [
      ['standings', 'Standings'],
      ['results', 'Race Results'],
      ['laptimes', 'Lap Times'],
      ['schedule', 'Schedule'],
      ['season', 'Season']
    ],
    profile: [
      ['overview', 'Overview'],
      ['history', 'Race History'],
      ['statistics', 'Statistics'],
      ['achievements', 'Achievements'],
      ['boards', 'Leaderboards']
    ],
    /* Public Help: the league rules in short. */
    help: [
      ['league', 'The league'],
      ['conduct', 'Race Conduct'],
      ['points', 'Points'],
      ['penalties', 'Penalties']
    ],
    /* Admin League Management: the rounds (confirm or deny results, cancel a round), what the server posted by itself, and adding a race by hand. */
    league: [
      ['rounds', 'Rounds'],
      ['server', 'Posted by the server'],
      ['upload', 'Upload by hand'],
      ['season', 'Season']
    ],
    /* Admin News Editor: News (the posts you write) and Story writer (every AI story and the notes and photos that shape them). */
    newsed: [
      ['posts', 'News'],
      ['context', 'Story writer']
    ],
    /* Admin Discord: the switches for automatic posts, the channels and webhooks, posting by hand and a custom message, and the latest Discord activity. */
    discord: [
      ['automation', 'Automation'],
      ['channels', 'Channels'],
      ['post', 'Post'],
      ['activity', 'Activity']
    ],
    /* Admin Stewarding: protests to rule on, and drivers who changed car or class. */
    stewarding: [
      ['protests', 'Protests'],
      ['policy', 'Car and class']
    ],
    /* Admin Website Documentation: what every part of the site is and how to change it. */
    options: [
      ['overview', 'Overview'],
      ['pages', 'Pages'],
      ['season', 'Running a season'],
      ['backend', 'Behind the scenes'],
      ['change', 'How to change things'],
      ['database', 'Picture database']
    ],
    /* Admin season wizard: one sub-tab per step. */
    admin: [
      ['season', '1 Season'],
      ['cars', '2 Classes and cars'],
      ['rules', '3 Rules'],
      ['weekend', '4 Weekend format'],
      ['points', '5 Points'],
      ['calendar', '6 Calendar'],
      ['export', '7 Review and export']
    ]
  };

  /* ---- Small helpers ---- */
  /* Every picture on the site starts blank (no broken-picture icon, no alt text) and shows itself only once it has actually loaded. */
  function quiet(img) {
    img.style.visibility = 'hidden';
    img.addEventListener('load', function () { img.style.visibility = ''; });
    return img;
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (tag === 'img') quiet(n);
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) {
      if (arguments[i]) parent.appendChild(arguments[i]);
    }
    return parent;
  }
  function dash(v) { return (v === undefined || v === null || v === '') ? '-' : v; }

  /* ---- Icons: one family (24 box, 1.8 line, round ends). Fixed drawings, never user text. ---- */
  var ICONS = {
    redo: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    up: '<path d="M5 15l7-7 7 7"/>',
    down: '<path d="M5 9l7 7 7-7"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    forward: '<path d="M9 5l7 7-7 7"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    basket: '<path d="M3 9h18l-1.8 10.2a1 1 0 0 1-1 .8H5.8a1 1 0 0 1-1-.8z"/><path d="M8 9l3-5"/><path d="M16 9l-3-5"/><path d="M9 13v3"/><path d="M12 13v3"/><path d="M15 13v3"/>',
    lock: '<rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    login: '<path d="M14 4h6v16h-6"/><path d="M3 12h11"/><path d="M10 8l4 4-4 4"/>',
    portrait: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
    logout: '<path d="M10 4H4v16h6"/><path d="M10 12h11"/><path d="M17 8l4 4-4 4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8"/><path d="M12 17h.01"/>',
    admin: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    protest: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4 2.5 4H5"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3"/><path d="M8 21v-7h8v7"/>',
    create: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/>',
    startover: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5"/><path d="M14 11v5"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/>',
    wizard: '<path d="M4 6h9"/><path d="M19 6h1"/><circle cx="16" cy="6" r="2"/><path d="M4 12h1"/><path d="M11 12h9"/><circle cx="8" cy="12" r="2"/><path d="M4 18h9"/><path d="M19 18h1"/><circle cx="16" cy="18" r="2"/>',
    news: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h7"/><path d="M9 17h7"/>',
    steward: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    members: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4 2 4 5"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 7h6"/>',
    sky0: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5"/><path d="M12 19.5V22"/><path d="M2 12h2.5"/><path d="M19.5 12H22"/><path d="M4.9 4.9l1.8 1.8"/><path d="M17.3 17.3l1.8 1.8"/><path d="M4.9 19.1l1.8-1.8"/><path d="M17.3 6.7l1.8-1.8"/>',
    sky1: '<circle cx="8.5" cy="8.5" r="3"/><path d="M8.5 2v1.6"/><path d="M2 8.5h1.6"/><path d="M3.9 3.9l1.1 1.1"/><path d="M13.1 3.9L12 5"/><path d="M3.9 13.1L5 12"/><path d="M9.5 20h8a3.5 3.5 0 0 0 .3-7A4.8 4.8 0 0 0 9 12.6 3.7 3.7 0 0 0 9.5 20z"/>',
    sky2: '<path d="M5.5 12.5h5a2.8 2.8 0 0 0 .2-5.6A3.8 3.8 0 0 0 4.3 8.8a2.2 2.2 0 0 0 1.2 3.7z"/><path d="M10 20h8.2a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.6 1.4A3 3 0 0 0 10 20z"/>',
    sky3: '<path d="M7 19h10.5a4.3 4.3 0 0 0 .4-8.6A6.2 6.2 0 0 0 6 11.7 3.7 3.7 0 0 0 7 19z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    deny: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6"/><path d="M15 9l-6 6"/>',
    publish: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/><path d="M5 21h14"/>',
    download: '<path d="M12 4v11"/><path d="M6 10l6 6 6-6"/><path d="M5 21h14"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    backup: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    mail: '<rect x="3" y="5" width="18" height="14"/><path d="M3 7l9 6 9-6"/>',
    close: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5h.01"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>'
  };
  function iconSvg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  function setIcon(node, name) { node.innerHTML = iconSvg(name); }

  /* Two-click confirm. The first click turns the button red and sets `text` as its tooltip; a second click
     within 3 seconds runs `action`. After 3 seconds the button goes back to normal. The white border and the tooltip
     show only while the pointer is over the button (css/race-club.css), the red fill stays either way. */
  function disarm(node) {
    clearTimeout(node._rrArm);
    node._rrArm = null;
    node.classList.remove('rr-confirming');
    var was = node._rrWas || {};
    if (was.tip === null || was.tip === undefined) node.removeAttribute('data-rr-tip'); else node.setAttribute('data-rr-tip', was.tip);
    if (was.label !== null && was.label !== undefined) node.setAttribute('aria-label', was.label);
  }
  function armClick(node, text, action) {
    if (node._rrArm) { disarm(node); action(); return; }
    node._rrWas = { tip: node.getAttribute('data-rr-tip'), label: node.getAttribute('aria-label') };
    node.classList.add('rr-confirming');
    node.setAttribute('data-rr-tip', text);
    placeModalTip({ target: node });   /* inside a popup the tooltip is drawn in the window: put it under the button now, because the pointer is already over it and no new hover event comes */
    if (node._rrWas.label !== null) node.setAttribute('aria-label', text);
    node._rrArm = setTimeout(function () { disarm(node); }, 3000);
  }
  /* Square icon button with a tooltip. tip is also what screen readers read. */
  function iconBtn(tag, name, tip) {
    var b = el(tag, 'rr-icon-btn');
    if (tag === 'button') b.type = 'button';
    setIcon(b, name);
    b.setAttribute('data-rr-tip', tip);
    b.setAttribute('aria-label', tip);
    return b;
  }

  /* ---- Admin log in ----
     The session is kept for this browser tab only and ends when the tab is closed, after 6 hours, or on Log out.
     The service address (the Apps Script web app) comes from js/config.js, so an admin types only a name and password.
     Nothing here protects data by itself: every admin request is checked again by the service. */
  var ADMIN_KEY = 'rr-admin';
  function adminLoad() {
    try {
      var a = JSON.parse(sessionStorage.getItem(ADMIN_KEY));
      if (a && a.token && a.until > Date.now()) return a;
    } catch (e) {}
    return null;
  }
  function adminClear() { try { sessionStorage.removeItem(ADMIN_KEY); } catch (e) {} }
  function apiAddress() { return (window.RC_CONFIG && window.RC_CONFIG.service) || ''; }
  function apiGood(url) { return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url); }
  /* While ANY request to the service is waiting (reading or writing the Sheet), every button on the page is disabled and a "Working" note shows at
     the top of the screen, so nobody taps twice and the page never feels frozen. Buttons a page had already disabled stay disabled afterwards, and
     buttons the page draws during the wait are locked too. The X of a popup window always stays usable. */
  var pending = 0, locked = [], lockWatch = null, pill = null, pillTimer = null, workNote = null, workPress = null, workSince = 0;
  var LOCKABLE = 'button:not([disabled]), input[type="button"]:not([disabled]), input[type="submit"]:not([disabled])';
  function lockIn(root) {
    Array.prototype.forEach.call(root.querySelectorAll(LOCKABLE), function (b) {
      if (b.classList.contains('rr-modal-x')) return;
      b.disabled = true; b._rrLocked = true; locked.push(b);
    });
  }
  /* A request that a button press started shows "Working... please wait" in the same place the answer will appear (see RR.message); the page may swap
     it for its own words ("Filing your protest..."). A request nobody pressed a button for (a page loading) uses the note at the top of the screen. */
  function showWorking() {
    if (!lastPress || Date.now() - lastPress.at > 600) return false;
    workPress = lastPress;
    /* The answer to an earlier click is out of date now: it goes, so only the working note shows. */
    Array.prototype.forEach.call(document.querySelectorAll('[data-rr-reply]'), function (o) { var w = o.closest('.rr-notice-row'); (w || o).parentNode.removeChild(w || o); });
    workSince = Date.now();
    workNote = RR.notice('Working... please wait', 'info');
    workNote.setAttribute('data-rr-working', '1');
    workNote.setAttribute('role', 'status');
    return putWorking();
  }
  /* Beside the pressed button; when that button cannot be found there is no good place, so the note is dropped and the top-of-screen note is used. */
  function putWorking() {
    document.body.appendChild(workNote);     /* in the document first, so it can be found and moved beside the button */
    placeMessage(workNote, workPress);
    if (workNote.parentNode === document.body) { document.body.removeChild(workNote); workNote = null; workPress = null; return false; }
    return true;
  }
  function workStart() {
    pending++;
    if (pending > 1) return;
    document.documentElement.classList.add('rr-working');
    var inline = showWorking();
    lockIn(document.body);
    if (window.MutationObserver) {
      lockWatch = new MutationObserver(function (list) {
        /* The page drew again while it waited and the note went with the old drawing: put it back beside the button. */
        if (workNote && workPress && !workNote.isConnected) putWorking();
        list.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType !== 1) return;
          if (n.matches && n.matches(LOCKABLE) && !n.classList.contains('rr-modal-x')) { n.disabled = true; n._rrLocked = true; locked.push(n); }
          else if (n.querySelectorAll) lockIn(n);
        }); });
      });
      lockWatch.observe(document.body, { childList: true, subtree: true });
    }
    clearTimeout(pillTimer);
    if (inline) return;
    pillTimer = setTimeout(function () {
      if (!pending) return;
      if (!pill) { pill = el('div', 'rr-working-pill', 'Working... please wait'); pill.setAttribute('role', 'status'); document.body.appendChild(pill); }
      pill.hidden = false;
    }, 200);
  }
  function workEnd() {
    pending = Math.max(0, pending - 1);
    if (pending) return;
    if (lockWatch) { lockWatch.disconnect(); lockWatch = null; }
    clearTimeout(pillTimer);
    if (pill) pill.hidden = true;
    if (workNote) { if (workNote.parentNode) workNote.parentNode.removeChild(workNote); workNote = null; workPress = null; }
    document.documentElement.classList.remove('rr-working');
    locked.forEach(function (b) { if (b._rrLocked) { b._rrLocked = false; b.disabled = false; } });
    locked = [];
  }
  /* One request to the service. Answers a promise of { ok: true, ... } or { ok: false, error: 'word' }. */
  function apiCall(url, payload) {
    if (!apiGood(url)) return Promise.resolve({ ok: false, error: 'no-address' });
    workStart();
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'unreachable' }; })
      .then(function (res) { workEnd(); return res; });
  }

  /* ---- Build the frame ---- */
  var body = document.body;
  /* The tab icon and the home screen icon, the same on every page. */
  [['icon', 'image/png', '32x32', 'assets/images/favicon-32.png'], ['apple-touch-icon', '', '180x180', 'assets/images/apple-touch-icon.png']].forEach(function (i) {
    if (document.head.querySelector('link[rel="' + i[0] + '"]')) return;
    var l = document.createElement('link');
    l.rel = i[0]; if (i[1]) l.type = i[1]; l.setAttribute('sizes', i[2]); l.href = i[3];
    document.head.appendChild(l);
  });
  /* A page marked data-rr-admin="required" is only for a logged-in admin. */
  if (body.getAttribute('data-rr-admin') === 'required' && !adminLoad()) location.replace('login.html');
  var main = document.querySelector('main');
  var mainId = body.getAttribute('data-rr-main') || 'news';
  var tabs = TABSETS[body.getAttribute('data-rr-tabs')] || [];

  var app = el('div', 'rr-app');
  body.insertBefore(app, body.firstChild);

  var topbar = el('header', 'rr-topbar');
  var logo = el('a', 'rr-logo');
  logo.href = 'index.html';
  logo.setAttribute('aria-label', 'Race Club home');
  var logoImg = el('img', 'rr-logo-img');
  logoImg.src = 'assets/images/rr-RC-title-x.png';
  logoImg.alt = 'Race Club';
  logo.appendChild(logoImg);
  var nav = el('nav', 'rr-nav');
  nav.setAttribute('aria-label', 'Main menu');
  var backBtn = iconBtn('button', 'back', 'Back');
  var forwardBtn = iconBtn('button', 'forward', 'Forward');
  var homeBtn = iconBtn('a', 'home', 'Home');
  homeBtn.href = 'index.html';
  homeBtn.classList.add('rr-icon-solid');
  if (mainId === 'home') homeBtn.setAttribute('aria-current', 'page');
  add(nav, backBtn, forwardBtn, homeBtn);
  MENU.forEach(function (item) {
    var a = el('a', 'rr-nav-item', item.label);
    a.href = item.href;
    if (item.id === mainId) a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  });
  /* One portrait icon button ends the menu row, like Back and Forward. Nothing sits at the top right.
     Logged out it opens the log in page. Logged in it opens the admin hub, where Log out / Admin at the top logs out. */
  var adminBtn = iconBtn('a', 'login', 'Log in');
  adminBtn.href = 'login.html';
  adminBtn.classList.add('rr-tip-end');
  if (mainId === 'admin') adminBtn.setAttribute('aria-current', 'page');
  add(nav, adminBtn);
  add(topbar, logo, nav);
  /* Keep the menu buttons on one row: if the row does not fit beside the logo and icons, send the whole row
     to its own line (the CSS class rr-topbar-stacked). Checked on load and whenever the window changes. */
  function fitTopbar() {
    var portrait = window.matchMedia('(orientation: portrait)').matches;
    nav.style.removeProperty('--rr-nav-px');
    nav.style.removeProperty('--rr-nav-h');
    logoImg.style.width = '';
    topbar.classList.remove('rr-topbar-stacked');
    if (!portrait && nav.getBoundingClientRect().left < logo.getBoundingClientRect().right + 24) topbar.classList.add('rr-topbar-stacked');
    if (!portrait && !topbar.classList.contains('rr-topbar-stacked')) return;
    /* The menu row is on its own line. When it is wider than the window, every button gets less padding left and right and the same amount less
       above and below (height = 2 x side padding + 2), so the buttons keep their proportions instead of turning tall and thin. At the
       normal 16px the height is the usual 34px. Below 10px the row scrolls sideways instead. */
    for (var p = 16; p > 10 && nav.scrollWidth > nav.clientWidth + 1; p--) {
      nav.style.setProperty('--rr-nav-px', (p - 1) + 'px');
      nav.style.setProperty('--rr-nav-h', (2 * (p - 1) + 2) + 'px');
    }
    /* Portrait: the Race Club graphic is as wide as the menu buttons under it (first button to last), so it stays one steady size. */
    if (portrait && nav.firstElementChild) {
      var first = nav.firstElementChild, last = nav.lastElementChild;
      var w = last.offsetLeft + last.offsetWidth - first.offsetLeft;
      logoImg.style.width = w > 0 ? Math.min(w, logo.clientWidth || w) + 'px' : '';
    }
  }
  window.addEventListener('resize', fitTopbar);
  window.addEventListener('load', fitTopbar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTopbar);

  /* publicCrumb([['Home', 'index.html'], ['News', 'news.html'], ['Story']]) is the breadcrumb row: every part with a link is a link, the last part is the page you are on. */
  function publicCrumb(parts) {
    var nav = el('nav', 'rr-crumb');
    nav.setAttribute('aria-label', 'Breadcrumb');
    parts.forEach(function (part, i) {
      if (i) nav.appendChild(el('span', 'rr-crumb-sep', '/'));
      if (part[1] && i < parts.length - 1) { var a = el('a', 'rr-crumb-link', part[0]); a.href = part[1]; nav.appendChild(a); }
      else nav.appendChild(el('span', 'rr-crumb-here', part[0]));
    });
    return nav;
  }
  var head = el('div', 'rr-page-head');
  var title = el('h1', 'rr-page-title', body.getAttribute('data-rr-title') || '');
  var tools = el('div', 'rr-head-tools');
  /* Every admin page except the Admin hub itself starts with a breadcrumb: Admin / This page. "Admin" goes back to the hub. */
  var titleBox = title;
  var isHub = body.getAttribute('data-rr-page') === 'admin-hub';
  if (body.getAttribute('data-rr-main') === 'admin' && !isHub) {
    var crumb = el('nav', 'rr-crumb'), crumbBack = el('a', 'rr-crumb-link', 'Admin');
    crumb.setAttribute('aria-label', 'Breadcrumb');
    crumbBack.href = 'admin.html';
    add(crumb, crumbBack, el('span', 'rr-crumb-sep', '/'), el('span', 'rr-crumb-here', body.getAttribute('data-rr-title') || ''));
    titleBox = add(el('div', 'rr-title-box'), crumb, title);
  } else if (body.getAttribute('data-rr-crumb') === 'back') {
    /* A page reached from other pages (a driver's profile) starts with a breadcrumb back to the page the visitor just came from: Drivers / Driver profile.
       The page before comes from the browser (the referrer, same site only); with none, it goes to the Drivers list. */
    var PAGE_NAMES = { 'index.html': 'Home', 'news.html': 'News', 'story.html': 'News', 'leaderboards.html': 'League', 'drivers.html': 'Drivers', 'driver.html': 'Drivers',
      'about.html': 'About', 'help.html': 'Help', 'legal.html': 'Legal', 'protest.html': 'Protest', 'members.html': 'Members' };
    var backHref = 'drivers.html', backName = 'Drivers';
    try {
      var ref = new URL(document.referrer);
      var refFile = ref.pathname.split('/').pop() || 'index.html';
      if (ref.origin === location.origin && PAGE_NAMES[refFile]) {
        backHref = refFile + ref.search + ref.hash; backName = PAGE_NAMES[refFile];
        if (refFile === 'driver.html') backName = 'Driver profile';
      }
    } catch (e) {}
    titleBox = add(el('div', 'rr-title-box'), publicCrumb([['Home', 'index.html'], [backName, backHref], ['Driver profile']]), title);
  } else if (isHub) {
    /* The admin hub starts with Log out / Admin. Log out is the only way to log out, and it takes two clicks. */
    var hubCrumb = el('nav', 'rr-crumb'), outBtn = el('button', 'rr-crumb-link rr-crumb-btn', 'Log out');
    outBtn.type = 'button';
    hubCrumb.setAttribute('aria-label', 'Breadcrumb');
    outBtn.addEventListener('click', function () { armClick(outBtn, 'Confirm log out', logOut); });
    add(hubCrumb, outBtn, el('span', 'rr-crumb-sep', '/'), el('span', 'rr-crumb-here', 'Admin'));
    titleBox = add(el('div', 'rr-title-box'), hubCrumb, title);
  } else if (body.getAttribute('data-rr-main') !== 'admin') {
    /* Every public page starts with a breadcrumb: Home / This page. The home page shows just Home. A story is Home / News / Story. */
    var pageName = body.getAttribute('data-rr-title') || '', pageId = body.getAttribute('data-rr-page');
    var parts = pageId === 'home' ? [['Home']] : pageId === 'story' ? [['Home', 'index.html'], ['News', 'news.html'], ['Story']] : [['Home', 'index.html'], [pageName]];
    titleBox = add(el('div', 'rr-title-box'), publicCrumb(parts), title);
  }
  add(head, titleBox, tools);

  var subtabs = el('nav', 'rr-subtabs');
  subtabs.setAttribute('aria-label', 'Sections');
  tabs.forEach(function (t) {
    var a = el('a', 'rr-subtab', t[1]);
    a.href = '#' + t[0];
    a.setAttribute('data-rr-tab', t[0]);
    subtabs.appendChild(a);
  });
  if (!tabs.length) subtabs.hidden = true;

  /* Bottom bar: the legal notice at the left (the same on every page) and the previous / next sub-tab links at the right. */
  var bottom = el('footer', 'rr-bottombar');
  var legal = el('div', 'rr-legal');
  legal.appendChild(el('span', 'rr-legal-text', LEGAL_SHORT));
  /* The links sit centered under the legal notice, separated by dots, above the version number. */
  var legalLinks = el('div', 'rr-legal-links');
  [['Legal Disclaimer', 'legal.html', false], ['Join our Discord', DISCORD_URL, true],
   ['About Race Club', 'about.html', false], ['Contact', 'mailto:' + ADMIN_EMAIL, false]].forEach(function (l, i) {
    if (i) legalLinks.appendChild(el('span', 'rr-legal-dot', '\u00B7'));
    var a = el('a', 'rr-legal-link', l[0]);
    a.href = l[1];
    if (l[2]) { a.target = '_blank'; a.rel = 'noopener'; }
    legalLinks.appendChild(a);
  });
  legal.appendChild(legalLinks);
  add(bottom, legal, el('div', 'rr-version', 'Version ' + VERSION));

  /* Previous / next links that sit just above the footer line. Only the Leaderboards sub-tabs and a news story
     use them (see setSteps); everywhere else the row is empty and not shown. */
  var steps = el('div', 'rr-steps');
  steps.setAttribute('aria-label', 'Previous and next');

  /* The page content and the footer scroll together inside one scroll area, so the footer line moves with the page.
     On a short page the footer still rests at the bottom of the window. */
  var scroller = el('div', 'rr-scroll');
  var foot = el('div', 'rr-foot');
  add(foot, steps, bottom);
  main.classList.add('rr-content');
  add(scroller, main, foot);
  add(app, topbar, head, subtabs, scroller);

  /* ---- Back / Forward: steps through the places visited on this site, in this browser tab ---- */
  var NAV_KEY = 'rc-nav';   /* renamed when the pages were renamed, so old page names are forgotten */
  function navLoad() {
    var raw = '';
    try { raw = sessionStorage.getItem(NAV_KEY) || ''; } catch (e) {}
    if (!raw && String(window.name).indexOf(NAV_KEY + ':') === 0) raw = window.name.slice(NAV_KEY.length + 1);
    try { var v = JSON.parse(raw); if (v && v.list && v.list.length) return v; } catch (e) {}
    return { list: [], at: -1 };
  }
  function navSave(v) {
    var raw = JSON.stringify(v);
    try { sessionStorage.setItem(NAV_KEY, raw); } catch (e) {}
    try { window.name = NAV_KEY + ':' + raw; } catch (e) {}
  }
  function navHere() {
    var file = location.pathname.split('/').pop() || 'index.html';
    var hash = location.hash;
    if (tabs.length) hash = '#' + tabs[currentTab()][0];
    else if (hash === '#' || hash === '#page-1') hash = '';
    return file + location.search + hash;
  }
  function navButtons(v) {
    backBtn.setAttribute('aria-disabled', v.at > 0 ? 'false' : 'true');
    forwardBtn.setAttribute('aria-disabled', v.at < v.list.length - 1 ? 'false' : 'true');
  }
  var navFirstRecord = true;
  function navRecord() {
    var v = navLoad(), here = navHere();
    var viaOurButtons = v.pending === here;   /* our Back or Forward just brought us here */
    delete v.pending;
    /* The browser's own back/forward buttons (only knowable when the page itself loaded that way). */
    var browserStep = false;
    if (navFirstRecord) {
      try { browserStep = performance.getEntriesByType('navigation')[0].type === 'back_forward'; } catch (e) {}
    }
    navFirstRecord = false;
    if (viaOurButtons || v.list[v.at] === here) { /* already at this spot in the list: nothing to add */ }
    else if (browserStep && v.list[v.at - 1] === here) v.at--;
    else if (browserStep && v.list[v.at + 1] === here) v.at++;
    else {
      /* Any link, tab, pill or the Home button: a new step, even if we have been here before. */
      v.list = v.list.slice(0, v.at + 1);
      v.list.push(here);
      if (v.list.length > 50) v.list.shift();
      v.at = v.list.length - 1;
    }
    navSave(v);
    navButtons(v);
  }
  function navGo(step) {
    var v = navLoad(), target = v.list[v.at + step];
    if (!target) return;
    v.at += step;
    v.pending = target;
    navSave(v);
    navButtons(v);
    location.href = target;
  }
  backBtn.addEventListener('click', function () { navGo(-1); });
  forwardBtn.addEventListener('click', function () { navGo(1); });

  /* ---- Sub-tab switching (no page reload, address keeps the tab) ---- */
  function currentTab() {
    var want = (location.hash || '').replace('#', '');
    for (var i = 0; i < tabs.length; i++) if (tabs[i][0] === want) return i;
    return 0;
  }
  function step(label, href, key) {
    var a = el('a', 'rr-step');
    a.href = href;
    add(a, el('span', 'rr-step-key', key), el('span', '', label));
    return a;
  }
  /* prev / next are { label, href } or null. */
  function setSteps(prev, next) {
    steps.textContent = '';
    if (prev) steps.appendChild(step(prev.label, prev.href, '\u2039'));
    if (next) steps.appendChild(step(next.label, next.href, '\u203A'));
  }
  var shownTab = null;
  function showTab() {
    if (!tabs.length) return;   /* no sub-tabs here (News, a post, the driver list) */
    var i = currentTab(), id = tabs[i][0];
    Array.prototype.forEach.call(main.querySelectorAll('[data-rr-view]'), function (v) {
      v.hidden = v.getAttribute('data-rr-view') !== id;
    });
    Array.prototype.forEach.call(subtabs.children, function (a) {
      if (a.getAttribute('data-rr-tab') === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call(tools.children, function (t) {
      var only = t.getAttribute('data-rr-for');
      t.hidden = !!only && only !== id;
    });
    /* Previous / next sub-tab links: the Leaderboards page only. */
    if (body.getAttribute('data-rr-tabs') === 'leaderboards') {
      setSteps(
        tabs[i - 1] && { label: tabs[i - 1][1], href: '#' + tabs[i - 1][0] },
        tabs[i + 1] && { label: tabs[i + 1][1], href: '#' + tabs[i + 1][0] }
      );
    }
    /* Go to the top only when a different sub-tab opens. Redrawing the one already open (opening a
       class in the wizard, adding a round) must leave the page exactly where the reader is. */
    if (id !== shownTab) scroller.scrollTop = 0;
    shownTab = id;
  }
  window.addEventListener('hashchange', function () { showTab(); navRecord(); });

  /* ================= Shared builders (the only way to make these parts) ================= */
  var RR = {};
  RR.discord = DISCORD_URL; RR.email = ADMIN_EMAIL;
  RR.el = el;
  RR.add = add;
  RR.refresh = showTab;
  RR.setTitle = function (text) { title.textContent = text; document.title = text + ' | Race Club'; };
  RR.view = function (id) { return main.querySelector('[data-rr-view="' + id + '"]') || main; };
  RR.param = function (name) { return new URLSearchParams(location.search).get(name); };

  /* Logged out the button shows the log in icon (Log in). Logged in it shows the portrait icon (Admin). */
  RR.setAdmin = function (signedIn) {
    adminBtn.href = signedIn ? 'admin.html' : 'login.html';
    setIcon(adminBtn, signedIn ? 'portrait' : 'login');
    adminBtn.setAttribute('data-rr-tip', signedIn ? 'Admin' : 'Log in');
    adminBtn.setAttribute('aria-label', signedIn ? 'Admin' : 'Log in');
  };
  RR.setAdmin(!!adminLoad());
  function logOut() {
    var a = adminLoad();
    adminClear();
    if (!a) { location.href = 'index.html'; return; }
    apiCall(apiAddress(), { action: 'logout', token: a.token }).then(function () { location.href = 'index.html'; });
  }

  /* The logged-in admin ({ name }) or null. */
  RR.admin = function () { var a = adminLoad(); return a ? { name: a.name } : null; };
  /* Log in. Answers a promise of { ok: true } or { ok: false, error }. */
  RR.signIn = function (name, password) {
    return apiCall(apiAddress(), { action: 'login', name: name, password: password }).then(function (res) {
      if (!res || !res.ok) return res || { ok: false, error: 'unreachable' };
      try {
        sessionStorage.setItem(ADMIN_KEY, JSON.stringify({ name: res.name, token: res.token, until: Date.now() + res.seconds * 1000 }));
      } catch (e) { return { ok: false, error: 'storage' }; }
      return { ok: true };
    });
  };
  /* An admin request to the service, for example RR.api('listSeasons'). If the session has ended,
     the browser is sent to the log in page. */
  RR.api = function (action, data) {
    var a = adminLoad(), payload = { action: action, token: a ? a.token : '' };
    Object.keys(data || {}).forEach(function (k) { payload[k] = data[k]; });
    return apiCall(apiAddress(), payload).then(function (res) {
      if (res && res.error === 'signed-out') { adminClear(); location.href = 'login.html'; }
      return res;
    });
  };

  /* A request to the service that needs no admin session (the service decides with its own key, for example the round password).
     Answers a promise of { ok: true, ... } or { ok: false, error: 'word' }. */
  RR.post = function (action, data) {
    var payload = { action: action };
    Object.keys(data || {}).forEach(function (k) { payload[k] = data[k]; });
    return apiCall(apiAddress(), payload);
  };

  /* Give any button or link the standard tooltip. */
  RR.tip = function (node, text) { node.setAttribute('data-rr-tip', text); return node; };
  /* Tooltips inside a popup are drawn in the window, so the popup never cuts them off (see .rr-modal-body in the CSS). This puts one on the screen:
     centered under the control, kept inside the window, and opened above the control when there is no room below. */
  function placeModalTip(e) {
    var n = e.target && e.target.closest ? e.target.closest('[data-rr-tip]') : null;
    if (!n || !n.closest('.rr-modal-body')) return;
    var r = n.getBoundingClientRect(), text = n.getAttribute('data-rr-tip') || '';
    var half = Math.round(text.length * 7.4 / 2 + 12), height = 24, gap = 8;
    var x = Math.max(half + 4, Math.min(window.innerWidth - half - 4, r.left + r.width / 2));
    var up = r.bottom + gap + height > window.innerHeight - 4;
    n.classList.toggle('rr-tip-up', up);
    n.style.setProperty('--rr-tip-x', Math.round(x) + 'px');
    n.style.setProperty('--rr-tip-top', Math.round(up ? r.top - gap - height : r.bottom + gap) + 'px');
    n.style.setProperty('--rr-tip-arrow', Math.round(up ? r.top - gap : r.bottom + 2) + 'px');
  }
  document.addEventListener('mouseover', placeModalTip, true);
  document.addEventListener('focusin', placeModalTip, true);

  /* Let a page's content fill the whole content area (used so a paged block keeps one height). */
  RR.version = VERSION;
  /* RR.icon('trophy') is the small picture used on buttons and the admin tool buttons. */
  RR.icon = function (name) { var s = el('span', 'rr-icon'); setIcon(s, name); return s; };
  RR.scrollTop = function () { scroller.scrollTop = 0; };
  RR.fillContent = function () { main.classList.add('rr-content-fill'); };

  /* Page pills. Returns the row to place right under the paged block. count pages, current is 1-based.
     Hidden when there is only one page. */
  RR.pager = function (count, current, onPick) {
    var pager = el('nav', 'rr-pager');
    pager.setAttribute('aria-label', 'Pages');
    pager.hidden = count < 2;
    for (var n = 1; n <= count; n++) (function (n) {
      var b = el('button', 'rr-pill');
      b.type = 'button';
      b.setAttribute('aria-label', 'Page ' + n);
      if (n === current) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', function () { onPick(n); });
      pager.appendChild(b);
    })(n);
    return pager;
  };

  /* Put an option control in the page title row. viewId (optional) shows it on one sub-tab only. */
  RR.headTool = function (node, viewId) {
    if (viewId) node.setAttribute('data-rr-for', viewId);
    tools.appendChild(node);
    return node;
  };

  /* Formats used everywhere */
  RR.pos = function (n) { return n ? 'P' + n : '-'; };
  RR.lap = function (ms) {
    if (!ms) return '-';
    var m = Math.floor(ms / 60000), s = (ms % 60000) / 1000;
    return m + 'm ' + (s < 10 ? '0' : '') + s.toFixed(3) + 's';
  };
  /* A whole race time: 23m 41.250s, or 1h 05m 02.500s for a long race */
  RR.raceTime = function (ms) {
    if (!ms) return '-';
    var h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = (ms % 60000) / 1000;
    var secText = (sec < 10 ? '0' : '') + sec.toFixed(3) + 's';
    return h ? h + 'h ' + (m < 10 ? '0' : '') + m + 'm ' + secText : m + 'm ' + secText;
  };
  RR.gap = function (ms) { return ms ? '+' + (ms / 1000).toFixed(3) : '-'; };
  RR.num = function (n) { return Number(n).toLocaleString('en-US'); };

  RR.heading = function (text) { return el('h2', 'rr-heading', text); };
  RR.label = function (text) { return el('div', 'rr-label', text); };
  /* RR.sky([2, 0]): the weather icons for the amount of cloud, in the order the sky passes through them (0 clear, 1 few clouds, 2 scattered clouds, 3 overcast). */
  var SKY_NAMES = ['Clear', 'Few clouds', 'Scattered clouds', 'Overcast'];
  RR.skyName = function (code) { return SKY_NAMES[Number(code)] || ''; };
  RR.sky = function (codes) {
    var box = el('span', 'rr-sky'), list = (codes || []).filter(function (c) { return SKY_NAMES[Number(c)]; });
    if (!list.length) { box.textContent = '-'; return box; }
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', list.map(RR.skyName).join(', then '));
    list.forEach(function (c, i) {
      var one = el('span', 'rr-sky-icon'); setIcon(one, 'sky' + Number(c)); one.title = RR.skyName(c);
      if (i) { var go = el('span', 'rr-sky-next'); setIcon(go, 'forward'); box.appendChild(go); }
      box.appendChild(one);
    });
    return box;
  };
  RR.tag = function (text, outline, kind) { return el('span', outline ? 'rr-tag-outline' : 'rr-tag' + (kind === 'news' ? ' rr-tag-news' : ''), text); };   /* kind 'news': the gray tag of a Race Club News post, so it is told apart from the red Season story tag */
  /* A picture as the background of a tile or banner. No picture, or one that does not load: the dark Race Club panel (rr-art-dark), never an empty box. */
  RR.backdrop = function (node, src) {
    function art() { node.style.backgroundImage = ''; node.classList.add('rr-has-photo', 'rr-art-dark'); }
    if (!src) { art(); return node; }
    node.classList.add('rr-has-photo'); node.style.backgroundImage = 'url("' + src + '")';
    var probe = new Image(); probe.onerror = art; probe.src = src;
    return node;
  };
  /* Written text, drawn without HTML: **bold**, *italic*, __underline__ and links inside a line.
     A link is [text](where). Where is a page of this site (leaderboards.html, leaderboards.html#season), mailto:name@example.com,
     discord (the league's Discord invite) or email (the league admin's address). Every link is the same underlined text (class rr-textlink).
     Used by the news stories, the News Editor preview, the Help page and the notices. linksOnly keeps ** * __ as they are and only turns links into links. */
  RR.inline = function (node, text, linksOnly) {
    var re = /\*\*(.+?)\*\*|__(.+?)__|\*(\S(?:.*?\S)?)\*|\[([^\]]+)\]\((mailto:[^)\s]+|[a-z0-9-]+\.html(?:#[a-z0-9-]+)?|discord|email)\)/g, at = 0, m, s = String(text);
    if (linksOnly) re = /\[([^\]]+)\]\((mailto:[^)\s]+|[a-z0-9-]+\.html(?:#[a-z0-9-]+)?|discord|email)\)/g;
    while ((m = re.exec(s))) {
      if (m.index > at) node.appendChild(document.createTextNode(s.slice(at, m.index)));
      var label = linksOnly ? m[1] : m[4], where = linksOnly ? m[2] : m[5];
      if (!linksOnly && m[1] !== undefined) node.appendChild(RR.inline(el('strong'), m[1]));
      else if (!linksOnly && m[2] !== undefined) node.appendChild(RR.inline(el('u'), m[2]));
      else if (!linksOnly && m[3] !== undefined) node.appendChild(RR.inline(el('em'), m[3]));
      else if (where === 'discord' || where === 'email' || /^[a-z0-9-]+\.html/.test(where) || /^mailto:[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(where)) {
        var a = el('a', 'rr-textlink', label);
        a.href = where === 'discord' ? RR.discord : where === 'email' ? 'mailto:' + RR.email : where;
        if (where === 'discord') { a.target = '_blank'; a.rel = 'noopener'; }
        node.appendChild(a);
      }
      else node.appendChild(document.createTextNode(m[0]));
      at = m.index + m[0].length;
    }
    if (at < s.length) node.appendChild(document.createTextNode(s.slice(at)));
    return node;
  };
  /* One block of a written story (blocks are separated by a blank line): "## " heading, "> " quote, "![caption](https://...)" picture, else a paragraph. */
  RR.richBlock = function (text) {
    var m;
    if (/^## /.test(text)) return el('h2', 'rr-article-sub', text.slice(3));
    if (/^> /.test(text)) return RR.inline(el('blockquote', 'rr-quote'), text.replace(/^> ?/gm, ' ').trim());
    if ((m = /^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)$/.exec(text))) {
      var fig = el('figure', 'rr-figure rr-figure-wide'), img = el('img');
      img.src = m[2]; img.alt = m[1]; img.loading = 'lazy';
      fig.appendChild(img);
      if (m[1]) fig.appendChild(el('figcaption', '', m[1]));
      return fig;
    }
    return RR.inline(el('p'), text);
  };
  RR.empty = function (text) { return RR.inline(el('p', 'rr-empty'), text, true); };   /* [text](page.html) is a link */

  /* A popup window for editing something on its own (Add context, Edit story). It sits in the centre of the screen over a dim cover, the page behind
     cannot scroll, and it closes with the X in its corner or the Esc key (not by clicking outside, so a half-written edit is never lost by accident).
     RR.modal(title, onClose) returns { body, setTitle, close }: put the content in body. Only one popup is open at a time; opening another replaces it.
     onClose runs once when it closes by any route. */
  var openModal = null;
  RR.modal = function (title, onClose, isDirty) {
    if (openModal) openModal.close(true);
    var cover = el('div', 'rr-modal-cover'), win = el('div', 'rr-modal'), head = el('div', 'rr-modal-head'), h = el('h2', 'rr-modal-title', title || '');
    var x = el('button', 'rr-modal-x'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.appendChild(RR.icon('close'));
    var body = el('div', 'rr-modal-body'), closed = false;
    win.setAttribute('role', 'dialog'); win.setAttribute('aria-modal', 'true'); win.setAttribute('aria-label', title || 'Window');
    /* isDirty (optional) says whether the popup holds changes that are not saved. Then the X, and the Esc key, take two clicks: the first turns the X red and says so. */
    function leave() { if (isDirty && isDirty()) armClick(x, 'Changes have not been saved. Click again to close', function () { api.close(); }); else api.close(); }
    function key(e) { if (e.key === 'Escape') leave(); }
    var api = {
      body: body,
      setTitle: function (t) { h.textContent = t; win.setAttribute('aria-label', t); },
      close: function (silent) {
        if (closed) return; closed = true;
        document.removeEventListener('keydown', key);
        if (cover.parentNode) cover.parentNode.removeChild(cover);
        document.documentElement.classList.remove('rr-scroll-lock');
        if (openModal === api) openModal = null;
        if (!silent && onClose) onClose();
      }
    };
    x.classList.add('rr-tip-end');
    x.addEventListener('click', leave);
    document.addEventListener('keydown', key);
    add(head, h, x); add(win, head, body); cover.appendChild(win);
    document.body.appendChild(cover);
    document.documentElement.classList.add('rr-scroll-lock');
    openModal = api;
    x.focus();
    return api;
  };

  /* Two-line cell: main line + small second line */
  RR.cell = function (mainText, subText) {
    var w = el('span');
    var main = el('span', 'rr-cell-main');
    if (mainText && mainText.nodeType) main.appendChild(mainText); else main.textContent = dash(mainText);
    add(w, main, subText ? el('span', 'rr-cell-sub', subText) : null);
    return w;
  };

  /* Table. cols: [{key, label, num, sorted, sort, desc}]  rows: [{cells:{key: text|Node}, href, me, sort:{key: value}}]
     A column with sort:true can be clicked to sort the rows by it (click again to reverse). The column marked sorted:true is the one
     the rows already come in (shown red with an arrow). desc:true on a column means its first click sorts high to low.
     A row's sort value for a column is row.sort[key] (a number, a word, or null for "nothing", which always goes last);
     when it is missing the text of the cell is used. */
  function sortValue(row, key, td) {
    var v = row.sort && row.sort[key];
    if (v === undefined) {
      var t = (td.textContent || '').trim().replace(/[,+%]/g, '');
      v = (t === '' || t === '-') ? null : (/^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t.toLowerCase());
    }
    return (v === '' || (typeof v === 'number' && isNaN(v))) ? null : v;
  }
  function sortCompare(a, b) {
    if (a === null || b === null) return a === b ? 0 : (a === null ? 1 : -1);
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'number') return -1;
    if (typeof b === 'number') return 1;
    return String(a).localeCompare(String(b));
  }
  RR.table = function (cols, rows, emptyText) {
    if (!rows.length) return RR.empty(emptyText || 'Nothing here yet.');
    var wrap = el('div', 'rr-table-wrap'), table = el('table', 'rr-table');
    var thead = el('thead'), trh = el('tr'), ths = {}, state = { key: null, dir: 1 };
    cols.forEach(function (c) {
      var th = el('th', (c.num ? 'rr-num ' : '') + (c.sorted ? 'rr-sorted' : '') + (c.sort ? ' rr-sortable' : '') + (c.sorted && c.desc ? ' rr-desc' : ''), c.label);
      if (c.sort) {
        th.tabIndex = 0;
        th.setAttribute('role', 'button');
        th.setAttribute('aria-sort', c.sorted ? (c.desc ? 'descending' : 'ascending') : 'none');
        ths[c.key] = th;
        if (c.sorted) { state.key = c.key; state.dir = c.desc ? -1 : 1; }
      }
      trh.appendChild(th);
    });
    thead.appendChild(trh);
    var tbody = el('tbody'), made = [];
    rows.forEach(function (r, ri) {
      var tr = el('tr', (r.href ? 'rr-row-link ' : '') + (r.me ? 'rr-row-me' : ''));
      cols.forEach(function (c, i) {
        var td = el('td', c.num ? 'rr-num' : ''), v = r.cells[c.key];
        if (v && v.nodeType) td.appendChild(v); else td.textContent = dash(v);
        if (r.href && i === (r.linkCol || 0)) {
          var a = el('a', 'rr-link');
          a.href = r.href;
          while (td.firstChild) a.appendChild(td.firstChild);
          td.appendChild(a);
        }
        tr.appendChild(td);
      });
      if (r.href) tr.addEventListener('click', function (e) {
        if (!e.target.closest('a')) location.href = r.href;
      });
      tbody.appendChild(tr);
      made.push({ tr: tr, row: r, at: ri });
    });
    function sortBy(key) {
      var col = cols.filter(function (c) { return c.key === key; })[0], index = cols.indexOf(col);
      if (state.key === key) state.dir = -state.dir; else { state.key = key; state.dir = col.desc ? -1 : 1; }
      made.forEach(function (m) { m.v = sortValue(m.row, key, m.tr.children[index]); });
      made.sort(function (a, b) {
        if (a.v === null || b.v === null) return sortCompare(a.v, b.v) || a.at - b.at;
        return sortCompare(a.v, b.v) * state.dir || a.at - b.at;
      });
      made.forEach(function (m) { tbody.appendChild(m.tr); });
      Object.keys(ths).forEach(function (k) {
        var on = k === key;
        ths[k].classList.toggle('rr-sorted', on);
        ths[k].classList.toggle('rr-desc', on && state.dir < 0);
        ths[k].setAttribute('aria-sort', on ? (state.dir < 0 ? 'descending' : 'ascending') : 'none');
      });
    }
    Object.keys(ths).forEach(function (k) {
      ths[k].addEventListener('click', function () { sortBy(k); });
      ths[k].addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sortBy(k); } });
    });
    add(table, thead, tbody);
    wrap.appendChild(table);
    return wrap;
  };

  /* Stat tile */
  RR.stat = function (label, value, note) {
    return add(el('div', 'rr-stat'), RR.label(label), el('div', 'rr-stat-value', dash(value)),
      note ? el('div', 'rr-note', note) : null);
  };
  RR.statRow = function (tiles, compact) {
    var row = el('div', 'rr-row-stats' + (compact ? ' rr-row-stats-compact' : ''));
    tiles.forEach(function (t) { row.appendChild(t); });
    /* A tile marked wide (RR.wide(tile)) holds a driver's name, which needs the most room: the row gives it a bigger share and the other tiles share the rest. */
    if (tiles.some(function (t) { return t && t.classList && t.classList.contains('rr-stat-wide'); })) row.classList.add('rr-row-stats-wide');
    return row;
  };
  RR.wide = function (tile) { tile.classList.add('rr-stat-wide'); return tile; };

  /* Label and value */
  RR.kv = function (label, value, inRow) {
    var v = el('div', 'rr-kv-value');
    if (value && value.nodeType) v.appendChild(value); else v.textContent = dash(value);
    return add(el('div', 'rr-kv' + (inRow ? ' rr-kv-row' : '')), RR.label(label), v);
  };
  /* A driver's name used as a value outside a table (the same capitals as the names in the tables, which come from RR.cell or RR.nameWithFlag).
     One rule for the whole site: a driver's name is always drawn by RR.cell, RR.nameWithFlag or RR.nameText, never as plain text. */
  RR.nameText = function (name) { return el('span', 'rr-name-text', dash(name)); };

  /* Card. status: {earned:'15.11.2026'} | {progress:[2,10]} | {notYet:true} */
  RR.card = function (o) {
    var c = el(o.href ? 'a' : 'div', 'rr-card' + (o.href ? ' rr-block-link' : ''));
    if (o.href) c.href = o.href;
    c.appendChild(el('h3', 'rr-card-title', o.title));
    var s = o.status || {};
    if (s.earned) {
      c.classList.add('rr-card-earned');
      var trophy = el('span', 'rr-card-trophy');
      trophy.innerHTML = iconSvg('trophy');
      trophy.setAttribute('role', 'img');
      trophy.setAttribute('aria-label', 'Earned');
      c.appendChild(trophy);
      c.appendChild(RR.label('Earned ' + s.earned));
    }
    else if (s.progress) {
      c.appendChild(RR.label(RR.num(s.progress[0]) + ' / ' + RR.num(s.progress[1])));
    } else if (s.notYet) c.appendChild(RR.tag('Not yet', true));
    if (o.desc) c.appendChild(el('p', 'rr-body', o.desc));
    if (s.progress) {
      var bar = el('div', 'rr-progress'), fill = el('div', 'rr-progress-fill');
      fill.style.width = Math.min(100, s.progress[0] / s.progress[1] * 100) + '%';
      bar.appendChild(fill);
      c.appendChild(bar);
    }
    return c;
  };

  /* Promo tile (a big block that is a link, so it gets a border on hover).
     Without an href it is a placeholder for something not built yet: no link, no button, and a NOT YET tag. */
  RR.promo = function (o) {
    var soon = !o.href;
    var a = el(soon ? 'div' : 'a', 'rr-promo' + (soon ? ' rr-promo-soon' : ' rr-block-link') + (o.feature ? ' rr-promo-feature' : '') + (o.tech ? ' rr-promo-tech' : ''));   /* o.tech: a light panel drawn with CSS shapes, no picture */
    if (!soon) a.href = o.href;
    if (o.photo || o.art) RR.backdrop(a, o.photo || '');   /* o.art: a tile that should always have a picture; with none it gets the dark panel */
    /* The eyebrow, title and description are one block, so the title always sits right above the description;
       the button is beside the block at the bottom. A tile with a button and a tile without one are then spaced the same. */
    /* A red tag (or the NOT YET tag) sits just above the title, with the date beside it when there is one. */
    var tags = soon || o.tag ? add(el('div', 'rr-promo-tags'), soon ? RR.tag('Not yet', true) : RR.tag(o.tag, false, o.tagKind), o.meta ? el('span', 'rr-label', o.meta) : null) : null;
    var text = add(el('div', 'rr-promo-text'), o.icon ? add(el('div', 'rr-promo-icon'), RR.icon(o.icon)) : null, o.eyebrow ? el('div', 'rr-label rr-red', o.eyebrow) : null, tags, !tags && o.meta ? el('div', 'rr-label', o.meta) : null,
      el('h3', 'rr-tile-title', o.title), el('p', 'rr-body', o.desc || ''));
    a.appendChild(add(el('div', 'rr-promo-foot'), text, soon ? null : el('span', 'rr-btn', o.button || 'Read')));
    return a;
  };


  /* ---- Flags: a driver's country name (as the league writes it) to the flag picture in assets/flags/ ---- */
  var COUNTRY_CODES = {"united states":"us","united states of america":"us","usa":"us","canada":"ca","mexico":"mx","germany":"de","united kingdom":"gb","great britain":"gb","uk":"gb","england":"gb","scotland":"gb","wales":"gb","northern ireland":"gb","france":"fr","italy":"it","spain":"es","portugal":"pt","netherlands":"nl","the netherlands":"nl","belgium":"be","luxembourg":"lu","switzerland":"ch","austria":"at","sweden":"se","norway":"no","denmark":"dk","finland":"fi","iceland":"is","ireland":"ie","poland":"pl","czech republic":"cz","czechia":"cz","slovakia":"sk","hungary":"hu","romania":"ro","bulgaria":"bg","greece":"gr","turkey":"tr","croatia":"hr","serbia":"rs","slovenia":"si","bosnia and herzegovina":"ba","montenegro":"me","north macedonia":"mk","albania":"al","estonia":"ee","latvia":"lv","lithuania":"lt","ukraine":"ua","belarus":"by","russia":"ru","moldova":"md","cyprus":"cy","malta":"mt","monaco":"mc","andorra":"ad","liechtenstein":"li","australia":"au","new zealand":"nz","japan":"jp","china":"cn","south korea":"kr","korea":"kr","north korea":"kp","taiwan":"tw","singapore":"sg","malaysia":"my","thailand":"th","vietnam":"vn","philippines":"ph","indonesia":"id","india":"in","pakistan":"pk","bangladesh":"bd","sri lanka":"lk","nepal":"np","israel":"il","jordan":"jo","lebanon":"lb","saudi arabia":"sa","united arab emirates":"ae","uae":"ae","qatar":"qa","bahrain":"bh","kuwait":"kw","oman":"om","iran":"ir","iraq":"iq","kazakhstan":"kz","georgia":"ge","armenia":"am","azerbaijan":"az","brazil":"br","argentina":"ar","chile":"cl","colombia":"co","peru":"pe","uruguay":"uy","paraguay":"py","bolivia":"bo","ecuador":"ec","venezuela":"ve","costa rica":"cr","panama":"pa","guatemala":"gt","honduras":"hn","el salvador":"sv","nicaragua":"ni","cuba":"cu","dominican republic":"do","jamaica":"jm","trinidad and tobago":"tt","bahamas":"bs","barbados":"bb","south africa":"za","egypt":"eg","morocco":"ma","algeria":"dz","tunisia":"tn","nigeria":"ng","ghana":"gh","kenya":"ke","ethiopia":"et","tanzania":"tz","uganda":"ug","zimbabwe":"zw","namibia":"na","botswana":"bw","mauritius":"mu","angola":"ao","mozambique":"mz","senegal":"sn","cameroon":"cm","ivory coast":"ci","cote d'ivoire":"ci"};
  RR.countryCode = function (country) {
    var key = String(country || '').trim().toLowerCase();
    /* The league's Sheet keeps RaceRoom's own two letter code (US, DE); the sample data uses names. */
    return COUNTRY_CODES[key] || (/^[a-z]{2}$/.test(key) ? key : '');
  };
  /* RR.countryName('US') is 'United States': RaceRoom's two letter code written out as the country's English name. A name stays as it is. */
  var regionNames = null;
  RR.countryName = function (country) {
    var s = String(country || '').trim();
    if (!/^[A-Za-z]{2}$/.test(s)) return s;
    try { regionNames = regionNames || new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(s.toUpperCase()) || s; } catch (err) { return s; }
  };
  /* RR.flag('Canada') is a small <img> of the flag. When the country is not known (or has no flag picture) it is a white box of the same size with the
     small black Race Club R in it, so a name never sits without one. */
  function noFlag() {
    var b = el('span', 'rr-flag rr-flag-none'), r = el('img');
    r.src = 'assets/images/Race Club R Black.webp'; r.alt = '';
    b.appendChild(r);
    return b;
  }
  RR.flag = function (country) {
    var code = RR.countryCode(country);
    if (!code) return noFlag();
    var f = el('img', 'rr-flag');
    f.src = 'assets/flags/' + code + '.svg';
    f.alt = country;
    f.title = country;
    f.width = 20;
    f.height = 14;
    f.onerror = function () { if (f.parentNode) f.parentNode.replaceChild(noFlag(), f); };
    return f;
  };
  /* A name with the driver's flag in front of it. */
  RR.nameWithFlag = function (name, country) {
    var w = el('span', 'rr-name'), f = RR.flag(country);
    if (f) w.appendChild(f);
    w.appendChild(document.createTextNode(name));
    return w;
  };

  /* Fill a box with a RaceRoom picture behind its text (a livery by its ID, or a picture address starting with https://), under a dark fade so the text stays readable.
     Needs raceroom-images.js on the page. The box keeps working with no picture. */
  RR.photo = function (node, liveryId, size) {
    if (!liveryId) return node;
    var pic;
    if (/^https:\/\//.test(String(liveryId))) {
      /* A picture address (a driver's RaceRoom banner). If it fails to load, the box goes back to plain. */
      pic = el('img', 'rr-photo-img');
      pic.alt = '';
      pic.loading = 'lazy';
      pic.onerror = function () { pic.remove(); node.classList.remove('rr-has-photo'); };
      pic.src = liveryId;
    } else if (RR.images) {
      pic = RR.images.img('livery', liveryId, { size: size || 'small', className: 'rr-photo-img' });
    } else return node;
    node.classList.add('rr-has-photo');
    node.insertBefore(pic, node.firstChild);
    return node;
  };

  /* The Driver box on a driver's page: the standard plain banner (white, with the Race Club helmet in the lower right corner) and the driver's
     information (o.info, a list of nodes) at the top left. o: { info }. RaceRoom banners and profile pictures are not looked up or used. */
  RR.banner = function (o) {
    var b = el('div', 'rr-banner'), text = el('div', 'rr-banner-text');
    (o.info || []).forEach(function (n) { if (n) text.appendChild(n); });
    var mark = el('img', 'rr-banner-mark');
    mark.src = 'assets/images/race_club_helmet.png';   /* the white Race Club helmet with the R */
    mark.alt = '';
    add(b, text, mark);
    return b;
  };

  /* Ranking strip: the top of a table as tiles. Rank 1 is large; 2 to 5 are equal small tiles that share the rest of the space.
     items: [{ title, sub, value, valueLabel, href }] in rank order (up to 5). Every tile is a link and lifts on hover. */
  RR.strip = function (items) {
    var box = el('div', 'rr-strip');
    items.slice(0, 5).forEach(function (it, i) {
      var t = el(it.href ? 'a' : 'div', 'rr-rank-tile rr-rank-' + (i + 1) + (it.href ? ' rr-block-link' : ''));
      if (it.href) t.href = it.href;
      var name = el('h3', 'rr-rank-name');
      name.appendChild(it.country ? RR.nameWithFlag(it.title, it.country) : document.createTextNode(it.title));
      add(t, el('div', 'rr-rank-no', RR.pos(i + 1)), name, it.sub ? el('div', 'rr-note', it.sub) : null,
        add(el('div', 'rr-rank-value'), el('span', 'rr-stat-value', dash(it.value)), it.valueLabel ? RR.label(it.valueLabel) : null));
      var mark = el('img', 'rr-rank-mark');     // shown only while the tile has no banner picture
      mark.src = 'assets/images/race_club_helmet.png'; mark.alt = '';
      t.appendChild(mark);
      if (it.livery) RR.photo(t, it.livery, i < 1 ? 'full' : 'small');
      box.appendChild(t);
    });
    return box;
  };

  /* Four-column totals block. columns: [{ title, rows: [[label, value]] }] */
  RR.totals = function (columns) {
    var box = el('div', 'rr-totals');
    columns.forEach(function (c) {
      var col = el('div', 'rr-panel rr-totals-col');
      col.appendChild(RR.heading(c.title));
      c.rows.forEach(function (r) { col.appendChild(RR.kv(r[0], r[1], true)); });
      box.appendChild(col);
    });
    return box;
  };

  /* Radar chart. axes: [{ label, value, text, tip, ref }] with value 0 to 100 (where the point sits, a percentage). Draws a thin web, a red shape, and at each point
     the label with a percentage line under it (text, for example "84% finished"; it must be the same percentage as value); with no text the rounded value and a % sign are shown.
     tip (optional) is the plain fact behind the percentage, shown on hover.
     ref (optional, 0 to 100) is the league average for that axis, drawn as a dashed grey shape behind the red one, with a small key under the chart. */
  RR.radar = function (axes, title) {
    var NS = 'http://www.w3.org/2000/svg', W = 500, H = 290, cx = W / 2, cy = H / 2, R = 86, n = axes.length;
    function node(tag, attrs, text) {
      var x = document.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(function (k) { x.setAttribute(k, attrs[k]); });
      if (text !== undefined) x.textContent = text;
      return x;
    }
    function point(i, f) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f]; }
    function poly(f) { return axes.map(function (_, i) { return point(i, f).map(function (v) { return v.toFixed(1); }).join(','); }).join(' '); }
    var svg = node('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'rr-radar-svg', role: 'img', 'aria-label': 'Driver profile: ' + axes.map(function (a) { return a.label + ' ' + (a.text !== undefined ? a.text : Math.round(a.value)); }).join(', ') });
    [0.25, 0.5, 0.75, 1].forEach(function (f) { svg.appendChild(node('polygon', { points: poly(f), class: 'rr-radar-web' })); });
    axes.forEach(function (_, i) { var p = point(i, 1); svg.appendChild(node('line', { x1: cx, y1: cy, x2: p[0].toFixed(1), y2: p[1].toFixed(1), class: 'rr-radar-web' })); });
    var hasRef = axes.every(function (a) { return typeof a.ref === 'number'; });
    if (hasRef) svg.appendChild(node('polygon', { points: axes.map(function (a, i) { return point(i, Math.max(0, Math.min(100, a.ref)) / 100).map(function (v) { return v.toFixed(1); }).join(','); }).join(' '), class: 'rr-radar-ref' }));
    svg.appendChild(node('polygon', { points: axes.map(function (a, i) { return point(i, Math.max(0, Math.min(100, a.value)) / 100).map(function (v) { return v.toFixed(1); }).join(','); }).join(' '), class: 'rr-radar-shape' }));
    axes.forEach(function (a, i) {
      var p = point(i, 1.2), anchor = Math.abs(p[0] - cx) < 4 ? 'middle' : (p[0] > cx ? 'start' : 'end'), dy = p[1] < cy - 4 ? -6 : (p[1] > cy + 4 ? 14 : 4);
      var g = node('g', {});
      if (a.tip) g.appendChild(node('title', {}, a.tip));
      g.appendChild(node('text', { x: p[0].toFixed(1), y: (p[1] + dy - 14).toFixed(1), 'text-anchor': anchor, class: 'rr-radar-label' }, a.label));
      g.appendChild(node('text', { x: p[0].toFixed(1), y: (p[1] + dy + 6).toFixed(1), 'text-anchor': anchor, class: 'rr-radar-value' }, a.text !== undefined ? a.text : Math.round(a.value) + '%'));
      svg.appendChild(g);
    });
    var box = add(el('div', 'rr-panel rr-radar'), title ? RR.label(title) : null, svg);
    var key = el('div', 'rr-radar-key');
    key.appendChild(add(el('span', 'rr-radar-key-item'), el('span', 'rr-radar-swatch rr-radar-swatch-own'), document.createTextNode('This driver')));
    if (hasRef) key.appendChild(add(el('span', 'rr-radar-key-item'), el('span', 'rr-radar-swatch rr-radar-swatch-ref'), document.createTextNode('League average')));
    box.appendChild(key);
    return box;
  };

  /* Ranked bar list. items: [{name, value}] */
  RR.barlist = function (titleText, unit, items) {
    var box = el('div', 'rr-barlist');
    box.appendChild(add(el('div', 'rr-barlist-head'), RR.heading(titleText), RR.label(unit)));
    var max = 0;
    items.forEach(function (it) { if (it.value > max) max = it.value; });
    if (!items.length) box.appendChild(el('p', 'rr-body', 'Nothing here yet.'));
    items.forEach(function (it, i) {
      var bar = el('div', 'rr-bar');
      bar.style.width = (max ? it.value / max * 100 : 0) + '%';
      box.appendChild(add(el('div', 'rr-barlist-row'),
        el('span', 'rr-label', i + 1), el('span', 'rr-barlist-name', it.name),
        add(el('span'), bar), el('span', 'rr-barlist-value', RR.num(it.value))));
    });
    return box;
  };

  /* Filter group (2 to 5 options). options: [[value, label]] */
  RR.segment = function (options, onChange) {
    var box = el('div', 'rr-segment');
    options.forEach(function (o, i) {
      var b = el('button', 'rr-segment-option', o[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        onChange(o[0]);
      });
      box.appendChild(b);
    });
    return box;
  };

  /* Only one dropdown is open at a time; a click anywhere else closes it. */
  var openSelect = null;
  document.addEventListener('click', function (e) {
    if (openSelect && !openSelect.box.contains(e.target)) openSelect.close();
  });

  /* Dropdown. Shows LABEL then the chosen value in bold, with an arrow box. options: [[value, label]].
     initial (optional) is the value to start on. */
  RR.select = function (labelText, options, onChange, initial) {
    var box = el('div', 'rr-select'), btn = el('button', 'rr-select-btn');
    var list = el('ul', 'rr-select-list'), picked = 0, focus = 0;
    options.forEach(function (o, i) { if (initial !== undefined && String(o[0]) === String(initial)) picked = i; });
    /* An option may carry a third item, a class name such as 'rr-dim' (grayed text, still choosable). */
    var value = el('span', 'rr-select-value' + (options[picked][2] ? ' ' + options[picked][2] : ''), options[picked][1]);
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    add(btn, add(el('span', 'rr-select-text'), el('span', 'rr-select-label', labelText), value), el('span', 'rr-select-arrow'));
    list.setAttribute('role', 'listbox');
    list.hidden = true;
    function mark() {
      Array.prototype.forEach.call(list.children, function (li, i) {
        li.setAttribute('aria-selected', i === picked ? 'true' : 'false');
        li.setAttribute('data-rr-focus', i === focus ? 'true' : 'false');
      });
    }
    /* A dropdown inside a table sits in a box that scrolls sideways, which would cut its list off. There the list is placed on the screen itself
       (under the button, or above it when there is no room below) and closes when the page scrolls or the window changes size. */
    var shut = null;
    function placeFloating() {
      if (!box.closest('.rr-table-wrap')) return;
      var r = btn.getBoundingClientRect(), room = window.innerHeight - r.bottom, tall = Math.min(280, list.scrollHeight + 10);
      list.style.position = 'fixed'; list.style.left = r.left + 'px'; list.style.minWidth = r.width + 'px'; list.style.maxHeight = '280px';
      if (room < tall && r.top > room) { list.style.top = 'auto'; list.style.bottom = (window.innerHeight - r.top) + 'px'; }
      else { list.style.bottom = 'auto'; list.style.top = r.bottom + 'px'; }
      shut = function (e) { if (e && e.type === 'scroll' && e.target === list) return; open(false); };   /* scrolling inside the list itself keeps it open */
      window.addEventListener('scroll', shut, true); window.addEventListener('resize', shut);
    }
    function unfloat() { if (shut) { window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut); shut = null; } }
    function open(on) {
      if (on && openSelect && openSelect.box !== box) openSelect.close();
      list.hidden = !on;
      if (!on) unfloat();
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
      focus = picked;
      mark();
      if (on) {
        openSelect = { box: box, close: function () { open(false); } };
        placeFloating();
        var chosen = list.children[picked];
        if (chosen) list.scrollTop = chosen.offsetTop - 60;
      } else if (openSelect && openSelect.box === box) openSelect = null;
    }
    function choose(i) {
      var changed = i !== picked;
      picked = i;
      value.textContent = options[i][1];
      value.className = 'rr-select-value' + (options[i][2] ? ' ' + options[i][2] : '');
      open(false);
      if (changed) onChange(options[i][0]);
    }
    options.forEach(function (o, i) {
      var li = el('li', 'rr-select-option' + (o[2] ? ' ' + o[2] : ''), o[1]);
      li.setAttribute('role', 'option');
      li.addEventListener('click', function () { choose(i); });
      li.addEventListener('mouseenter', function () { focus = i; mark(); });
      list.appendChild(li);
    });
    btn.addEventListener('click', function () { open(list.hidden); });
    btn.addEventListener('keydown', function (e) {
      var isOpen = !list.hidden;
      if (e.key === 'Escape') { open(false); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!isOpen) { open(true); return; }
        focus = Math.max(0, Math.min(options.length - 1, focus + (e.key === 'ArrowDown' ? 1 : -1)));
        mark();
      } else if ((e.key === 'Enter' || e.key === ' ') && isOpen) { e.preventDefault(); choose(focus); }
    });
    add(box, btn, list);
    mark();
    return box;
  };

  /* Check box: a square with a solid square inside when on, label beside it.
     partial (optional) shows a dash: some, but not all, of the things under it are on. */
  RR.checkbox = function (labelText, onChange, checked, partial) {
    var box = el('label', 'rr-check' + (partial && !checked ? ' rr-check-partial' : '')), input = el('input');
    input.type = 'checkbox';
    input.checked = !!checked;
    input.addEventListener('change', function () { onChange(input.checked); });
    return add(box, input, el('span', 'rr-check-box'), el('span', '', labelText));
  };

  /* Text box in the same style as a dropdown: LABEL then what you type.
     o: { label, value, type ('text', 'number', 'date', 'time', 'password'), placeholder, min, max, wide, onChange,
          readOnly (shown but cannot be changed), invalid (red border: a check failed) } */
  RR.input = function (o) {
    var box = el('label', 'rr-input' + (o.wide ? ' rr-input-wide' : '')), input = el('input');
    input.type = o.type || 'text';
    if (o.value !== undefined && o.value !== null) input.value = o.value;
    if (o.placeholder) input.placeholder = o.placeholder;
    if (o.min !== undefined) input.min = o.min;
    if (o.max !== undefined) input.max = o.max;
    if (o.readOnly) { input.readOnly = true; input.tabIndex = -1; box.classList.add('rr-input-locked'); }
    if (o.invalid) box.setAttribute('aria-invalid', 'true');
    input.addEventListener('input', function () { if (o.onChange) o.onChange(input.value); });
    return add(box, el('span', 'rr-input-label', o.label), input);
  };

  /* Bigger text box for a few lines of text. o: { label, value, onChange } */
  RR.textarea = function (o) {
    var box = el('label', 'rr-input rr-textarea'), input = el('textarea');
    input.value = o.value || '';
    input.addEventListener('input', function () { o.onChange(input.value); });
    return add(box, el('span', 'rr-input-label', o.label), input);
  };

  /* Standard button. Outlined; pass save = true only for a button that writes to the sheet. */
  /* One icon per job, so buttons that do the same thing look the same on every page. Checked in order against the label; the first match wins.
     Buttons that only open, close, move or choose (Close, Open, Review, Choose photo, Up, Down) match nothing and have no icon. */
  var BUTTON_ICONS = [
    [/^(not allowed|erase results, dsq)/i, 'deny'],
    [/^(allowed|erase results, no dsq)/i, 'check'],
    [/protest/i, 'protest'],
    [/^(save|submit)\b/i, 'save'],
    [/^(delete|remove|clear)\b/i, 'trash'],
    [/^(create|new\b|add (?!context))/i, 'create'],
    [/^(publish|upload)\b/i, 'publish'],
    [/^announce\b/i, 'chat'],
    [/^(export|load)\b/i, 'download'],
    [/^(refresh|reading|try again)/i, 'refresh'],
    [/^(rewrite|retry|resend)\b/i, 'redo'],
    [/^(reopen|undo|restore)\b/i, 'undo'],
    [/^(confirm|use this file|approve|acknowledge)\b/i, 'check'],
    [/^(deny|dsq|cancel round)/i, 'deny'],
    [/^(write|edit)\b/i, 'edit'],
    [/^(mark as reviewing|save ruling)/i, 'steward'],
    [/^end season/i, 'trophy'],
    [/^help\b/i, 'help'],
    [/^log in/i, 'login'],
    [/^reset wizard/i, 'startover'],
    [/^change password/i, 'lock'],
    [/^(cancel|close|leave it)\b/i, 'close'],
    [/^choose files/i, 'publish'],
    [/^send test/i, 'chat'],
    [/^review\b/i, 'book'],
    [/^context\b/i, 'news'],
    [/^swap /i, 'redo'],
    [/^void\b/i, 'deny'],
    [/^move\b/i, 'forward'],
    [/^(move to cursor|see |older story)/i, 'forward'],
    [/^newer story/i, 'back'],
    [/^up$/i, 'up'],
    [/^down$/i, 'down']
  ];
  RR.buttonIcon = function (text) {
    for (var i = 0; i < BUTTON_ICONS.length; i++) if (BUTTON_ICONS[i][0].test(String(text))) return BUTTON_ICONS[i][1];
    return '';
  };
  /* icon: a name from ICONS; leave it out to use the job's icon from BUTTON_ICONS; pass '' or null for none. */
  RR.button = function (text, onClick, save, icon) {
    var b = el('button', save ? 'rr-btn rr-btn-save' : 'rr-btn');
    b.type = 'button';
    if (icon === undefined) icon = RR.buttonIcon(text);
    if (icon) b.innerHTML = iconSvg(icon);
    b.appendChild(document.createTextNode(text));
    if (onClick) b.addEventListener('click', onClick);
    return b;
  };
  /* A link that looks and sounds like a button (same look, same icon rule as RR.button). */
  RR.linkButton = function (text, href, icon) {
    var a = el('a', 'rr-btn');
    a.href = href;
    if (icon === undefined) icon = RR.buttonIcon(text);
    if (icon) a.innerHTML = iconSvg(icon);
    a.appendChild(document.createTextNode(text));
    return a;
  };
  /* The Join Discord button: Discord's blurple, white text and Discord's own logo. The logo file is assets/images/discord-logo-white.svg
     (download Discord's brand kit at discord.com/branding, use the white symbol as it is). Until the file is there the button shows its text alone. */
  RR.discordButton = function () {
    var a = el('a', 'rr-btn rr-btn-discord'), img = el('img', 'rr-discord-logo');
    a.href = RR.discord; a.target = '_blank'; a.rel = 'noopener';
    img.src = 'assets/images/discord-logo-white.svg'; img.alt = '';
    img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); });
    a.appendChild(img);
    a.appendChild(document.createTextNode('Join Discord'));
    return a;
  };
  /* Make any button two-click. `hoverText` is not used (a button only has a hover tooltip if its own design has one,
     like the top-right icons). The first click turns it red with `confirmText` (for example "Confirm start over") as its
     tooltip, shown while hovering; the second click within 3 seconds runs `action`. After 3 seconds it goes back to normal. */
  RR.arm = function (node, hoverText, confirmText, action, canArm) {
    /* A two-click button never rests red: red means armed and waiting for the second click. */
    node.classList.remove('rr-btn-save');
    /* No tooltip on hover: the confirm tooltip shows only after the first click. (hoverText is kept so old calls still work.) */
    node.addEventListener('click', function () {
      /* canArm (optional) is asked on the first click; when it says false (for example, a box is empty) the button does not turn red. */
      if (!node._rrArm && canArm && canArm() === false) return;
      armClick(node, confirmText, action);
    });
    return node;
  };
  /* A two-click button in one call: outlined at rest, red after the first click, runs `action` on the second. */
  RR.confirmButton = function (text, confirmText, action, icon, canArm) {
    return RR.arm(RR.button(text, null, false, icon), '', confirmText, action, canArm);
  };
  /* Put a red exclamation in a circle behind the names of these sub-tabs, e.g. RR.flagTabs(['season', 'calendar']).
     An empty list clears every one. */
  RR.flagTabs = function (ids) {
    Array.prototype.forEach.call(subtabs.children, function (a) {
      var on = (ids || []).indexOf(a.getAttribute('data-rr-tab')) >= 0, mark = a.querySelector('.rr-subtab-alert');
      if (on && !mark) {
        mark = el('span', 'rr-subtab-alert');
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', 'Needs attention');
        mark.innerHTML = iconSvg('alert');
        a.appendChild(mark);
      } else if (!on && mark) a.removeChild(mark);
    });
  };

  /* One message box. kind says what it is (the one look for each; never style a message by hand):
       'ok'        good news: a green circle with a check, green borders
       'important' a heads-up or a rule: an orange circle with an exclamation mark, orange borders
       'error'     something failed or was refused: a red circle with an X, red borders
       'info' (or no kind)  a plain note or a "working..." line: no icon, the thin ink edge
     Pass the kind by what the message says, not by how it looks. */
  var NOTICE_ICON = { ok: 'check', important: 'alert', error: 'deny' };
  RR.notice = function (text, kind) {
    kind = kind === 'warn' ? 'error' : (NOTICE_ICON[kind] ? kind : 'info');
    var p = el('p', 'rr-notice rr-notice-' + kind);
    if (NOTICE_ICON[kind]) { var mark = RR.icon(NOTICE_ICON[kind]); mark.classList.add('rr-notice-icon'); p.appendChild(mark); }
    p.appendChild(RR.inline(el('span', 'rr-notice-text'), text, true));   /* [text](page.html) in a notice is a link */
    return p;
  };

  /* ---- The answer to a click sits next to the button that was clicked ----
     RR.message(message) draws a message ({ text, kind }) that an action produced. Once the page has drawn it, it is moved to just under the row that
     holds the button the person last pressed (inside a popup: just above that row, over the popup's buttons), and scrolled into view when it is not
     on the screen. It stays until the page draws something else. Pages pass the message here instead of calling RR.notice, so no page has to
     know where its button is. A fixed note that is not an answer to a click (for example "This season has ended") still uses RR.notice. */
  var lastPress = null, scrolled = [];
  function pressLabel(b) { return (b.textContent || '').replace(/\s+/g, ' ').trim(); }
  function rowBox(b) { return b.closest('tr') || b.closest('.rr-form-row') || b.parentNode; }
  function rowText(b) { var r = rowBox(b); return r ? (r.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) : ''; }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button, a.rr-btn') : null;
    if (!b || b.closest('.rr-notice') || b.classList.contains('rr-modal-x')) { return; }
    var inModal = !!b.closest('.rr-modal-body');
    if (!inModal && !b.closest('.rr-content')) return;
    lastPress = { label: pressLabel(b), where: rowText(b), modal: inModal, at: Date.now(), view: inModal ? null : b.closest('[data-rr-view]') };
    /* Its place among the buttons of its tab or popup, for when the page redraws and the button now has another name (End season becomes Reopen season). */
    var scope0 = inModal ? b.closest('.rr-modal-body') : (lastPress.view || document.querySelector('.rr-content'));
    lastPress.idx = scope0 ? pressButtons(scope0).indexOf(b) : -1;
    var pr0 = pressRow(b); lastPress.rtag = pr0.tagName; lastPress.pcls = pr0.parentNode ? pr0.parentNode.className : '';
    if (!lastPress.label) lastPress = null;
  }, true);
  function pressButtons(scope) { return Array.prototype.filter.call(scope.querySelectorAll('button, a.rr-btn'), function (x) { return !x.closest('.rr-notice'); }); }
  var PLACE_IN = '.rr-stack, .rr-panel, .rr-card, .rr-modal-body, .rr-content, [data-rr-view]';
  /* The row to put the message beside: climb until the parent is a plain content box. A table row stays a table row. */
  function pressRow(b) {
    var tr = b.closest('tr');
    if (tr) return tr;
    var n = b;
    while (n.parentNode && n.parentNode.nodeType === 1 && !n.parentNode.matches(PLACE_IN)) n = n.parentNode;
    return n;
  }
  function findPress(press) {
    /* Only the part of the page the button was in: its popup, or its tab (a button of the same name on another tab is not it). */
    var scope = press.modal ? (document.querySelector('.rr-modal-body') || null) : (press.view && press.view.isConnected ? press.view : document.querySelector('.rr-content'));
    if (!scope) return null;
    var all = pressButtons(scope).filter(function (x) { return pressLabel(x) === press.label; });
    if (!all.length) {
      /* The button was renamed or is gone: use the button now standing in its place, so the message stays where the person was looking. */
      var every = pressButtons(scope);
      var cand = press.idx >= 0 && every.length ? every[Math.min(press.idx, every.length - 1)] : null, cr = cand ? pressRow(cand) : null;
      /* Only a button in the same kind of place (a table row, or a button row of the same box): after a panel closes, a button somewhere else is not it. */
      return cr && cr.tagName === press.rtag && cr.parentNode && cr.parentNode.className === press.pcls ? cand : null;
    }
    var same = all.filter(function (x) { return rowText(x) === press.where; });
    return (same[0] || all[0]);
  }
  function placeMessage(node, press) {
    if (!node.parentNode) return;
    var b = findPress(press);
    if (!b || b.contains(node) || node.contains(b)) return;
    /* A copy drawn in another tab, or on the page behind a popup, is not the one for this click: leave it (it is removed below when the right one is placed). */
    var home = node.closest('.rr-modal-body') ? 'modal' : (node.closest('[data-rr-view]') || null);
    if (!node.hasAttribute('data-rr-working') && ((press.modal && home !== 'modal') || (!press.modal && home && home !== b.closest('[data-rr-view]')))) return;
    var row = pressRow(b), modal = !!b.closest('.rr-modal-body'), parent = row.parentNode;
    if (!parent || row === node || row.contains(node)) return;
    if (row.tagName === 'TR') {
      /* A table row never gets a second row: the message goes inside the cell that holds the button, right under the button (above it in a popup). */
      var cell = b.closest('td, th'), holder = b;
      while (cell && holder.parentNode && holder.parentNode !== cell) holder = holder.parentNode;
      if (!cell || holder.parentNode !== cell) return;
      cell.classList.add('rr-cell-notice');
      cell.insertBefore(node, modal ? holder : holder.nextSibling);
    } else {
      var after = row.nextSibling;
      /* A short description line that belongs to the row (the grey sentence under a post's name) stays right under the row; the message goes below it. */
      if (!modal && after && after.nodeType === 1 && after.tagName === 'P' && after.classList.contains('rr-body') && !after.classList.contains('rr-notice')) after = after.nextSibling;
      parent.insertBefore(node, modal ? row : after);
    }
    /* One message only: any other copy of this same message (drawn in another place by the page) goes. */
    if (node._rrMsg) Array.prototype.forEach.call(document.querySelectorAll('[data-rr-reply]'), function (o) {
      if (o !== node && o._rrMsg === node._rrMsg) { var w = o.closest('.rr-notice-row'); (w || o).parentNode.removeChild(w || o); }
    });
    /* Bring it into view when the screen is showing something else (a long page, a popup that scrolled). */
    var r = node.getBoundingClientRect();
    if (scrolled.indexOf(node._rrMsg) < 0 && (r.top < 0 || r.bottom > window.innerHeight) && node.scrollIntoView) {
      scrolled.push(node._rrMsg); if (scrolled.length > 20) scrolled.shift();
      node.scrollIntoView({ block: 'nearest' });
    }
  }
  RR.message = function (m) {
    if (!m) return null;
    if (!m._rrSeen) m._rrSeen = Date.now();
    /* While a request waits, a message made before it started is an old answer: the page may draw it again, but it is not shown. */
    if (workNote && m.kind !== 'info' && m._rrSeen < workSince) return document.createDocumentFragment();
    if (m.kind === 'info' && workNote) { if (workNote.parentNode) workNote.parentNode.removeChild(workNote); workNote = null; }   /* the page says it in its own words */
    var n = RR.notice(m.text, m.kind), press = lastPress;
    n._rrMsg = m;
    n.setAttribute('data-rr-reply', '1');
    if (press && typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(function () { placeMessage(n, press); });
    return n;
  };

  /* A row of option boxes that wraps. */
  RR.row = function () {
    var r = el('div', 'rr-form-row');
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) r.appendChild(arguments[i]);
    return r;
  };

  /* Option boxes in three even columns: every box is the same width, its name at the left and its
     value at the right, so a long list of settings can be read down the columns. */
  RR.grid = function () {
    var g = el('div', 'rr-form-grid');
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) g.appendChild(arguments[i]);
    return g;
  };

  /* Sidebar list. items: [[value, label, count]] */
  RR.sidelist = function (items, onChange) {
    var box = el('div', 'rr-sidelist');
    items.forEach(function (it, i) {
      var b = el('button', 'rr-sidelist-row');
      b.type = 'button';
      b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      add(b, el('span', '', it[1]), it[2] !== undefined ? el('span', '', it[2]) : null);
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        onChange(it[0]);
      });
      box.appendChild(b);
    });
    return box;
  };

  window.RR = RR;
  showTab();
  navRecord();
})();
