/* Race Club RaceRoom site: admin season wizard and server exporter.
   The wizard works in the browser and keeps nothing between visits: every visit starts with a blank season.
   Create season (Review step) sends the season, with its server password, to the league's private Google Sheet
   through the service, which only accepts it from a logged-in admin, and only while no other season is running.
   Once created, that is the season. The server files are built here from the saved season and downloaded as a .zip.
   Nothing is ever written into the website itself.

   The server file format is recorded in the Project doc raceroom-server-export-format-2026-11-16.md.
   Every part of the screen is made with the shared builders in raceroom-shell.js (RR.*). */
(function () {
  'use strict';
  var RR = window.RR, R3E = window.RR_R3E;
  var el = RR.el, add = RR.add;
  /* The Race Club server picture, uploaded once in the RaceRoom server tool. Every server file carries this same address
     (unless "Show server banner" is turned off). It is not editable in the wizard. If the picture is ever uploaded again in
     the tool it gets a new address: copy the new one from an exported file's "Thumbnail" and paste it here. */
  var SERVER_IMAGE = 'https://r3-live.fra1.digitaloceanspaces.com/mp-thumbnails/019f5f983be54b1dbf705b6b4890335d.png';

  /* ---------------- Lookup helpers ---------------- */
  var layoutIndex = {};
  /* RaceRoom's list names a track version "Brands Hatch Circuit - Indy" and its layout "Indy". The game's own files say "Brands Hatch Circuit" and "Indy",
     so the part after the dash is dropped when it only repeats the layout name. "Indianapolis Motor Speedway - Modern" (layout Road Course) keeps its version. */
  function venueName(track, layout) {
    var m = /^(.*\S)\s+-\s+(.+)$/.exec(String(track));
    return m && m[2].trim().toLowerCase() === String(layout).trim().toLowerCase() ? m[1] : track;
  }
  function indexLayouts() {
    layoutIndex = {};
    R3E.tracks.forEach(function (t) { t.l.forEach(function (l) { layoutIndex[l.id] = { track: venueName(t.n, l.n), layout: l.n, max: l.m }; }); });
  }
  indexLayouts();

  /* The car and track list. The page starts with our saved copy (raceroom-r3e-data.js) so it always works,
     then asks RaceRoom's GitHub file for the newest list and switches to it if the answer is good. */
  var LIVE_URL = 'https://raw.githubusercontent.com/kwstudios-sweden/r3e-spectator-overlay/master/r3e-data.json';
  var listSource = 'saved';   /* 'saved' | 'live' */
  function trimLookup(d) {
    var cars = {}, classes = [], tracks = [];
    Object.keys(d.cars).forEach(function (id) {
      var c = d.cars[id];
      cars[id] = { n: c.Name, c: c.Class, l: (c.liveries || []).map(function (l) { return [l.Id, (l.Name + ' ' + (l.TeamName || '')).trim()]; }) };
    });
    Object.keys(d.classes).forEach(function (id) {
      var c = d.classes[id], ids = (c.Cars || []).map(function (x) { return x.Id; }).filter(function (x) { return cars[x]; });
      if (ids.length) classes.push({ id: c.Id, n: c.Name, cars: ids });
    });
    Object.keys(d.tracks).forEach(function (id) {
      var t = d.tracks[id];
      tracks.push({ id: t.Id, n: t.Name, l: (t.layouts || []).map(function (l) { return { id: l.Id, n: l.Name, m: l.MaxNumberOfVehicles || 0 }; }) });
    });
    function byName(a, b) { return a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1; }
    classes.sort(byName);
    tracks.sort(byName);
    if (classes.length < 50 || tracks.length < 40) throw new Error('lookup file looks wrong');
    return { classes: classes, cars: cars, tracks: tracks };
  }
  function loadLiveList(done) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (stop) stop.abort(); }, 8000);
    fetch(LIVE_URL, stop ? { signal: stop.signal, cache: 'no-store' } : { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('not found'); return r.json(); })
      .then(function (d) {
        var fresh = trimLookup(d);
        fresh.copied = R3E.copied;
        R3E = fresh;
        indexLayouts();
        listSource = 'live';
      })
      .catch(function () { listSource = 'saved'; })
      .then(function () { clearTimeout(timer); done(); });
  }
  function listNote() {
    return RR.notice(listSource === 'live'
      ? 'Car and track list: the newest one, read just now from RaceRoom\'s file on GitHub.'
      : 'Car and track list: our saved copy from ' + showDate(R3E.copied) + '. The newest list on GitHub could not be reached.',
      listSource === 'live' ? 'info' : 'important');
  }
  function car(id) { return R3E.cars[id]; }
  function classById(id) { return R3E.classes.filter(function (c) { return c.id === id; })[0]; }
  function range(a, b, step) { var out = []; for (var i = a; i <= b; i += (step || 1)) out.push([i, String(i)]); return out; }

  /* ---------------- The server's options ----------------
     Each rule: [key in the server file, label, choices [[number written to the file, text shown]]].
     A choice whose number is 0 is left out of the file, except the keys in ALWAYS. */
  var OFF_ON = [[0, 'Off'], [1, 'On']], NO_YES = [[0, 'No'], [1, 'Yes']];
  var RULES = [
    ['ReverseStartOrderPlaces', 'Reverse start order places', [[0, 'Off']].concat(range(2, 12))],
    ['MaxNumOfPlayers', 'Max num of players', range(1, 34)],
    ['FuelUsage', 'Fuel usage', [[0, 'Off'], [1, 'Normal'], [2, '2X'], [3, '3X'], [4, '4X']]],
    ['TireWear', 'Tire wear', [[0, 'Off'], [1, 'Normal'], [2, '2X'], [3, '3X'], [4, '4X']]],
    ['TireTemperature', 'Tire temperature', [[0, 'Dynamic'], [1, 'Optimal']]],
    ['Damage', 'Damage', [[0, 'Off'], [1, 'Limited'], [2, 'Full']]],
    ['RaceFinishDuration', 'Race finish duration', [30, 45, 60, 100, 120, 240, 360, 480, 600].map(function (n) { return [n, String(n)]; })],
    ['FlagRules', 'Flag rules', [[0, 'None'], [1, 'Black Only'], [2, 'Visual Only'], [3, 'Complete']]],
    ['CutRules', 'Cut rules', [[0, 'Off'], [1, 'Slow-Down'], [2, 'Stop-And-Go'], [3, 'Drive-Through']]],
    ['WreckerPrevention', 'Wrecker prevention', OFF_ON],
    ['MandatoryPitstop', 'Mandatory pitstop', [[0, 'Off'], [1, 'Minimum Two Tires'], [2, 'Minimum Four Tires']]],
    ['NonReadyPitlaneStartDelay', 'Non ready pitlane start delay', [[0, 'Off']].concat(range(1, 18))],
    ['StayInPracticeSessionIfEmpty', 'Stay in practice session if empty', OFF_ON],
    ['AllowPlayersJoinInQualifying', 'Allow players join in qualifying', OFF_ON],
    ['StartingGridFromLeaderboards', 'Starting grid from leaderboards', NO_YES],
    ['CheckeredAfterTime', 'Checkered after time', [[0, 'Off'], [30, '30'], [60, '60'], [120, '120'], [240, '240'], [600, '600']]],
    ['MaxPing', 'Max ping', [25, 50, 100, 150, 200, 250, 300, 350, 400, 450].map(function (n) { return [n, String(n)]; }).concat([[0, '500 (default)']])],
    ['FixedSetup', 'Fixed setup', OFF_ON],
    ['MaxIncidentPoints', 'Max incident points', [[0, 'Off']].concat(range(10, 1000, 10))],
    ['MinRating', 'Min rating', [[0, 'Anyone']].concat(range(50, 2100, 50))],
    ['MaxRating', 'Max rating', [[0, 'Anyone']].concat(range(10, 2100, 10))],
    ['MinReputation', 'Min reputation', [[0, 'Anyone']].concat(range(1, 100))],
    ['MaxReputation', 'Max reputation', [[0, 'Anyone']].concat(range(1, 100))],
    ['PreventFalseStart', 'Prevent false start', NO_YES],
    ['LiveUpdate', 'Live update', [[0, 'Off']].concat(range(1, 60))]
  ];
  var ALWAYS = { MaxNumOfPlayers: 1, RaceFinishDuration: 1 };
  var FREE = [-1, 'Free Choice'];
  var ASSISTS = [
    ['DriveAssistTransmission', 'Transmission', [[0, 'Forced Manual'], [1, 'Forced Manual With Auto Clutch'], [2, 'Forced Auto'], FREE]],
    ['DriveAssistEsp', 'ESP', [[0, 'Forced Off'], [1, 'Forced Low'], [2, 'Forced Medium'], [3, 'Forced High'], FREE]],
    ['DriveAssistSteer', 'Steer', [[0, 'Forced Off'], [1, 'Forced On'], FREE]],
    ['DriveAssistBrake', 'Brake', [[0, 'Forced Off'], [1, 'Forced ABS'], [2, 'Forced Factory ABS'], [3, 'Forced Assisted'], FREE]],
    ['DriveAssistTractionControl', 'Traction control', [[0, 'Forced Off'], [1, 'Forced On'], [2, 'Forced Factory Default'], FREE]],
    ['DriveAssistRaceline', 'Raceline', [[0, 'Forced Off'], [1, 'Forced Downloaded Or Own'], [2, 'Forced Ideal Line'], FREE]],
    ['DriveAssistAutopit', 'Autopit', [[0, 'Forced Off'], [1, 'Forced On'], FREE]]
  ];
  var PRESETS = [[0, 'Custom'], [1, 'Novice'], [2, 'Amateur'], [3, 'Get Real']];
  var TIMES = [[0, 'Dawn'], [1, 'Morning'], [2, 'Noon'], [3, 'Afternoon'], [4, 'Sunset']];
  var CLOUDS = [[0, 'Clear'], [1, 'Few Clouds'], [2, 'Scattered Clouds'], [3, 'Overcast']];
  var QUALI_START = [[0, 'Standing Start'], [1, 'Rolling Start']];
  var RACE_START = [[1, 'Standing Start'], [0, 'Rolling Start'], [2, 'Formation Lap Rolling Start']];
  var SESSIONS = [['Practice', 'Practice'], ['Qualify', 'Qualifying'], ['Race1', 'Race 1'], ['Race2', 'Race 2'], ['Race3', 'Race 3']];
  /* What the server tool forces for each preset (from Matt's screenshots of the server tool, 16.11.2026). */
  var PRESET_VALUES = {
    1: { DriveAssistTransmission: -1, DriveAssistEsp: 3, DriveAssistSteer: 1, DriveAssistBrake: -1,
      DriveAssistTractionControl: 1, DriveAssistRaceline: -1, DriveAssistAutopit: 1 },
    2: { DriveAssistTransmission: -1, DriveAssistEsp: 1, DriveAssistSteer: 0, DriveAssistBrake: 1,
      DriveAssistTractionControl: 1, DriveAssistRaceline: -1, DriveAssistAutopit: -1 },
    3: { DriveAssistTransmission: -1, DriveAssistEsp: 0, DriveAssistSteer: 0, DriveAssistBrake: 2,
      DriveAssistTractionControl: 2, DriveAssistRaceline: 0, DriveAssistAutopit: -1 }
  };
  /* The server tool runs in the browser's time zone and cannot be told another one, so the wizard always uses it. */
  function browserZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
  }

  /* ---------------- The season being edited ---------------- */
  function session(len, start) { return { len: len, unit: 'M', start: start, tod: 2, clouds: [0, 0, 0, 0, 0] }; }
  function newWeekend() {
    return { multiplier: 0, warmup: 0, Practice: session(15, 1), Qualify: session(15, 1), Race1: session(20, 1), Race2: session(0, 1), Race3: session(0, 1) };
  }
  /* How a season's nights are run. A season is either single-race (races: 1) or multi-race (races: 2 or 3); never mixed.
     race2 / race3: that race scores points. pole: the pole bonus, once per night. fastest, clean: those bonuses in each race. */
  function newFormat() { return { multi: false, races: 1, race2: true, race3: true, pole: true, fastest: true, clean: true }; }
  function newSeason() {
    return {
      version: 1,
      name: 'Season 01',
      prefix: 'RACE CLUB ONLINE: SEASON 01',
      serverId: 516491,
      password: '',
      noPassword: false,
      showBanner: true,
      motd: '',
      zone: browserZone(),
      liveries: [],
      rules: { ReverseStartOrderPlaces: 0, MaxNumOfPlayers: 12, FuelUsage: 1, TireWear: 1, TireTemperature: 0, Damage: 2,
        RaceFinishDuration: 30, FlagRules: 2, CutRules: 1, WreckerPrevention: 0, MandatoryPitstop: 0, NonReadyPitlaneStartDelay: 0,
        StayInPracticeSessionIfEmpty: 1, AllowPlayersJoinInQualifying: 1, StartingGridFromLeaderboards: 0, CheckeredAfterTime: 60,
        MaxPing: 0, FixedSetup: 1, MaxIncidentPoints: 30, MinRating: 0, MaxRating: 0, MinReputation: 0, MaxReputation: 0,
        PreventFalseStart: 0, LiveUpdate: 0 },
      preset: 2,
      assists: { DriveAssistTransmission: -1, DriveAssistEsp: 1, DriveAssistSteer: 0, DriveAssistBrake: 1,
        DriveAssistTractionControl: 1, DriveAssistRaceline: -1, DriveAssistAutopit: -1 },
      weekend: newWeekend(),
      format: newFormat(),
      points: { tables: {}, pole: 0, fastestLap: 0, clean: 0, dropWeeks: 0 },
      calendar: { date: '', time: '20:00', gap: 1 },
      rounds: []   /* in calendar order; an entry with bye: true is a week off, not a race */
    };
  }
  var S = newSeason();
  function tidy() {   /* fill in anything an older saved season does not have */
    S.zone = browserZone();
    delete S.thumbnail;   /* the picture address is a fixed setting above, never kept per season */
    if (S.showBanner === undefined) S.showBanner = true;
    if (S.password === undefined) {   /* a season made before the season password: its first round's password becomes the season's */
      var first = S.rounds.filter(function (r) { return r.password; })[0];
      S.password = first ? first.password : '';
      S.noPassword = false;
    }
    if (!S.format) {   /* a season saved before formats existed: more than one race length set means multi-race */
      S.format = newFormat();
      var n = Number(S.weekend.Race3.len) > 0 ? 3 : (Number(S.weekend.Race2.len) > 0 ? 2 : 1);
      S.format.races = n; S.format.multi = n > 1;
    }
    if (!S.calendar) S.calendar = { date: (S.rounds[0] && S.rounds[0].date) || '', time: (S.rounds[0] && S.rounds[0].time) || '20:00', gap: 1 };
    setDates();
  }
  function save() { if (typeof flagSteps === 'function' && flagged) flagSteps(); }
  /* true once an export was refused: boxes that fail a check then show a red border until fixed */
  var flagged = false;

  /* Races only (no bye weeks), and the round number of a race. */
  function races() { return S.rounds.filter(function (r) { return !r.bye; }); }
  function roundNo(r) { return races().indexOf(r) + 1; }
  /* Every calendar entry gets its date from the first date and the gap. Dates are never typed per round. */
  function setDates() {
    var d = S.calendar.date ? S.calendar.date.split('-').map(Number) : null;
    S.rounds.forEach(function (r, i) {
      r.date = d ? new Date(Date.UTC(d[0], d[1] - 1, d[2] + i * 7 * Number(S.calendar.gap))).toISOString().slice(0, 10) : '';
    });
  }

  /* ---------------- Cars chosen ---------------- */
  function chosen() { var set = {}; S.liveries.forEach(function (id) { set[id] = 1; }); return set; }
  function carIds() {
    var set = chosen(), out = [];
    R3E.classes.forEach(function (c) {
      c.cars.forEach(function (id) {
        if (out.indexOf(id) < 0 && car(id).l.some(function (l) { return set[l[0]]; })) out.push(id);
      });
    });
    return out;
  }
  function classIds() {
    var ids = carIds();
    return R3E.classes.filter(function (c) { return c.cars.some(function (id) { return ids.indexOf(id) >= 0; }); }).map(function (c) { return c.id; });
  }

  /* ---------------- Time ---------------- */
  /* Minutes that `zone` is behind UTC at a given moment (300 for US Eastern in winter). */
  function zoneOffset(zone, date) {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(date).forEach(function (x) { p[x.type] = Number(x.value); });
    return Math.round((date.getTime() - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)) / 60000);
  }
  /* A date and time on the wall clock in `zone`, as Unix seconds. */
  function toUnix(dateStr, timeStr, zone) {
    var d = dateStr.split('-').map(Number), t = timeStr.split(':').map(Number);
    var guess = Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1]);
    var off = zoneOffset(zone, new Date(guess));
    off = zoneOffset(zone, new Date(guess + off * 60000));
    return Math.round((guess + off * 60000) / 1000);
  }
  function addMinutes(timeStr, mins) {
    var t = timeStr.split(':').map(Number), total = (t[0] * 60 + t[1] + mins) % 1440;
    return ('0' + Math.floor(total / 60)).slice(-2) + ':' + ('0' + (total % 60)).slice(-2);
  }
  function showDate(d) { var p = d.split('-'); return p[1] + '/' + p[2] + '/' + p[0]; }
  /* Calendar dates show the weekday and the date (Thu 12/03/2026). */
  function longDate(d) {
    var p = d.split('-').map(Number);
    var day = new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    return day + ' ' + showDate(d);
  }
  function weekendOf(r) { return r.weekend || S.weekend; }
  /* Races each night: 1 for a single-race season, 2 or 3 for a multi-race season. */
  /* "Race 1" only when the night has more than one race; with a single race it is just "Race" (Matt 2026-12-05). */
  function raceName(i) { return raceCount() > 1 ? 'Race ' + i : 'Race'; }
  function raceCount() { return S.format && S.format.multi ? Math.min(3, Math.max(2, Number(S.format.races) || 2)) : 1; }
  /* Change the number of races: races beyond the count get length 0 (not run); a race that is switched on gets Race 1's length. */
  function setRaceCount(n) {
    S.format.multi = n > 1;
    S.format.races = n;
    [S.weekend].concat(S.rounds.map(function (r) { return r.weekend; })).forEach(function (w) {
      if (!w) return;
      [1, 2, 3].forEach(function (i) {
        var s = w['Race' + i];
        if (i > n) s.len = 0;
        else if (!Number(s.len)) { s.len = Number(w.Race1.len) || 20; s.unit = w.Race1.unit; }
      });
    });
  }
  /* When qualifying and Race 1 start, if practice and qualifying are timed in minutes. */
  function startTimes(r) {
    var w = weekendOf(r), out = { quali: '-', race: '-' };
    if (!r.time) return out;
    out.quali = addMinutes(r.time, Number(w.Practice.len));
    out.race = addMinutes(r.time, Number(w.Practice.len) + Number(w.Qualify.len) + Number(w.warmup));
    return out;
  }

  /* ---------------- Build one round's server file ---------------- */
  function sessionOut(s, isPractice, minutesOnly) {
    var timed = s.unit === 'M' || isPractice === true || minutesOnly === true;
    var o = { Duration: timed ? Number(s.len) : 0, Laps: timed ? 0 : (s.unit === 'L' ? Number(s.len) : 0) };
    if (Number(s.tod)) o.TimeOfDay = Number(s.tod);
    var type = isPractice ? 1 : Number(s.start);
    if (type) o.SessionType = type;
    o.Clouds = s.clouds.map(Number);
    return o;
  }
  function notRun(s) { var o = JSON.parse(JSON.stringify(s)); o.len = 0; return o; }
  function serverName(r) { return S.prefix + ' ' + r.id; }
  /* bans: the User IDs to blacklist, read from the Member Management list when the files are exported. */
  function buildRoundFile(r, bans) {
    var w = weekendOf(r), g = {}, id = Number(S.serverId);
    g.Id = id;
    g.Name = serverName(r);
    g.Password = S.noPassword ? '' : (r.password || S.password || '');   /* one password for the whole season (r.password only in a season made before that) */
    if (S.showBanner !== false) g.Thumbnail = SERVER_IMAGE;
    g.Experience = 2481;
    if (Number(S.preset)) g.DriveAssistPreset = Number(S.preset);
    ASSISTS.forEach(function (a) { if (Number(S.assists[a[0]])) g[a[0]] = Number(S.assists[a[0]]); });
    var sessions = {};
    if (Number(w.warmup)) sessions.WarmupDuration = Number(w.warmup);
    sessions.Qualify = sessionOut(w.Qualify, false, true);
    sessions.Practice = sessionOut(w.Practice, true);
    sessions.Race1 = sessionOut(w.Race1);
    sessions.Race2 = sessionOut(raceCount() >= 2 ? w.Race2 : notRun(w.Race2));
    sessions.Race3 = sessionOut(raceCount() >= 3 ? w.Race3 : notRun(w.Race3));
    var layout = { LayoutId: Number(r.layoutId), EventPackId: 0, Sessions: sessions };
    if (Number(w.multiplier)) layout.TimeOfDayMultiplier = Number(w.multiplier);
    g.TrackLayouts = [layout];
    function rule(key) { var v = Number(S.rules[key]); if (v || ALWAYS[key]) g[key] = v; }
    rule('ReverseStartOrderPlaces');
    g.Cars = carIds();
    var set = chosen();
    g.Liveries = [];
    g.Cars.forEach(function (cid) { car(cid).l.forEach(function (l) { if (set[l[0]]) g.Liveries.push(l[0]); }); });
    g.Liveries.sort(function (x, y) { return x - y; });   /* the server tool lists liveries in number order */
    ['MaxNumOfPlayers', 'FuelUsage', 'TireWear', 'TireTemperature', 'Damage', 'RaceFinishDuration', 'FlagRules', 'CutRules'].forEach(rule);
    g.StateReportInterval = 3000;
    g.CompressionLevel = 3;
    ['WreckerPrevention', 'MandatoryPitstop', 'NonReadyPitlaneStartDelay', 'StayInPracticeSessionIfEmpty', 'AllowPlayersJoinInQualifying',
      'StartingGridFromLeaderboards', 'CheckeredAfterTime', 'MaxPing', 'FixedSetup', 'MaxIncidentPoints', 'MinRating', 'MaxRating',
      'MinReputation', 'MaxReputation'].forEach(rule);
    /* The server goes online at this moment. No repeat. The end is one day later, as the server tool writes it. */
    var start = toUnix(r.date, r.time, S.zone);
    g.ScheduleStart = start;
    g.ScheduleEnd = start + 86400;
    g.ScheduleZone = S.zone;
    g.ScheduleOffset = zoneOffset(S.zone, new Date());
    rule('PreventFalseStart');
    rule('LiveUpdate');
    return {
      BackupTime: Math.round(Date.now() / 1000),
      GameSettings: [g],
      Motds: [{ Id: id, Message: S.motd || '' }],
      Bans: (bans || []).map(function (userId, i) { return { Id: i + 1, ProcessId: 0, UserId: Number(userId) }; }), Weights: [],
      Positions: [{ ProcessId: id, Users: [] }],
      PowerRestrictions: [],
      SpectatorWhitelist: [{ ProcessId: id, Users: [] }]
    };
  }

  /* ---------------- Checks before export ---------------- */
  function problemList() {
    var out = [], cars = carIds();
    function add(step, text) { out.push({ step: step, text: text }); }
    if (!String(S.prefix).trim()) add('season', 'Step 1: the server name is empty.');
    if (!Number(S.serverId)) add('season', 'Step 1: the server ID is missing.');
    if (!S.noPassword && !String(S.password).trim()) add('season', 'Step 1: the race password is empty. Type one, or tick No password.');
    if (!cars.length) add('cars', 'Step 2: no cars are chosen.');
    if (!races().length) add('calendar', 'Step 6: there are no rounds.');
    else if (!S.calendar.date) add('calendar', 'Step 6: the first round date is missing.');
    if (races().length && Number(S.points.dropWeeks) >= races().length) add('calendar', 'Step 6: Drop weeks (' + Number(S.points.dropWeeks) + ') has to be less than the number of rounds (' + races().length + ').');
    races().forEach(function (r, i) {
      var n = 'Round ' + (i + 1) + ': ', w = weekendOf(r), L = layoutIndex[r.layoutId];
      if (!r.time) add('calendar', n + 'the server online time is missing.');
      for (var q = 1; q <= raceCount(); q++) {
        if (!Number(w['Race' + q].len)) add(r.weekend ? 'calendar' : 'weekend', n + (raceCount() > 1 ? 'Race ' + q + ' has no length.' : 'no race has a length.'));
      }
      if (L && L.max && Number(S.rules.MaxNumOfPlayers) > L.max) {
        add('calendar', n + L.track + ' ' + L.layout + ' holds ' + L.max + ' cars, but max players is ' + S.rules.MaxNumOfPlayers + '.');
      }
    });
    return out;
  }
  function problems() { return problemList().map(function (p) { return p.text; }); }
  /* After a refused export or create, the sub-tabs with something missing show a red exclamation until it is fixed. */
  function flagSteps() {
    var ids = [];
    if (flagged) problemList().forEach(function (p) { if (ids.indexOf(p.step) < 0) ids.push(p.step); });
    RR.flagTabs(ids);
  }

  /* ---------------- Downloads ---------------- */
  var crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = [];
      for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  /* A plain .zip (files stored, not squeezed). files: [{ name, text }] */
  function makeZip(files) {
    var enc = new TextEncoder(), parts = [], central = [], offset = 0, now = new Date();
    var time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      var head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true);
      head.setUint16(10, time, true); head.setUint16(12, date, true); head.setUint32(14, crc, true);
      head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, name.length, true); head.setUint16(28, 0, true);
      parts.push(new Uint8Array(head.buffer), name, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var size = 0;
    central.forEach(function (p) { size += p.length; });
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }
  function download(blob, name) {
    var a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function slug(text) { return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function roundFileName(r, i) {
    var L = layoutIndex[r.layoutId] || { track: 'track', layout: '' };
    return 'round-' + ('0' + (i + 1)).slice(-2) + '-' + r.id + '-' + slug(L.track + ' ' + L.layout) + '.json';
  }
  function exportFiles(bans) {
    return races().map(function (r, i) { return { name: roundFileName(r, i), text: JSON.stringify(buildRoundFile(r, bans), null, 2) }; });
  }
  /* The blacklist: the IDs of every member ticked Blacklist in Member Management, lowest first. Read fresh from the Sheet each
     time. Resolves to null when the Sheet cannot be read, and the export is then stopped, because a file with an empty Bans
     list could let a blacklisted driver back in. */
  function readBans() {
    return RR.api('listMembers').then(function (res) {
      if (!res || !res.ok || !Array.isArray(res.members)) return null;
      return res.members.filter(function (m) { return m.blacklist; }).map(function (m) { return Number(m.id); })
        .sort(function (a, b) { return a - b; });
    });
  }

  /* ---------------- Small screen helpers ---------------- */
  function fill(node) {
    node.textContent = '';
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) node.appendChild(arguments[i]);
    return node;
  }
  function stack() {
    var s = el('div', 'rr-stack');
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) s.appendChild(arguments[i]);
    return s;
  }
  function panel(title) {
    var p = el('div', 'rr-panel rr-stack');
    if (title) p.appendChild(RR.heading(title));
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]);
    return p;
  }
  function note(text) { return RR.inline(el('p', 'rr-body'), text, true); }
  /* A dropdown tied to obj[key]. Numbers stay numbers. bad (optional) returns true when the choice fails a check. */
  function pick(label, options, obj, key, after, bad) {
    var box = RR.select(label, options, function (v) {
      obj[key] = isNaN(Number(v)) || v === '' ? v : Number(v);
      save();
      mark();
      if (after) after();
    }, obj[key]);
    function mark() { if (flagged && bad && bad()) box.setAttribute('aria-invalid', 'true'); else box.removeAttribute('aria-invalid'); }
    mark();
    return box;
  }
  /* A text box tied to obj[key]. o.bad (optional) returns true when the value fails a check. */
  function text(label, obj, key, o) {
    o = o || {};
    /* A date or time box sends a value after every typed digit (a month of "1" is already a date). Redrawing the page then would throw the
       cursor out of the box after one or two digits, so for these the value is kept at once and the redraw waits until the box is left. */
    var later = o.type === 'date' || o.type === 'time', pending = false;
    var box = RR.input({ label: label, value: obj[key], type: o.type, placeholder: o.placeholder, wide: o.wide, min: o.min, max: o.max, readOnly: o.readOnly,
      onChange: function (v) { obj[key] = o.type === 'number' ? Number(v) : v; save(); mark(); if (o.after) { if (later) pending = true; else o.after(); } } });
    if (later) box.querySelector('input').addEventListener('blur', function () {
      if (!pending) return;
      pending = false;
      setTimeout(function () { if (o.after) o.after(); }, 250);   /* after a click on a button has finished, so the click is not lost */
    });
    function mark() { if (flagged && o.bad && o.bad()) box.setAttribute('aria-invalid', 'true'); else box.removeAttribute('aria-invalid'); }
    mark();
    return box;
  }
  function noRaceLength(w) { for (var q = 1; q <= raceCount(); q++) if (!Number(w['Race' + q].len)) return true; return false; }
  function tooManyPlayers() {
    return races().some(function (r) { var L = layoutIndex[r.layoutId]; return L && L.max && Number(S.rules.MaxNumOfPlayers) > L.max; });
  }
  function zoneLabel(z) {
    var m = -zoneOffset(z, new Date()), a = Math.abs(m);
    return z.replace(/_/g, ' ') + ' (UTC' + (m < 0 ? '-' : '+') + ('0' + Math.floor(a / 60)).slice(-2) + ':' + ('0' + (a % 60)).slice(-2) + ')';
  }

  /* ---------------- Step 1: Season ---------------- */
  function drawSeason() {
    fill(RR.view('season'), stack(
      panel('Season',
        RR.row(text('Season name', S, 'name'), text('Server name', S, 'prefix', { wide: true, bad: function () { return !String(S.prefix).trim(); } })),
        note('Each round adds its own round ID to the end of the server name. Results are matched to the round by that ID.')),
      panel('Server',
        RR.row(text('Server ID', S, 'serverId', { type: 'number', bad: function () { return !Number(S.serverId); } }),
          RR.input({ label: 'Time zone', value: zoneLabel(S.zone), readOnly: true })),
        RR.row(
          text('Race password', S, 'password', { wide: true, readOnly: S.noPassword, bad: function () { return !S.noPassword && !String(S.password).trim(); } }),
          RR.checkbox('No password (public racing server)', function (v) { S.noPassword = v; if (v) S.password = ''; save(); drawSeason(); drawExport(); }, !!S.noPassword)),
        note('This is the current race password. It is written into every round file, shown in the Discord race day and server opens soon reminders, and drivers use it to join the server and to file a protest. You can change it any time with Change password in the list at the bottom of the Review step. Tick No password for a public server that anyone can join; the blacklist then keeps out anyone who is not allowed.'),
        RR.row(RR.checkbox('Show server banner', function (v) { S.showBanner = v; save(); }, S.showBanner !== false)),
        note('The server banner is the Race Club picture shown for the server in the RaceRoom game. It is the same picture in every file. Untick the box to leave it out.'),
        note('The server ID is the number of your server in the RaceRoom server tool. Every round is imported onto that one server.'),
        note('The server tool uses the time zone of this browser and it cannot be changed, so it is fixed here. Every server online time in the calendar is in this zone.')),
      panel('Message of the day',
        RR.textarea({ label: 'Message', value: S.motd, onChange: function (v) { S.motd = v; save(); } }),
        note('Shown to drivers when they join. The same message goes into every round.'))
    ));
  }

  /* ---------------- What RaceRoom gives away free ----------------
     A reference for the admin only: anything else is grayed, never blocked. Cars and tracks are by RaceRoom's own ids. Both Laguna Seca versions are listed
     because the free one is "WeatherTech Raceway Laguna Seca", and RaceRoom's list has a 1987 and a Modern version of it. */
  var FREE_CARS = {}, FREE_TRACKS = {}, freeOnly = false;
  var carSearch = '', searchFocus = false;   /* the words typed in the car list's search box */
  [13394, 8698, 4865, 1753, 1803, 1750, 1756, 1759, 1800, 252, 258, 1694, 1741, 1686].forEach(function (id) { FREE_CARS[id] = true; });
  [13532, 1855, 6657, 6340, 6009, 1771, 6053, 262, 1681].forEach(function (id) { FREE_TRACKS[id] = true; });
  /* The car's default picture, the small size (about 19 KB). It is drawn straight from the livery's own address, so it does not wait on anything: the car's default livery
     is used once RaceRoom's lookup has loaded, and until then (or if it cannot load) the car's first livery. Only cars in an open class are drawn, so only those are fetched.
     It is as tall as the check box, so a row does not change height. */
  function carPicture(id) {
    if (!RR.images) return null;
    var slot = el('span', 'rr-tree-car-slot'), first = car(id).l[0] && car(id).l[0][0];
    function put(livery) {
      slot.textContent = '';
      if (livery) slot.appendChild(RR.images.img('livery', livery, { size: 'small', className: 'rr-tree-car' }));
    }
    RR.images.ready().then(function () {
      var info = RR.images.info('car', id);
      put(info && info.defaultLivery ? info.defaultLivery : first);
    }, function () { put(first); });
    return slot;
  }
  function freeBox(redraw) {
    return RR.checkbox('Free content', function (v) { freeOnly = v; redraw(); }, freeOnly);
  }

  /* ---------------- Step 2: Classes and cars ---------------- */
  var openClasses = {}, openCars = {};
  function drawCars() {
    var set = chosen(), tree = el('div', 'rr-tree'), term = carSearch.trim().toLowerCase();
    function setLiveries(ids, on) {
      ids.forEach(function (id) { if (on) set[id] = 1; else delete set[id]; });
      S.liveries = Object.keys(set).map(Number);
      save();
      drawCars();
    }
    function toggle(open, key) {
      var b = el('button', 'rr-tree-toggle');
      b.type = 'button';
      b.setAttribute('aria-expanded', open[key] ? 'true' : 'false');
      b.setAttribute('aria-label', 'Show or hide');
      b.addEventListener('click', function () { open[key] = !open[key]; drawCars(); });
      return b;
    }
    R3E.classes.forEach(function (c) {
      /* A class is grayed only when none of its cars is free; inside it, each car that is not free is grayed. With the filter on, only the free ones are listed. */
      var classFree = c.cars.some(function (id) { return FREE_CARS[id]; }), listed = freeOnly ? c.cars.filter(function (id) { return FREE_CARS[id]; }) : c.cars;
      /* The search matches the class name (then all its cars are listed) or a car name (then only the matching cars are listed, and the class opens). */
      if (term && c.n.toLowerCase().indexOf(term) < 0) {
        listed = listed.filter(function (id) { return car(id).n.toLowerCase().indexOf(term) >= 0; });
        if (listed.length) openClasses[c.id] = true;
      }
      if (!listed.length) return;
      var all = [];
      listed.forEach(function (id) { car(id).l.forEach(function (l) { all.push(l[0]); }); });
      var on = all.filter(function (id) { return set[id]; }).length;
      tree.appendChild(add(el('div', 'rr-tree-row' + (classFree || freeOnly ? '' : ' rr-not-free')), toggle(openClasses, c.id),
        RR.checkbox(c.n, function (v) { setLiveries(all, v); }, on === all.length && on > 0, on > 0),
        el('span', 'rr-note rr-tree-count', listed.length + (listed.length === 1 ? ' car' : ' cars'))));
      if (!openClasses[c.id]) return;
      listed.forEach(function (id) {
        var k = car(id), ids = k.l.map(function (l) { return l[0]; });
        var n = ids.filter(function (x) { return set[x]; }).length, key = c.id + '-' + id;
        tree.appendChild(add(el('div', 'rr-tree-row rr-tree-l2' + (FREE_CARS[id] || freeOnly ? '' : ' rr-not-free')), toggle(openCars, key),
          RR.checkbox(k.n, function (v) { setLiveries(ids, v); }, n === ids.length && n > 0, n > 0),
          carPicture(id),
          el('span', 'rr-note rr-tree-count', n + ' / ' + ids.length + ' liveries')));
        if (!openCars[key]) return;
        k.l.forEach(function (l) {
          tree.appendChild(add(el('div', 'rr-tree-row rr-tree-l3'),
            RR.checkbox(l[1], function (v) { setLiveries([l[0]], v); }, !!set[l[0]])));
        });
      });
    });
    if (!tree.children.length) tree.appendChild(RR.empty(term ? 'No class or car matches that search.' : 'Nothing to show.'));
    var cars = carIds(), names = classIds().map(function (id) { return classById(id).n; });
    fill(RR.view('cars'), stack(
      RR.statRow([
        RR.stat('Classes', names.length, names.join(', ') || 'None chosen'),
        RR.stat('Cars', cars.length),
        RR.stat('Liveries', S.liveries.length)
      ]),
      listNote(),
      RR.row(RR.input({ label: 'Search', placeholder: 'Class or car name', value: carSearch, onChange: function (v) { carSearch = v; searchFocus = true; drawCars(); } }),
        freeBox(drawCars), RR.button('Clear all', function () { S.liveries = []; save(); drawCars(); })),
      tree));
    RR.refresh();
    /* The page is drawn again on every letter, so the cursor is put back in the search box. */
    if (searchFocus) {
      searchFocus = false;
      var box = document.querySelector('.rr-input input[placeholder="Class or car name"]');
      if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    }
  }

  /* ---------------- Step 3: Rules ---------------- */
  function drawRules() {
    /* The settings in groups, three to a row, so they can be found and read quickly. */
    var GROUPS = [
      ['Grid and sessions', ['MaxNumOfPlayers', 'ReverseStartOrderPlaces', 'StartingGridFromLeaderboards',
        'AllowPlayersJoinInQualifying', 'StayInPracticeSessionIfEmpty', 'NonReadyPitlaneStartDelay']],
      ['Car and wear', ['FuelUsage', 'TireWear', 'TireTemperature', 'Damage', 'MandatoryPitstop', 'FixedSetup']],
      ['Race rules', ['FlagRules', 'CutRules', 'PreventFalseStart', 'WreckerPrevention', 'MaxIncidentPoints',
        'RaceFinishDuration', 'CheckeredAfterTime']],
      ['Who can join', ['MinRating', 'MaxRating', 'MinReputation', 'MaxReputation', 'MaxPing']],
      ['Server', ['LiveUpdate']]
    ];
    var rules = el('div', 'rr-stack');
    GROUPS.forEach(function (grp) {
      var grid = RR.grid.apply(null, grp[1].map(function (key) {
        var r = RULES.filter(function (x) { return x[0] === key; })[0];
        return pick(r[1], r[2], S.rules, r[0], null, r[0] === 'MaxNumOfPlayers' ? tooManyPlayers : null);
      }));
      add(rules, add(el('div'), el('p', 'rr-subheading', grp[0])), grid);
    });
    /* Choosing a preset fills the seven boxes with what that preset forces.
       Changing any box afterwards turns the preset back to Custom. */
    function choosePreset() {
      var forced = PRESET_VALUES[Number(S.preset)];
      if (forced) Object.keys(forced).forEach(function (k) { S.assists[k] = forced[k]; });
      save();
      drawRules();
    }
    function assistChanged() {
      if (Number(S.preset)) { S.preset = 0; save(); drawRules(); }
    }
    var assistRow = RR.grid.apply(null, ASSISTS.map(function (a) { return pick(a[1], a[2], S.assists, a[0], assistChanged); }));
    var unknown = Number(S.preset) && !PRESET_VALUES[Number(S.preset)];
    fill(RR.view('rules'), stack(
      panel('Global server settings', rules),
      panel('Drive assists',
        RR.grid(pick('Preset', PRESETS, S, 'preset', choosePreset)),
        assistRow,
        unknown ? RR.notice('The values this preset forces are not recorded here yet, so the seven boxes may not match it. The server tool applies its own values for this preset on import.', 'important') : null,
        note('Changing any of the seven boxes turns the preset back to Custom.'))
    ));
  }

  /* ---------------- Step 4: Weekend format (also used for one round's own format) ---------------- */
  function weekendEditor(w, after) {
    function changed() { save(); if (after) after(); }
    var box = stack(RR.row(
      pick('Time multiplier', [[0, 'Off']].concat(range(1, 25)), w, 'multiplier', changed),
      text('Warmup minutes', w, 'warmup', { type: 'number', min: 0, after: changed })));
    SESSIONS.forEach(function (def) {
      var s = w[def[0]], isRace = def[0].indexOf('Race') === 0, weather = el('div', 'rr-form-row');
      /* Practice and Qualifying are timed in minutes only (a server cannot run them by laps). Only a race can be set in laps. */
      if (!isRace && s.unit !== 'M') s.unit = 'M';
      if (isRace && Number(def[0].slice(4)) > raceCount()) return;
      function drawWeather() {
        fill(weather, RR.select('Set all', [['', 'Mixed']].concat(CLOUDS), function (v) {
          if (v === '') return;
          s.clouds = [0, 0, 0, 0, 0].map(function () { return Number(v); });
          changed();
          drawWeather();
        }, s.clouds.every(function (c) { return c === s.clouds[0]; }) ? s.clouds[0] : ''));
        TIMES.forEach(function (t) {
          weather.appendChild(RR.select(t[1], CLOUDS, function (v) { s.clouds[t[0]] = Number(v); changed(); drawWeather(); }, s.clouds[t[0]]));
        });
      }
      drawWeather();
      box.appendChild(panel(isRace ? raceName(Number(def[0].slice(4))) : def[1],
        RR.row(
          text('Length', s, 'len', { type: 'number', min: 0, after: changed, bad: isRace ? function () { return noRaceLength(w); } : null }),
          isRace ? pick('In', [['M', 'Minutes'], ['L', 'Laps']], s, 'unit', changed) : null,
          def[0] === 'Practice' ? null : pick('Start', isRace ? RACE_START : QUALI_START, s, 'start', changed),
          pick('Starts at', TIMES, s, 'tod', changed)),
        weather,
        isRace ? note(raceCount() > 1 ? 'Every race needs a length. The number of races is set in Season format.' : 'The race needs a length.') : null));
    });
    return box;
  }
  function formatPanel() {
    var f = S.format, multi = raceCount() > 1;
    return panel('Season format',
      RR.row(RR.select('Races each night', [[1, 'Single race'], [2, 'Multi-race: 2 races'], [3, 'Multi-race: 3 races']], function (v) {
        setRaceCount(Number(v));
        save();
        drawAll();
      }, raceCount())),
      note(multi
        ? 'A season is either single-race or multi-race, never both. Every race scores points and a night\'s points are its races added together. Pole is given once per night; fastest lap and clean race in each race. The bonus values are set in the Points step.'
        : 'One race each night. Choose a multi-race format to run two or three races a night.'));
  }
  function drawWeekend() {
    fill(RR.view('weekend'), stack(
      formatPanel(),
      note('This is the weekend every round starts from. Any round can be given its own format in the Calendar step.'),
      weekendEditor(S.weekend)));
  }

  /* ---------------- Step 5: Points ---------------- */
  /* The Race Club table every new class starts with: 30, 25, then 23 down to 1. */
  var DEFAULT_POINTS = '30, 25, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1';
  function drawPoints() {
    var tables = panel('Points per class');
    var ids = classIds();
    if (!ids.length) tables.appendChild(note('Choose cars in step 2 first. Each class gets its own points table.'));
    ids.forEach(function (id) {
      if (!S.points.tables[id]) S.points.tables[id] = DEFAULT_POINTS;
      tables.appendChild(RR.row(text(classById(id).n, S.points.tables, id, { wide: true })));
    });
    tables.appendChild(note('Points for 1st place, 2nd place and so on, with commas between them. Every race that scores uses this table.'));
    fill(RR.view('points'), stack(tables,
      panel('Bonuses',
        RR.row(text('Pole', S.points, 'pole', { type: 'number', min: 0 }), text('Fastest lap', S.points, 'fastestLap', { type: 'number', min: 0 }),
          text('Clean race', S.points, 'clean', { type: 'number', min: 0 })),
        note('A bonus of 0 is switched off. Clean race means no incident points in that race. In a multi-race season pole is given once per night, and fastest lap and clean race in each race. Points are saved with the season now and used when results are connected.'))));
    save();
  }

  /* ---------------- Step 6: Calendar ---------------- */
  var addTrack = null, addLayout = null;
  function newRoundId() {
    var id;
    do { id = String(1000000 + Math.floor(Math.random() * 9000000)); }
    while (S.rounds.some(function (r) { return r.id === id; }));
    return id;
  }
  function drawCalendar() {
    if (!R3E.tracks.some(function (t) { return t.id === addTrack; })) { addTrack = R3E.tracks[0].id; addLayout = R3E.tracks[0].l[0].id; }
    var track = R3E.tracks.filter(function (t) { return t.id === addTrack; })[0];
    function changed() { setDates(); save(); drawCalendar(); }
    /* Tracks that are not free with the game are grayed (and hidden by the filter), but every one can still be chosen. */
    var shownTracks = freeOnly ? R3E.tracks.filter(function (t) { return FREE_TRACKS[t.id]; }) : R3E.tracks;
    if (shownTracks.length && !shownTracks.some(function (t) { return t.id === addTrack; })) { addTrack = shownTracks[0].id; addLayout = shownTracks[0].l[0].id; track = shownTracks[0]; }
    var adder = panel('Add to the calendar', RR.row(
      RR.select('Track', shownTracks.map(function (t) { return [t.id, t.n, FREE_TRACKS[t.id] || freeOnly ? '' : 'rr-dim']; }), function (v) {
        addTrack = Number(v);
        addLayout = R3E.tracks.filter(function (t) { return t.id === addTrack; })[0].l[0].id;
        drawCalendar();
      }, addTrack),
      RR.select('Layout', track.l.map(function (l) { return [l.id, l.n + ' (' + l.m + ' cars)']; }), function (v) { addLayout = Number(v); }, addLayout),
      RR.button('Add round', function () {
        S.rounds.push({ id: newRoundId(), layoutId: addLayout, date: '', time: S.calendar.time, weekend: null });
        changed();
      }),
      RR.button('Add bye week', function () {
        S.rounds.push({ id: newRoundId(), bye: true, date: '' });
        changed();
      }),
      freeBox(drawCalendar)),
      note('A bye week takes a place in the calendar, so the rounds after it move back by one gap. It has no race and no server file.'));
    var dates = panel('Dates', RR.row(
      text('First round', S.calendar, 'date', { type: 'date', after: changed, bad: function () { return races().length > 0 && !S.calendar.date; } }),
      text('Server online', S.calendar, 'time', { type: 'time', after: function () {
        S.rounds.forEach(function (r) { if (!r.bye) r.time = S.calendar.time; });
        save();
        drawCalendar();
      } }),
      pick('Every', [[1, 'Week'], [2, 'Second week'], [3, 'Third week'], [4, 'Fourth week']], S.calendar, 'gap', changed),
      text('Drop weeks', S.points, 'dropWeeks', { type: 'number', min: 0 })),
      note('Every date below is worked out from the first round and the gap, in calendar order. Changing the server online time here sets it for every round; one round can still be given a different time below. Drop weeks is how many of a driver\'s lowest rounds are not counted in the season total (0 is off).'));
    var list = stack();
    if (!S.rounds.length) list.appendChild(RR.empty('Nothing in the calendar yet. Pick a track and layout, then Add round.'));
    S.rounds.forEach(function (r, i) {
      function move(by) {
        var j = i + by;
        if (j < 0 || j >= S.rounds.length) return;
        S.rounds.splice(j, 0, S.rounds.splice(i, 1)[0]);
        changed();
      }
      var dateBox = RR.input({ label: 'Date', value: r.date ? longDate(r.date) : 'Set the first round date', readOnly: true });
      var order = [RR.button('Up', function () { move(-1); }), RR.button('Down', function () { move(1); }),
        RR.button('Remove', function () { S.rounds.splice(i, 1); changed(); })];
      if (r.bye) {
        list.appendChild(panel('Bye week', RR.row(dateBox, order[0], order[1], order[2]), note('No race this week.')));
        return;
      }
      var L = layoutIndex[r.layoutId] || { track: 'Unknown track', layout: '', max: 0 }, times = el('p', 'rr-body');
      function showTimes() {
        var t = startTimes(r);
        times.textContent = 'Server name: ' + serverName(r) + ' \u00B7 Qualifying starts ' + t.quali + ' \u00B7 ' + raceName(1) + ' starts ' + t.race;
      }
      showTimes();
      list.appendChild(panel('Round ' + roundNo(r) + ' \u00B7 ' + L.track + ' \u00B7 ' + L.layout,
        RR.row(
          dateBox,
          text('Server online', r, 'time', { type: 'time', after: showTimes, bad: function () { return !r.time; } }),
          order[0], order[1], order[2]),
        times,
        L.max && Number(S.rules.MaxNumOfPlayers) > L.max
          ? RR.notice('This layout holds ' + L.max + ' cars, but max players is ' + S.rules.MaxNumOfPlayers + '.', 'important') : null,
        RR.row(RR.checkbox('Own weekend format for this round', function (on) {
          r.weekend = on ? JSON.parse(JSON.stringify(S.weekend)) : null;
          save();
          drawCalendar();
        }, !!r.weekend)),
        r.weekend ? weekendEditor(r.weekend, showTimes) : null));
    });
    fill(RR.view('calendar'), stack(listNote(), adder, dates, list));
    RR.refresh();
  }

  /* ---------------- The season in the Google Sheet ---------------- */
  /* The wizard only starts a season. Create season saves it to the Sheet as the running season (one at a time) and that is the season: it is never
     saved again or loaded back. The seasons already in the Sheet are listed under the buttons as soon as the page opens. */
  var sheetNote = null, sheetSeasons = null, sheetBusy = false;
  var SHEET_ERRORS = {
    'no-address': 'The site is missing its service address (js/config.js).',
    'unreachable': 'The service could not be reached. Check your connection and try again.',
    'bad-season': 'The season needs a name before it can be created.',
    'bad-drop': 'Drop weeks has to be less than the number of rounds.',
    'not-found': 'That season is no longer in the Sheet.',
    'has-results': 'Not deleted. This season already has race results in the Sheet.',
    'empty-password': 'Type a password, or tick No password.',
    'password-too-long': 'The password is too long. Keep it under 80 characters.',
    'signed-out': 'Your log in has ended. Log in again.'
  };
  function sheetError(res) {
    if (res.error === 'round-ids-taken') return 'Not created. Round ID ' + res.ids.join(', ') + ' already belongs to a season in the Sheet. Remove that round here and add it again to give it a new ID.';
    if (res.error === 'bad-round-ids') return 'Not created. These round IDs are not valid: ' + res.ids.join(', ') + '.';
    if (res.error === 'season-running') return 'Not created. "' + res.name + '" (' + res.seasonId + ') is still running. End it on the [Results page, Season tab](league-management.html#season), or delete it first.';
    return SHEET_ERRORS[res.error] || 'The service answered: ' + (res.detail || res.error || 'nothing') + '.';
  }
  function sheetDone(text, kind) { sheetBusy = false; sheetNote = { text: text, kind: kind || 'ok' }; drawExport(); }
  /* The season that is running now (Status Active), or undefined. A new season cannot be created while one is running. */
  function runningSeason() { return (sheetSeasons || []).filter(function (s) { return s.status === 'Active'; })[0]; }
  function createSeason() {
    if (sheetBusy) return;
    var left = problems();
    if (left.length) {
      /* Refused: the steps that need attention get a red mark, and their boxes a red border, until fixed. */
      flagged = true;
      sheetNote = { text: 'Not created. Fix the ' + left.length + ' item(s) under Checks first. The steps that need attention have a red mark.', kind: 'error' };
      drawAll();
      return;
    }
    flagged = false;
    var layouts = {};
    races().forEach(function (r) { var L = layoutIndex[r.layoutId]; if (L) layouts[r.layoutId] = { track: L.track, layout: L.layout }; });
    sheetBusy = true; sheetNote = { text: 'Creating the season in the Sheet...', kind: 'info' }; drawExport();
    RR.api('saveSeason', { season: S, layouts: layouts, classes: classIds().map(function (id) { return classById(id).n; }) }).then(function (res) {
      if (!res || !res.ok) { sheetDone(sheetError(res || {}), 'error'); listFromSheet(true); return; }
      sheetDone('Created. ' + S.name + ' is the running season, saved in the Sheet as ' + res.seasonId + ' with ' + res.rounds + ' round(s). Export its server files from the list below. Add your context and write the season preview on the [News Editor, Story writer tab](news-editor.html#context).');
      listFromSheet(true);
    });
  }
  function deleteFromSheet(seasonId, name) {
    if (sheetBusy) return;
    sheetBusy = true; sheetNote = { text: 'Deleting "' + name + '" from the Sheet...', kind: 'info' }; drawExport();
    RR.api('deleteSeason', { seasonId: seasonId }).then(function (res) {
      if (!res || !res.ok) { sheetDone(sheetError(res || {}), 'error'); return; }
      if (sheetSeasons) sheetSeasons = sheetSeasons.filter(function (x) { return x.seasonId !== seasonId; });
      sheetDone('Deleted "' + name + '" (' + seasonId + ') from the Sheet.');
    });
  }
  /* Reads the season list from the Sheet. keepNote: leave the message on screen (used right after Create season). */
  function listFromSheet(keepNote) {
    if (sheetBusy && keepNote !== true) return;
    sheetBusy = true;
    if (keepNote !== true) sheetNote = null;
    drawExport();
    RR.api('listSeasons').then(function (res) {
      if (!res || !res.ok) { sheetDone(sheetError(res || {}), 'error'); return; }
      sheetSeasons = res.seasons;
      sheetBusy = false; drawExport();
    });
  }
  /* Downloads one saved season's server files (one zip). The season is read from the Sheet, checked, then built with the same code as the wizard's own season. */
  function exportFromSheet(seasonId, name) {
    if (sheetBusy) return;
    sheetBusy = true; sheetNote = { text: 'Reading "' + name + '" from the Sheet...', kind: 'info' }; drawExport();
    Promise.all([RR.api('loadSeason', { seasonId: seasonId }), readBans()]).then(function (got) {
      var res = got[0], bans = got[1];
      if (!res || !res.ok || !res.season || res.season.version !== 1) { sheetDone(sheetError(res || {}), 'error'); return; }
      if (!bans) { sheetDone('Nothing was exported. The blacklist could not be read from the Sheet. Check that you are logged in and try again.', 'error'); return; }
      var mine = S, files = null, left = [];
      try {
        S = res.season; tidy();
        left = problems();
        if (!left.length) files = { zip: makeZip(exportFiles(bans)), file: slug(S.name || 'season') + '-server-files.zip', n: races().length };
      } finally { S = mine; }
      if (!files) { sheetDone('Nothing was exported. "' + name + '" has ' + left.length + ' item(s) that are not filled in: ' + left.join(' '), 'error'); return; }
      download(files.zip, files.file);
      sheetDone('Downloaded ' + files.n + ' round file(s) for "' + name + '" in one zip. Blacklist: ' + bans.length + (bans.length === 1 ? ' member.' : ' members.') + ' The zip contains your server password. Keep it on your computer.');
    });
  }
  /* Change password: opens a small window for one season. It shows the season's current password, takes a new one (or No password), and saves it
     for the whole season. Protests use the new password at once; the racing server must be changed to match by hand. */
  function changePassword(s) {
    if (sheetBusy) return;
    var win = RR.modal('Change password: ' + s.name), form = { password: '', noPassword: false }, msg = null;
    function draw() {
      win.body.innerHTML = '';
      var pw = RR.input({ label: 'Race password', value: form.password, wide: true, readOnly: form.noPassword, onChange: function (v) { form.password = v; } });
      var no = RR.checkbox('No password (public racing server)', function (on) { form.noPassword = on; if (on) form.password = ''; draw(); }, form.noPassword);
      /* Both buttons save the password first. Export new file then also downloads the season's files (.zip) with that password in them. */
      function store(exportAfter) {
        form.password = form.password.trim();
        RR.api('changePassword', { seasonId: s.seasonId, password: form.password, noPassword: form.noPassword }).then(function (res) {
          if (!res || !res.ok) { msg = { text: sheetError(res || {}), kind: 'error' }; draw(); return; }
          win.close();
          sheetDone('Password changed for "' + s.name + '" (' + s.seasonId + '). Change the racing server to the same password. ' + (form.noPassword ? 'Protests no longer ask for one.' : 'Protests now use the new password.'), 'ok');
          if (exportAfter) exportFromSheet(s.seasonId, s.name);
        });
      }
      function ready() {
        if (form.noPassword || form.password.trim()) return true;
        msg = { text: 'Type a password, or tick No password.', kind: 'error' }; draw(); return false;
      }
      var save = RR.arm(RR.button('Save password', null, true, 'check'), '', 'Confirm new password for "' + s.name + '"', function () { store(false); }, ready);
      var exp = RR.arm(RR.button('Export new file (.zip)', null, false, 'download'), '', 'Confirm save and export for "' + s.name + '"', function () { store(true); }, ready);
      win.body.appendChild(pw); win.body.appendChild(no);
      if (msg) win.body.appendChild(RR.message(msg));
      win.body.appendChild(note('This is the current race password. Every later Discord reminder and protest uses it at once; change the racing server to match. Export new file (.zip) saves the password and downloads the files of the season with it. Drivers already in the server keep racing until they leave; anyone joining needs the new password.'));
      win.body.appendChild(RR.row(save, exp));
    }
    draw();
    RR.api('loadSeason', { seasonId: s.seasonId }).then(function (res) {
      if (res && res.ok && res.season) { form.noPassword = res.season.noPassword === true; form.password = String(res.season.password || ''); draw(); }
    });
  }
  function sheetPanel() {
    var running = runningSeason();
    var create = RR.arm(RR.button('Create season', null, false, 'create'), '', 'Confirm create season', createSeason);
    if (running) { create.disabled = true; create.setAttribute('data-rr-tip', '"' + running.name + '" is still running'); }
    var p = panel('Google Sheet', RR.row(
      create,
      RR.arm(RR.button('Reset wizard', null, false, 'startover'), '', 'Confirm reset wizard', function () {
        S = newSeason(); flagged = false; sheetNote = null; drawAll();
      })));
    if (running) p.appendChild(note('"' + running.name + '" (' + running.seasonId + ') is the running season. To start a new season, end it on the [Results page, Season tab](league-management.html#season), or delete it in the list below (only possible while it has no race results; the Delete button is greyed out once it has).'));
    if (sheetNote) p.appendChild(RR.message(sheetNote));
    if (sheetSeasons) {
      p.appendChild(RR.table([
        { key: 'name', label: 'Season' }, { key: 'id', label: 'Season ID' }, { key: 'status', label: 'Status' },
        { key: 'first', label: 'First round' }, { key: 'rounds', label: 'Rounds', num: true }, { key: 'saved', label: 'Created' },
        { key: 'by', label: 'Created by' }, { key: 'act', label: '' }
      ], sheetSeasons.map(function (s) {
        var remove = RR.arm(RR.button('Delete', null, false, 'trash'), '', 'Confirm delete "' + s.name + '"', function () { deleteFromSheet(s.seasonId, s.name); });
        if (s.canDelete === false) { remove.disabled = true; remove.setAttribute('data-rr-tip', 'This season has race results, so it cannot be deleted'); }   /* greyed out: the Sheet refuses it too */
        var exp = RR.button('Export season (.zip)', function () { exportFromSheet(s.seasonId, s.name); });
        var chg = RR.button('Change password', function () { changePassword(s); });
        return { cells: { name: s.name, id: s.seasonId, status: s.status, first: s.firstRound ? longDate(s.firstRound) : '-',
          rounds: s.rounds, saved: s.saved, by: s.savedBy, act: RR.row(exp, chg, remove) } };
      }), 'No seasons are in the Sheet yet.'));
    } else {
      p.appendChild(note('Reading the seasons in the Sheet...'));
    }
    p.appendChild(note('Create season makes the season live once everything under Checks is filled in, and it can be done only while no other season is running. A season is never changed after it is created. Results are matched to a round by its round ID, so create the season before its first race. Export season (.zip) in the list gives the server files, with the season password in them.'));
    return p;
  }

  /* ---------------- Step 7: Review and export ---------------- */
  function drawExport() {
    var issues = problems(), checks = panel('Checks');
    if (!issues.length) checks.appendChild(RR.notice('Everything needed for the export is filled in.', 'ok'));
    issues.forEach(function (t) { checks.appendChild(RR.notice(t, 'important')); });
    var status = el('p', 'rr-body', (window.RR_ADMIN && window.RR_ADMIN.lastStatus) || '');
    if (window.RR_ADMIN) window.RR_ADMIN.lastStatus = '';
    var rows = S.rounds.map(function (r) {
      if (r.bye) return { cells: { n: 'Bye week', track: '-', date: r.date ? longDate(r.date) : '-', online: '-', race: '-', id: '-', own: '-' } };
      var L = layoutIndex[r.layoutId] || { track: '-', layout: '' }, t = startTimes(r);
      return { cells: { n: 'Round ' + roundNo(r), track: RR.cell(L.track, L.layout), date: r.date ? longDate(r.date) : '-', online: r.time || '-',
        race: t.race, id: r.id, own: r.weekend ? 'Own' : 'Season' } };
    });
    fill(RR.view('export'), stack(
      checks,
      panel('Before each race',
        note('1. Import that round\'s file in the server tool (Manage Server Settings, Choose File, Import Settings).'),
        note('2. Check the results address is still filled in under Automated Race Results Uploading. It is not part of the file.'),
        note('3. Start the server before the online time. It goes online by itself at that time.')),
      panel('Rounds', RR.table([
        { key: 'n', label: 'Round' }, { key: 'track', label: 'Track' }, { key: 'date', label: 'Date' }, { key: 'online', label: 'Server online' },
        { key: 'race', label: raceName(1) + ' starts' }, { key: 'id', label: 'Round ID' }, { key: 'own', label: 'Weekend format' }
      ], rows, 'No rounds yet.')),
      sheetPanel()
    ));
    RR.refresh();
    flagSteps();
  }

  function drawAll() { drawSeason(); drawCars(); drawRules(); drawWeekend(); drawPoints(); drawCalendar(); drawExport(); RR.refresh(); flagSteps(); }
  /* Steps that depend on other steps are redrawn when you open them. */
  window.addEventListener('hashchange', function () {
    var at = location.hash.replace('#', '');
    if (at === 'points') drawPoints();
    if (at === 'calendar') drawCalendar();
    if (at === 'export') drawExport();
  });

  /* For checking the exporter from the browser console or a test. */
  window.RR_ADMIN = {
    season: function () { return S; },
    load: function (season) { S = season; tidy(); save(); drawAll(); },
    listSource: function () { return listSource; },
    buildRoundFile: buildRoundFile,
    newSeason: newSeason
  };

  tidy();
  drawAll();
  listFromSheet();   /* the seasons already in the Sheet are listed under the buttons */
  /* Then try for the newest car and track list, and redraw the steps that use it. */
  loadLiveList(function () { drawCars(); drawPoints(); drawCalendar(); drawExport(); RR.refresh(); });
})();
