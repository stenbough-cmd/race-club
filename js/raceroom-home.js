/* Race Club home: one big tile for each main place on the site (three across, two rows). The tiles are light panels drawn with CSS shapes (rr-promo-tech), with no pictures.
   A tile with no "href" is a placeholder for something not built yet (it shows NOT YET and does nothing).
   When it is built, add its "href" here and nowhere else. */
(function () {
  'use strict';
  var RR = window.RR, el = RR.el, add = RR.add;

  var TILES = [
    { title: 'News', icon: 'news', desc: 'The latest from the league.', href: 'news.html' },
    { title: 'League', icon: 'trophy', desc: 'Standings, results and lap times.', href: 'leaderboards.html' },
    { title: 'Drivers', icon: 'members', desc: 'Every driver, with their results.', href: 'drivers.html' },
    { title: 'File a Protest', icon: 'protest', desc: 'Dispute an incident from a race.', href: 'protest.html' },
    { title: 'Help and Rules', icon: 'book', desc: 'The league, race conduct, points and penalties.', href: 'help.html' },
    { title: 'About Race Club', icon: 'info', desc: 'What the league is and how it works.', href: 'about.html' }
  ];

  var main = document.querySelector('main');
  RR.fillContent();
  var grid = el('div', 'rr-news-grid rr-news-six');
  TILES.forEach(function (t) {
    grid.appendChild(RR.promo({ title: t.title, desc: t.desc, icon: t.icon, href: t.href, tech: true, tag: t.tag, button: 'Open' }));
  });
  main.appendChild(add(el('div', 'rr-news'), grid));
})();
