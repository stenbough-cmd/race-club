/* Race Club admin: Stewarding.
   Protests tab: every protest of a season (filed with the league password on the public Protest page). Open one to read it, then dismiss
   it or give 1, 3 or 5 points, or a DSQ (a DSQ needs a comment). Penalties given in the game are final; this is only for what the game
   cannot see. The filer's own words are shown here and are never public. Everything else, including your comment, is public.
   A ruling can be reopened: the penalty is cancelled by a new record, the old one stays on the Penalties tab.
   Car and class tab: a driver who raced in another car or class than the one they first raced in the season. This is checked as soon as
   a results file is uploaded (waiting rounds included), and the tab shows a red exclamation until every one is decided. Points only ever count
   in the first class, so results in another class are left out automatically; you decide whether to DSQ the night (needs a comment) or leave it.
   Protests and car and class changes are read together in one request when the page opens and after a change made here (never on a timer).
   Built only from the shared builders in raceroom-shell.js (RR.*). */
(function () {
  'use strict';
  var RR = window.RR;
  var el = RR.el, add = RR.add;
  var viewP = RR.view('protests'), viewF = RR.view('policy');

  var data = null, busy = false, failed = false, seasonId = '', message = null, openId = '', openFlag = '', form = null;

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function problem(res) {
    var e = res && res.error;
    if (e === 'comment-needed') return 'A DSQ needs a comment of at least 10 characters. It is shown publicly.';
    if (e === 'already-ruled') return 'This protest was already ruled on. Reopen it first.';
    if (e === 'already-decided') return 'This was already decided. Undo it first.';
    if (e === 'bad-penalty') return 'Choose what to do first.';
    if (e === 'season-ended') return 'This season has ended, so rulings are locked. Reopen it on the [Results page, Season tab](league-management.html#season), first.';
    return 'Could not do that. Try again.';
  }
  function publishNote(res) {
    if (!res || res.published === undefined) return '';
    if (res.published) return ' The website data was updated; GitHub Pages shows it in 1 to 2 minutes.';
    return res.publishError ? ' The website data was NOT updated: ' + res.publishError : ' The website data was not updated because GitHub is not set up yet.';
  }
  function done(text, res) {
    message = { text: text + publishNote(res), kind: res && res.published === false && res.publishError ? 'important' : 'ok' };
    openId = ''; openFlag = ''; form = null;
    load();
  }

  function load() {
    if (busy) return;
    busy = true; failed = false; draw();
    RR.api('listStewarding', { seasonId: seasonId }).then(function (res) {
      busy = false;
      if (res && res.ok) {
        data = res; seasonId = res.seasonId;
        var open = res.protests.filter(function (p) { return p.status !== 'Ruled'; }).length;
        var flags = res.flags.filter(function (f) { return f.state === 'open'; }).length;
        RR.flagTabs([open ? 'protests' : '', flags ? 'policy' : ''].filter(function (x) { return x; }));
      } else failed = true;
      draw();
    });
  }

  function statusText(p) {
    if (p.status === 'Ruled') return p.outcome === 'Dismissed' ? 'Dismissed' : 'Penalty: ' + p.penaltyWords;
    return p.status === 'Reviewing' ? 'Reviewing' : 'Filed';
  }

  /* ---------------- Protests ---------------- */
  function ruleForm(p) {
    if (!form || form.id !== p.id) form = { id: p.id, choice: '', comment: '' };
    var box = el('div', 'rr-stack');
    box.appendChild(RR.select('Ruling', [['', 'Choose'], ['dismiss', 'Dismiss the protest'], ['1', '1 point (light, or a self report)'], ['3', '3 points (medium)'], ['5', '5 points (severe)'], ['dsq', 'DSQ for this race']],
      function (v) { form.choice = v; }, form.choice));
    box.appendChild(RR.textarea({ label: 'Your comment (shown publicly, up to 400 characters; needed for a DSQ)', value: form.comment, onChange: function (v) { form.comment = v.slice(0, 400); } }));
    var go = RR.button('Save ruling', null, false, 'steward');
    RR.arm(go, '', 'Confirm: save this ruling', function () {
      var c = form.choice;
      RR.api('ruleProtest', { protestId: p.id, outcome: c === 'dismiss' ? 'dismiss' : 'penalty', penalty: c === 'dismiss' ? '' : c, comment: form.comment }).then(function (res) {
        if (res && res.ok) {
          done('Ruling saved for round ' + p.round + '.' + (res.noResult ? ' The driver has no result in this round, so no points could be taken. The ruling is saved and the public table says so.' : res.unserved > 0 ? ' Only ' + res.taken + ' of the ' + res.due + ' points could be taken: the driver scored ' + res.taken + ' that night. The rest is not served and the public table says so.' : ''), res);
          if (res.unserved > 0) message.kind = 'important';
        } else { message = { text: problem(res), kind: 'error' }; draw(); }
      });
    }, function () {
      if (!form.choice) { message = { text: 'Choose what to do first.', kind: 'error' }; draw(); return false; }
      if (form.choice === 'dsq' && form.comment.trim().length < 10) { message = { text: problem({ error: 'comment-needed' }), kind: 'error' }; draw(); return false; }
      return true;
    });
    var row = [go];
    if (p.status === 'Filed') {
      row.push(RR.confirmButton('Mark as reviewing', 'Confirm: mark as reviewing', function () {
        RR.api('reviewProtest', { protestId: p.id }).then(function (res) {
          if (res && res.ok) { message = { text: 'Marked as reviewing.', kind: 'ok' }; load(); } else { message = { text: problem(res), kind: 'error' }; draw(); }
        });
      }));
    }
    box.appendChild(RR.row.apply(null, row));
    return box;
  }

  function protestPanel(p) {
    var box = el('div', 'rr-panel rr-stack');
    box.appendChild(RR.heading('Round ' + p.round + ' · race ' + p.race + ' · lap ' + p.lap));
    box.appendChild(RR.row(RR.kv('Filed by', RR.nameText(p.byName)), RR.kv(p.self ? 'Hit' : 'Against', RR.nameText(p.againstName)), RR.kv('Reason', p.reason), RR.kv('Filed', p.filed || '-')));
    box.appendChild(RR.row(RR.kv('Status', statusText(p)), RR.kv('Penalty would land on', RR.nameText(p.targetName))));
    if (p.self) box.appendChild(el('p', 'rr-body', 'This is a self report: the driver says they caused the contact. A penalty lands on the driver who filed it. You can raise it to a DSQ for intentional wrecking.'));
    box.appendChild(el('h3', 'rr-card-title', 'What the driver wrote'));
    box.appendChild(el('p', 'rr-body', p.narrative || '-'));
    box.appendChild(el('p', 'rr-body', 'Only you see this. It is never published.'));
    if (p.status === 'Ruled') {
      box.appendChild(RR.row(RR.kv('Ruled', (p.ruled || '-') + (p.ruledBy ? ' by ' + p.ruledBy : '')), RR.kv('Your comment', p.comment || '-')));
      var re = RR.button('Reopen', null, false);
      RR.arm(re, '', 'Confirm reopen: the penalty is cancelled and the protest is open again', function () {
        RR.api('reopenProtest', { protestId: p.id }).then(function (res) {
          if (res && res.ok) done('The protest was reopened.', res); else { message = { text: problem(res), kind: 'error' }; draw(); }
        });
      });
      box.appendChild(RR.row(re));
    } else box.appendChild(ruleForm(p));
    if (p.history) {
      box.appendChild(el('h3', 'rr-card-title', 'History'));
      p.history.split('\n').forEach(function (line) { box.appendChild(el('p', 'rr-body', line)); });
    }
    box.appendChild(RR.row(RR.button('Close', function () { openId = ''; form = null; draw(); })));
    return box;
  }

  function drawProtests() {
    viewP.textContent = '';
    var refresh = RR.button(busy ? 'Reading...' : 'Refresh', load);
    if (busy) refresh.disabled = true;
    var box = add(el('div', 'rr-panel rr-stack'), RR.heading('Protests'),
      RR.inline(el('p', 'rr-body'), 'Drivers file a protest on the [Protest page](protest.html) with the race password, until 12 hours after the round’s scheduled start. Nothing in the game is changed by a ruling; points are taken off the season total.', true));
    if (failed) box.appendChild(RR.notice('Could not reach the Sheet. Try again.', 'error'));
    else if (data === null) box.appendChild(RR.notice('Reading the Sheet...', 'info'));
    else if (!data.seasons.length) box.appendChild(RR.empty('No seasons are saved in the Sheet yet.'));
    else {
      if (data.ended) box.appendChild(RR.notice('This season has ended. Rulings are locked until you reopen it.', 'important'));
      var pick = RR.select('Season', data.seasons.map(function (s) { return [s.seasonId, s.name + (s.status ? ' (' + s.status + ')' : '')]; }),
        function (v) { seasonId = v; openId = ''; form = null; message = null; load(); }, seasonId);
      /* Posts every penalty ruling that is not on Discord yet, together (one post per round). Rulings are never posted by themselves; a dismissed protest is never posted. */
      var waitingPost = data.rulingsWaiting || 0;
      var announce = RR.confirmButton('Announce rulings', 'Confirm: post the waiting rulings to Discord', function () {
        RR.api('announceRulings', { seasonId: seasonId }).then(function (r) {
          var why = { 'no-webhook': 'The Discord announcements webhook is not set yet ([Discord page, Channels tab](discord.html#channels)).', 'no-rulings': 'No ruling is waiting: every penalty ruling is already on Discord.', discord: 'Discord did not accept the post. Check the webhook.' };
          if (r && r.ok) { message = { text: 'Posted to Discord: ' + plural(r.rulings, 'ruling', 'rulings') + ' in ' + plural(r.posts, 'post', 'posts') + '.', kind: 'ok' }; load(); }
          else { message = { text: 'Not posted. ' + ((r && why[r.error]) || 'Try again.'), kind: 'error' }; draw(); }
        });
      });
      if (!waitingPost) announce.disabled = true;
      box.appendChild(RR.row(pick, refresh, announce));
      if (message) box.appendChild(RR.message(message));
      var open = data.protests.filter(function (p) { return p.status !== 'Ruled'; }).length;
      box.appendChild(el('p', 'rr-body', (open ? plural(open, 'protest is', 'protests are') + ' waiting for a ruling.' : 'No protest is waiting.') +
        (waitingPost ? ' ' + plural(waitingPost, 'penalty ruling is', 'penalty rulings are') + ' not on Discord yet.' : '')));
      box.appendChild(RR.table([
        { key: 'round', label: 'Round', sorted: true }, { key: 'race', label: 'Race', num: true }, { key: 'lap', label: 'Lap', num: true },
        { key: 'by', label: 'Filed by' }, { key: 'against', label: 'Against' }, { key: 'reason', label: 'Reason' }, { key: 'status', label: 'Status' }, { key: 'act', label: '' }
      ], data.protests.map(function (p) {
        var act = RR.button(p.status === 'Ruled' ? 'View' : 'Rule', function () { openId = p.id; form = null; message = null; draw(); });
        return { cells: { round: 'Round ' + p.round, race: p.race, lap: p.lap, by: RR.cell(p.byName), against: RR.cell(p.againstName, p.self ? 'self report' : ''),
          reason: p.reason, status: statusText(p), act: act } };
      }), 'No protests have been filed this season.'));
    }
    viewP.appendChild(box);
    var cur = data && data.protests.filter(function (p) { return p.id === openId; })[0];
    if (cur) viewP.appendChild(protestPanel(cur));
  }

  /* ---------------- Car and class ---------------- */
  function flagKey(f) { return f.roundId + '|' + f.userId; }
  function flagPanel(f) {
    var box = el('div', 'rr-panel rr-stack');
    box.appendChild(RR.heading('Round ' + f.n + ' · ' + f.name));
    if (f.orphan) box.appendChild(RR.notice('The car or class change behind this DSQ is no longer in the results (the round may have been read again). The DSQ still takes away the whole night. Undo it if it should not stand.', 'important'));
    else box.appendChild(RR.row(RR.kv('Before this round', f.lockedCar + ' (' + f.lockedClass + ')'), RR.kv('Used in this round', f.usedCar + ' (' + f.usedClass + ')')));
    if (f.orphan) { /* nothing more to explain for an orphan */ }
    else if (f.classChange) box.appendChild(RR.notice('Class changes are not allowed. Their results in ' + f.usedClass + ' are erased from the results and the points whatever you decide here, and their profile keeps ' + f.lockedCar + '. A DSQ also takes away the races they did in their own class that night.', 'important'));
    else box.appendChild(RR.notice('Allowed: ' + f.usedCar + ' is their car on their profile and for the rest of the season. Not allowed, DSQ: they keep ' + f.lockedCar + ' as their car, and a later round in ' + f.usedCar + ' is flagged again. Until you decide, their profile already shows ' + f.usedCar + '.', 'important'));
    if (!f.orphan && (f.lockedClass === 'Unknown class' || f.usedClass === 'Unknown class')) box.appendChild(RR.notice('The class of one of these cars is not known (it may be missing from the car list). Check the round before you decide.', 'important'));
    if (f.state === 'open') {
      if (!form || form.id !== flagKey(f)) form = { id: flagKey(f), comment: '' };
      box.appendChild(el('p', 'rr-body', 'A DSQ takes away every race of that night, with the bonus points. Your comment is shown publicly in the Protest rulings table for that round.' + (f.classChange ? ' Erase results, no DSQ still shows the class change there, with a note that the other class does not count.' : '')));
      box.appendChild(RR.textarea({ label: 'Your comment (up to 400 characters; needed for a DSQ)', value: form.comment, onChange: function (v) { form.comment = v.slice(0, 400); } }));
      var dsq = RR.button(f.classChange ? 'Erase results, DSQ' : 'Not allowed, DSQ', null, true);
      RR.arm(dsq, '', 'Confirm: DSQ for the whole night', function () {
        RR.api('ruleFlag', { roundId: f.roundId, userId: f.userId, decision: 'dsq', comment: form.comment }).then(function (res) {
          if (res && res.ok) done(f.name + ' is disqualified from round ' + f.n + '.', res); else { message = { text: problem(res), kind: 'error' }; draw(); }
        });
      }, function () {
        if (form.comment.trim().length < 10) { message = { text: problem({ error: 'comment-needed' }), kind: 'error' }; draw(); return false; }
        return true;
      });
      var leave = RR.button(f.classChange ? 'Erase results, no DSQ' : 'Allowed, no DSQ', null, false);
      RR.arm(leave, '', f.classChange ? 'Confirm: erase the results, no DSQ' : 'Confirm: the car change is allowed', function () {
        RR.api('ruleFlag', { roundId: f.roundId, userId: f.userId, decision: 'clear', comment: form.comment }).then(function (res) {
          if (res && res.ok) done(f.classChange ? 'The results in the other class are erased. No DSQ.' : 'The car change is allowed.', res); else { message = { text: problem(res), kind: 'error' }; draw(); }
        });
      });
      box.appendChild(RR.row(dsq, leave));
    } else {
      box.appendChild(RR.row(RR.kv('Decision', f.state === 'dsq' ? 'DSQ for the night' : (f.classChange ? 'Results erased, no DSQ' : 'Allowed')), RR.kv('Your comment', f.comment || '-')));
      var undo = RR.button('Undo', null, false);
      RR.arm(undo, '', 'Confirm undo: the decision is cancelled', function () {
        RR.api('reverseFlag', { penaltyId: f.penaltyId }).then(function (res) {
          if (res && res.ok) done('The decision was undone.', res); else { message = { text: problem(res), kind: 'error' }; draw(); }
        });
      });
      box.appendChild(RR.row(undo));
    }
    box.appendChild(RR.row(RR.button('Close', function () { openFlag = ''; form = null; draw(); })));
    return box;
  }

  function drawPolicy() {
    viewF.textContent = '';
    var box = add(el('div', 'rr-panel rr-stack'), RR.heading('Car and class changes'),
      el('p', 'rr-body', 'A driver’s class is locked by the first class they raced in the season, and points only ever count there. Anyone who raced in another class or car later is listed here as soon as their results file is uploaded, even before the round is confirmed. You decide. Class changes are not allowed: the results in the other class are erased either way, and you choose Erase results, DSQ or Erase results, no DSQ. For a car change, Allowed, no DSQ keeps the new car as the driver’s car (it shows on their profile right away) and Not allowed, DSQ gives them back their old car. Only races count: qualifying in another class does not raise a flag.'));
    if (failed) box.appendChild(RR.notice('Could not reach the Sheet. Try again.', 'error'));
    else if (data === null) box.appendChild(RR.notice('Reading the Sheet...', 'info'));
    else {
      if (message) box.appendChild(RR.message(message));
      if (data.ended) box.appendChild(RR.notice('This season has ended. Decisions are locked until you reopen it.', 'important'));
      var openFlags = data.flags.filter(function (f) { return f.state === 'open'; }).length;
      if (openFlags) box.appendChild(RR.notice(plural(openFlags, 'driver needs', 'drivers need') + ' a decision.', 'important'));
      box.appendChild(RR.table([
        { key: 'round', label: 'Round', sorted: true }, { key: 'driver', label: 'Driver' }, { key: 'kind', label: 'Change' }, { key: 'locked', label: 'Before' }, { key: 'used', label: 'Used' }, { key: 'state', label: 'Decision' }, { key: 'act', label: '' }
      ], data.flags.map(function (f) {
        var act = RR.button(f.state === 'open' ? 'Decide' : 'View', function () { openFlag = flagKey(f); form = null; message = null; draw(); });
        return { cells: { round: 'Round ' + f.n, driver: RR.cell(f.name), kind: f.orphan ? 'Other' : (f.classChange ? 'Class' : 'Car'), locked: f.orphan ? '-' : RR.cell(f.lockedCar, f.lockedClass), used: f.orphan ? '-' : RR.cell(f.usedCar, f.usedClass),
          state: f.state === 'open' ? 'Waiting' : (f.state === 'dsq' ? 'DSQ' : (f.classChange ? 'Results erased' : 'Allowed')), act: act } };
      }), 'Nobody has changed car or class.'));
    }
    viewF.appendChild(box);
    var cur = data && data.flags.filter(function (f) { return flagKey(f) === openFlag; })[0];
    if (cur) viewF.appendChild(flagPanel(cur));
  }

  function draw() { drawProtests(); drawPolicy(); }

  draw();
  load();
})();
