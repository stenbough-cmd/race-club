/* Race Club RaceRoom site: the data every public page reads (window.RR_DATA).
   The data is whatever the league has published: league.js in the race-club-data repository
   (https://stenbough-cmd.github.io/race-club-data/league.js, written by the league's Apps Script after every confirmed round and loaded by
   a script tag in each public page) sets window.RR_LIVE. There is no sample data. With nothing published, or when the file cannot be
   loaded, the site is a brand new league: no seasons, no drivers, no posts, and every page says so. */
(function () {
  'use strict';

  var PROTEST_REASONS = ['Bad Rejoin', 'Blocking or Weaving', 'Reckless Driving', 'Intentional Wrecking'];
  var live = window.RR_LIVE || {};
  var data = {
    sample: false,
    sampleRacePassword: '',
    protestReasons: PROTEST_REASONS,
    classes: live.classes || [],
    drivers: live.drivers || [],
    news: live.news || [],
    protests: live.protests || [],
    seasons: (live.seasons || []).map(function (s) {
      s.totals = s.totalsWith || s.totals || {};   /* the standings with every confirmed round in them, and the class order that goes with them (s.order) */
      s.rounds = s.rounds || []; s.results = s.results || [];
      var now = Date.now();
      s.rounds.forEach(function (r) {
        /* Waiting while the window is open or a protest is still open. Protests can only be filed while the window is open. */
        var inWindow = r.done && r.windowEnd > now, waiting = r.done && (inWindow || r.protestsOpen > 0);
        r.counts = r.done;                      /* a confirmed round counts at once; Waiting only says its protest window is still open */
        if (r.done) r.status = waiting ? 'Waiting' : 'Settled';
        if (r.done && !inWindow) r.protestCloses = '';
      });
      return s;
    })
  };

  /* The current season is the first one. With no season yet these are empty. */
  data.season = data.seasons[0] || null;
  data.rounds = data.season ? data.season.rounds : [];
  data.results = data.season ? data.season.results : [];

  /* Totals per driver for the Drivers list: races, wins, podiums and points over every season they raced. */
  data.drivers.forEach(function (d) {
    var races = 0, wins = 0, podiums = 0, points = 0;
    data.seasons.forEach(function (s) {
      s.results.forEach(function (r) {
        if (r.driver !== d.id) return;
        races++;
        if (r.status === 'Finished' && r.pos === 1) wins++;
        if (r.status === 'Finished' && r.pos <= 3) podiums++;
      });
      if (s.totals[d.id]) points += s.totals[d.id].total;
    });
    d.races = races; d.wins = wins; d.podiums = podiums; d.points = points;
  });

  /* Every date on the site reads MM/DD/YYYY. The data may still carry DD.MM.YYYY (older published data, the sample data), so each such text,
     with or without a time after it, is turned around here once before any page reads it. */
  function usDates(node) {
    if (typeof node === 'string') {
      var m = /^(\d{2})\.(\d{2})\.(\d{4})(( |$).*)$/.exec(node);
      return m ? m[2] + '/' + m[1] + '/' + m[3] + m[4] : node;
    }
    if (Array.isArray(node)) { for (var i = 0; i < node.length; i++) node[i] = usDates(node[i]); return node; }
    if (node && typeof node === 'object') { Object.keys(node).forEach(function (k) { node[k] = usDates(node[k]); }); }
    return node;
  }
  usDates(data);

  window.RR_DATA = data;
})();
