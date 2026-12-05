/* Race Club admin: Backup.
   One button, pressed by an admin, makes a dated copy of the whole Google Sheet in the Drive folder "Race Club - backups". Nothing runs by itself
   on a timer. The list under the button is the 15 newest backups, read when the page opens and after a backup is made.
   The copy holds the Sheet only: the admin passwords and keys live in Apps Script's Script Properties and are not in it.
   Built only from the shared builders in raceroom-shell.js (RR.*). */
(function () {
  'use strict';
  var RR = window.RR;
  var el = RR.el, add = RR.add;
  var main = document.querySelector('main');
  RR.fillContent();

  var data = null, failed = false, busy = false, message = null;

  function when(ms) {
    var d = new Date(ms), h = d.getHours(), ap = h >= 12 ? 'PM' : 'AM';
    function two(n) { return ('0' + n).slice(-2); }
    return two(d.getMonth() + 1) + '/' + two(d.getDate()) + '/' + d.getFullYear() + ' ' + (h % 12 || 12) + ':' + two(d.getMinutes()) + ' ' + ap;
  }
  function problem(res) {
    var e = res && res.error;
    if (e === 'unknown-action') return 'The Sheet service has not been updated yet. Paste the newest Apps Script files and deploy a new version.';
    if (e === 'failed') return 'Google could not make the copy' + (res.detail ? ': ' + res.detail : '.') + ' If this is the first backup, Apps Script may need your permission to use Drive: open the script editor, run any function once, and accept the request.';
    return 'Could not reach the Sheet. Try again.';
  }
  function load() {
    busy = true; draw();
    RR.api('listBackups', {}).then(function (res) {
      busy = false;
      if (res && res.ok) { data = res; failed = false; } else { failed = true; message = { text: problem(res), kind: 'error' }; }
      draw();
    });
  }
  function draw() {
    main.textContent = '';
    var box = add(el('div', 'rr-panel rr-stack'), RR.heading('Backup'),
      el('p', 'rr-body', 'Makes a copy of the whole Google Sheet (every season, result, protest, story and setting of the league) in your Google Drive, in the folder "Race Club - backups". It only happens when you press the button.'),
      el('p', 'rr-body', 'The copy does not include the admin passwords or the keys (Gemini, GitHub). Those are kept in Apps Script, so keep your own note of them.'));
    var now = RR.button('Back up now', null, false, 'download');
    RR.arm(now, '', 'Confirm: make a backup of the Sheet now', function () {
      message = { text: 'Making the backup. This takes a few seconds.', kind: 'info' }; draw();
      RR.api('backupSheet', {}).then(function (res) {
        if (res && res.ok) { message = { text: 'The backup "' + res.name + '" was made.', kind: 'ok' }; load(); }
        else { message = { text: problem(res), kind: 'error' }; draw(); }
      });
    });
    var refresh = RR.button(busy ? 'Reading...' : 'Refresh', load);
    if (busy) { refresh.disabled = true; now.disabled = true; }
    box.appendChild(RR.row(now, refresh));
    if (message) box.appendChild(RR.notice(message.text, message.kind));
    if (data === null && !failed) box.appendChild(RR.notice('Reading the backup list...', 'info'));
    else if (data) {
      if (!data.backups.length) box.appendChild(RR.empty('No backup has been made yet.'));
      else {
        box.appendChild(RR.heading('Newest backups' + (data.total > data.backups.length ? ' (' + data.backups.length + ' of ' + data.total + ')' : '')));
        box.appendChild(RR.table([
          { key: 'made', label: 'Made', sorted: true }, { key: 'name', label: 'Name' }, { key: 'open', label: '' }
        ], data.backups.map(function (b) {
          var a = el('a', 'rr-btn', 'Open in Drive'); a.href = b.url; a.target = '_blank'; a.rel = 'noopener';
          return { cells: { made: when(b.made), name: b.name, open: a } };
        }), 'No backup has been made yet.'));
      }
    }
    main.appendChild(box);
  }
  load();
})();
