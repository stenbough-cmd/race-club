/**
 * RACE CLUB (RaceRoom) -- Apps Script project. CORE.
 *
 * The files (paste each one whole into a script file of the same name):
 *   Core.gs     this file: settings, the tabs, the Race Club menu, small shared helpers
 *   Web.gs      the web address: receives posts, admin log in (salt + hash), sessions
 *   Seasons.gs  saving and loading seasons and rounds from the website's wizard
 *   Results.gs  receiving results from the RaceRoom server, duplicates, alerts, reading a file into the Results, Laps and Drivers tabs, the list of server posts, and the members list (blacklist, hide details)
 *   Scoring.gs  the league's scoring rules: class order, points, DNF and DSQ, bonuses, drop weeks, standings (calculation only)
 *   Publish.gs  builds the public league data and writes it to the race-club-data repository on GitHub (league.js); also the Season page text
 *   Stories.gs (the story writer; News.gs comes in a later step)
 *   Discord.gs   the website's Discord page: channels and webhooks, a switch for every automatic post, posting by hand, custom messages
 *   Reminders.gs one-time race reminders in Discord (race day 8:00 and 30 minutes before the server opens)
 *   Announce.gs  everything posted to the members' Discord channel: the rich posts for results, stories, news, a season set up or ended, the next race, and the test posts
 *
 * Every secret lives in Script Properties (Project Settings > Script Properties), never in the
 * sheet, the website or GitHub:
 *   INGEST_SECRET           the secret in the results address
 *   RAW_FOLDER_ID           the Drive folder that keeps every raw results file
 *   WEBAPP_URL              the web app address you pasted in (not secret by itself)
 *   ADMIN_<name>            one per admin: that admin's random salt. The hash is on the Admins tab.
 *                           A password can only be checked, or a hash forged, with BOTH the salt and the hash,
 *                           so a copy of the sheet alone, or of the properties alone, is not enough.
 *   SESSION_EPOCH           changing it logs every admin out
 *   NOTIFY_EMAIL            on / off
 *   NOTIFY_DISCORD_WEBHOOK  the Discord webhook address for alerts (optional)
 *   ANNOUNCE_DISCORD_WEBHOOK  the webhook of the members' announcement channel: results live, a new story or news post, a season set up or ended (optional)
 *   GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH  publishing the league data to the data repository race-club-data (Race Club > Publish: set up GitHub)
 */

var RC = {
  VERSION: '2.22.1',
  RAW_FOLDER_NAME: 'Race Club RaceRoom - raw results',
  PROP_SECRET: 'INGEST_SECRET',
  PROP_FOLDER: 'RAW_FOLDER_ID',
  PROP_URL: 'WEBAPP_URL',
  PROP_ADMIN: 'ADMIN_',
  PROP_EPOCH: 'SESSION_EPOCH',
  PROP_EMAIL: 'NOTIFY_EMAIL',
  PROP_DISCORD: 'NOTIFY_DISCORD_WEBHOOK',
  PROP_ANNOUNCE: 'ANNOUNCE_DISCORD_WEBHOOK',
  BACKUP_FOLDER_NAME: 'Race Club - backups',
  HASH_ROUNDS: 5000,          // how many times a password is hashed (PBKDF2, HMAC-SHA256)
  PASSWORD_MIN: 10,
  SESSION_SECONDS: 21600,     // an admin stays logged in for 6 hours
  LOGIN_TRIES: 5,             // wrong passwords allowed for one name ...
  LOGIN_TRIES_ALL: 30,        // ... and for everyone together ...
  LOGIN_WAIT_SECONDS: 900,    // ... inside 15 minutes
  CHUNK: 40000                // a sheet cell holds 50,000 characters; season files are cut into pieces
};

/** Every tab and its column names. Code finds columns by NAME, so you may reorder columns in the sheet.
 *  Do not rename them. New columns added here later are appended by "Build or repair the tabs". */
var RC_TABS = {
  Inbox: ['Received', 'Status', 'Round ID', 'Server name', 'Sessions', 'Drivers', 'File name', 'Body type',
    'Size (bytes)', 'Fingerprint', 'Raw file', 'Note'],
  Seasons: ['Season ID', 'Name', 'Status', 'First round', 'Time zone', 'Rounds', 'Classes', 'Drop weeks', 'Saved', 'Saved by', 'Champions', 'Ended', 'Preview photos', 'Preview note', 'Recap photos', 'Recap note', 'Ended cancelled'],
  SeasonFiles: ['Season ID', 'Part', 'Text'],
  Rounds: ['Round ID', 'Season ID', 'Round', 'Type', 'Date', 'Server online', 'Time zone', 'Layout ID', 'Track', 'Layout',
    'Server name', 'Status', 'Results received', 'Protest closes', 'Rivalries', 'Note', 'Photos', 'Track photo', 'Photo choice'],
  Drivers: ['User ID', 'Name', 'Username', 'Country', 'First seen', 'Last seen', 'Events', 'Blacklist', 'Hide details'],
  Results: ['Round ID', 'Season ID', 'Session', 'User ID', 'Name', 'Car ID', 'Livery ID', 'Class ID', 'Position',
    'Position in class', 'Start position', 'Start position in class', 'Laps', 'Total time (ms)', 'Best lap (ms)',
    'Finish status', 'Incident points', 'Points', 'Bonus points', 'Penalty', 'Status'],
  Laps: ['Round ID', 'Session', 'User ID', 'Lap', 'Time (ms)', 'Sector 1 (ms)', 'Sector 2 (ms)', 'Sector 3 (ms)',
    'Position', 'Valid', 'Pit stop', 'Incident points', 'Contact with'],
  Penalties: ['Penalty ID', 'Round ID', 'Session', 'User ID', 'Type', 'Amount', 'Reason', 'Added', 'Added by', 'Protest ID', 'Reverses'],
  Protests: ['Protest ID', 'Season ID', 'Round ID', 'Race', 'Filed by', 'Against', 'Self', 'Lap', 'Reason', 'Narrative', 'Filed', 'Status', 'Outcome', 'Penalty',
    'Penalty ID', 'Comment', 'Ruled', 'Ruled by', 'History'],
  Posts: ['Post ID', 'Round ID', 'Type', 'Title', 'Body', 'Posted', 'Posted by', 'Status', 'Edited', 'Edit reason', 'Edited by', 'History'],
  Admins: ['Name', 'Hash', 'Rounds', 'Changed'],
  AdminLog: ['When', 'Admin', 'Action', 'Detail'],
  DiscordLog: ['Log ID', 'When', 'Kind', 'Channel', 'Status', 'Title', 'Detail', 'By', 'Payload'],
  Stories: ['Story ID', 'Season ID', 'Round ID', 'Kind', 'Status', 'Title', 'Standfirst', 'Body', 'Sidecar', 'Photos', 'Calendar', 'Model',
    'Prompt version', 'Attempts', 'Error', 'Created', 'Published', 'Hidden', 'Edited', 'Edit reason', 'Edited by', 'History']
};
/** Tabs kept as plain text so Sheets never turns an ID or a date into something else. */
var RC_TEXT_TABS = { DiscordLog: 1, Seasons: 1, SeasonFiles: 1, Rounds: 1, Admins: 1, Stories: 1, Protests: 1, Posts: 1 };

/* ===================== Menu ===================== */

/**
 * Adds the Race Club menu each time the spreadsheet is opened. Only what the website cannot do lives here: first-time setup, secrets and permissions,
 * admin accounts, and two results tools. The Discord setup, posts, tests and reminder switches are on the website's Discord page. Their functions
 * (menuSetDiscord, menuSetAnnounce, menuAnnounceNextRace, menuAnnounceRulings, menuRemindersToggle, menuTestAnnounce...) are still in the code; add an addItem line to bring one back.
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('Race Club')
    .addSubMenu(ui.createMenu('Set Up')
      .addItem('Build or Repair Tabs', 'menuSetup')
      .addItem('Set Web App Address', 'menuSetWebAppAddress')
      .addItem('Set Up GitHub Publishing', 'menuSetGithub')
      .addSeparator()
      .addItem('Show Results Address (Private)', 'menuShowResultsAddress')
      .addItem('Make New Results Secret', 'menuNewResultsSecret')
      .addSeparator()
      .addItem('Show Next Race Reminder', 'menuRemindersShow')
      .addItem('Test Story Writer (Gemini)', 'menuTestGemini'))
    .addSubMenu(ui.createMenu('Admins')
      .addItem('Add Admin or Change Password', 'menuAddAdmin')
      .addItem('Remove Admin', 'menuRemoveAdmin')
      .addItem('List Admins', 'menuListAdmins')
      .addSeparator()
      .addItem('Log Every Admin Out', 'menuLogEveryoneOut'))
    .addSubMenu(ui.createMenu('Results')
      .addItem('Read a Round Again', 'menuReadRoundAgain')
      .addItem('Result Emails: Turn On or Off', 'menuToggleEmail'))
    .addSubMenu(ui.createMenu('Danger')
      .addItem('Erase All Data...', 'menuEraseAllData'))
    .addToUi();
}

/**
 * Run this ONCE from the script editor (function dropdown > setupRaceClub > Run).
 * It builds every tab, the Drive folder for raw files and the results secret. Safe to run again:
 * it never deletes a tab, a column or a row.
 */
function setupRaceClub() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), made = [], grown = [];
  Object.keys(RC_TABS).forEach(function (name) {
    var head = RC_TABS[name], sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
      sheet.setFrozenRows(1);
      made.push(name);
      return;
    }
    var have = rcHead_(sheet), missing = head.filter(function (h) { return have.indexOf(h) < 0; });
    if (missing.length) {
      sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
      sheet.setFrozenRows(1);
      grown.push(name + ' (' + missing.join(', ') + ')');
    }
  });
  rcRawFolder_();
  rcSecret_();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty(RC.PROP_EMAIL)) props.setProperty(RC.PROP_EMAIL, 'on');
  if (!props.getProperty(RC.PROP_EPOCH)) props.setProperty(RC.PROP_EPOCH, '1');
  var text = 'Setup finished.' +
    (made.length ? ' New tabs: ' + made.join(', ') + '.' : ' No new tabs were needed.') +
    (grown.length ? ' Columns added: ' + grown.join('; ') + '.' : '');
  Logger.log(text);
  Logger.log('Next: reload the spreadsheet tab in your browser. A Race Club menu appears next to Help.');
  return text;
}

function menuSetup() { rcAlert_(setupRaceClub()); }

/* ---- The web app address ---- */

function menuSetWebAppAddress() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Web app address',
    'In the script editor click Deploy > Manage deployments, copy the Web app URL (it ends in /exec) and paste it here.',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var url = String(r.getResponseText()).trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)) {
    ui.alert('That does not look like a web app address. It must start with https://script.google.com/macros/s/ and end with /exec.');
    return;
  }
  PropertiesService.getScriptProperties().setProperty(RC.PROP_URL, url);
  ui.alert('Saved. Now use "Show the results address".');
}

/** The saved web app address, or '' when it has not been set yet. */
function rcWebAppUrl_() {
  return PropertiesService.getScriptProperties().getProperty(RC.PROP_URL) || '';
}

function menuShowResultsAddress() {
  var url = rcWebAppUrl_();
  if (!url) { rcAlert_('Use "Set the web app address" first.'); return; }
  rcAlert_('Paste this into POST HTTP / FTP in the RaceRoom server tool, exactly as written:\n\n' +
    url + '/' + rcSecret_() + '/*.json\n\n' +
    'KEEP THIS PRIVATE. Anyone who has it can post results. Never put it on the website, in GitHub or in a chat.');
}

function menuNewResultsSecret() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.alert('Make a new results secret?',
    'The old results address stops working at once. You must paste the new address into the server tool.', ui.ButtonSet.OK_CANCEL);
  if (r !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().deleteProperty(RC.PROP_SECRET);
  rcSecret_();
  rcLog_('(menu)', 'New results secret', '');
  menuShowResultsAddress();
}

/* ---- Admins (the hashing itself is in Web.gs) ---- */

function menuAddAdmin() {
  var ui = SpreadsheetApp.getUi();
  var a = ui.prompt('Admin name', 'Letters and numbers only, 3 to 20 characters. Typing an existing name changes its password.',
    ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  var name = rcAdminName_(a.getResponseText());
  if (!name) { ui.alert('That name will not work. Use 3 to 20 letters and numbers.'); return; }
  var b = ui.prompt('Password for ' + name,
    'At least ' + RC.PASSWORD_MIN + ' characters. Note: this box shows the password as you type it.', ui.ButtonSet.OK_CANCEL);
  if (b.getSelectedButton() !== ui.Button.OK) return;
  var password = String(b.getResponseText());
  if (password.length < RC.PASSWORD_MIN) { ui.alert('Too short. Use at least ' + RC.PASSWORD_MIN + ' characters.'); return; }
  var started = Date.now();
  try { rcSetAdmin_(name, password); } catch (err) { ui.alert('Not saved. ' + String((err && err.message) || err)); return; }
  var seconds = ((Date.now() - started) / 1000).toFixed(1);
  rcLog_('(menu)', 'Admin saved', name);
  ui.alert('Saved admin "' + name + '". The hash is on the Admins tab and the salt is in Script Properties. The password itself is not stored anywhere.\n\n' +
    'Hashing took ' + seconds + ' seconds. A log in on the website takes about that long.');
}

function menuRemoveAdmin() {
  var ui = SpreadsheetApp.getUi();
  var a = ui.prompt('Remove which admin?', 'Admins: ' + (rcAdminNames_().join(', ') || 'none'), ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  var name = rcAdminName_(a.getResponseText());
  var props = PropertiesService.getScriptProperties();
  if (!name || !props.getProperty(RC.PROP_ADMIN + name)) { ui.alert('There is no admin with that name.'); return; }
  props.deleteProperty(RC.PROP_ADMIN + name);
  try { rcReplace_('Admins', rcRows_('Admins').filter(function (a) { return a['Name'] !== '' && String(a['Name']) !== name; })); } catch (err) {}
  rcLog_('(menu)', 'Admin removed', name);
  ui.alert('Removed "' + name + '". If they were logged in, they are logged out now.');
}

function menuListAdmins() {
  var names = rcAdminNames_();
  rcAlert_(names.length ? 'Admins: ' + names.join(', ') : 'There are no admins yet. Use "Add an admin or change a password".');
}

function menuLogEveryoneOut() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty(RC.PROP_EPOCH, String(Number(props.getProperty(RC.PROP_EPOCH) || 1) + 1));
  rcLog_('(menu)', 'Everyone logged out', '');
  rcAlert_('Every admin is logged out. They can log in again with their password.');
}

function rcAdminNames_() {
  var all = PropertiesService.getScriptProperties().getKeys();
  return all.filter(function (k) { return k.indexOf(RC.PROP_ADMIN) === 0; })
    .map(function (k) { return k.slice(RC.PROP_ADMIN.length); }).sort();
}

/** Tidies an admin name: lower case, letters and numbers, 3 to 20 long. Returns '' when it is not usable. */
function rcAdminName_(text) {
  var name = String(text || '').trim().toLowerCase();
  return /^[a-z0-9]{3,20}$/.test(name) ? name : '';
}

/* ---- Alerts ---- */

function menuToggleEmail() {
  var props = PropertiesService.getScriptProperties();
  var on = props.getProperty(RC.PROP_EMAIL) !== 'off';
  props.setProperty(RC.PROP_EMAIL, on ? 'off' : 'on');
  rcAlert_(on ? 'Result emails are now OFF.' : 'Result emails are now ON. They go to ' + Session.getEffectiveUser().getEmail() + '.');
}

function menuSetDiscord() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Discord webhook',
    'In Discord: right-click a private admin channel > Edit Channel > Integrations > Webhooks > New Webhook > Copy Webhook URL. ' +
    'Paste it here. Leave the box empty to turn Discord alerts off.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var url = String(r.getResponseText()).trim();
  var props = PropertiesService.getScriptProperties();
  if (!url) { props.deleteProperty(RC.PROP_DISCORD); ui.alert('Discord alerts are off.'); return; }
  if (!/^https:\/\/(ptb\.|canary\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(url)) {
    ui.alert('That does not look like a Discord webhook address.');
    return;
  }
  props.setProperty(RC.PROP_DISCORD, url);
  ui.alert('Saved.');
}

/** Sets (or clears) the webhook of the members' announcement channel. Same steps as the alerts webhook, but for a channel members can read. */
function menuSetAnnounce() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Discord announcements webhook',
    'In Discord: right-click the channel members read (for example #announcements) > Edit Channel > Integrations > Webhooks > New Webhook > Copy Webhook URL. ' +
    'Paste it here. Leave the box empty to turn announcements off.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var url = String(r.getResponseText()).trim();
  var props = PropertiesService.getScriptProperties();
  if (!url) { props.deleteProperty(RC.PROP_ANNOUNCE); ui.alert('Announcements are off.'); return; }
  if (!/^https:\/\/(ptb\.|canary\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(url)) {
    ui.alert('That does not look like a Discord webhook address.');
    return;
  }
  props.setProperty(RC.PROP_ANNOUNCE, url);
  ui.alert('Saved. Announcements now post to that channel.');
}

/* Posting an announcement (rcAnnounce_), the test posts and the Announce next race menu item live in Announce.gs. */

/* ===================== Erase all data (Race Club menu > Danger) ===================== */

/** The phrase that must be typed, and the tabs that are never erased. Admins holds the website logins; without it nobody could log in. */
var RC_ERASE = { WORD: 'DELETE EVERYTHING', KEEP: { Admins: 1 } };

/** Every tab of the Sheet that the erase empties: all of RC_TABS except Admins. */
function rcEraseTabs_() {
  return Object.keys(RC_TABS).filter(function (t) { return !RC_ERASE.KEEP[t]; });
}

/** Empties the data rows of every tab in rcEraseTabs_ (the headings stay) and writes one line in the admin log. Returns { ok, cleared: {tab: rows}, missing: [tab] }. */
function rcEraseAllData_(who) {
  var cleared = {}, missing = [];
  rcEraseTabs_().forEach(function (tab) {
    try { cleared[tab] = rcRows_(tab).length; rcReplace_(tab, []); } catch (err) { missing.push(tab); }
  });
  rcLog_(who, 'ALL DATA ERASED', JSON.stringify(cleared));
  return { ok: true, cleared: cleared, missing: missing };
}

/**
 * Race Club menu > Danger > Erase All Data. Nothing happens until the exact phrase is typed. It empties every tab except Admins (this removes the
 * drivers with their blacklist and Hide details settings too), then empties the website's public data on GitHub. It keeps the Admins tab, the
 * passwords, keys and settings in Script Properties, and the Drive backups. It cannot be undone.
 */
function menuEraseAllData() {
  var ui = SpreadsheetApp.getUi();
  var ask = ui.prompt('Erase ALL Race Club data?',
    'This empties these tabs (the headings stay): ' + rcEraseTabs_().join(', ') + '.\n\n' +
    'Every driver goes too, including the blacklist and Hide Details settings. The website\'s public data on GitHub is emptied right after.\n' +
    'Kept: the Admins tab (the website logins), the passwords, keys and settings in Script Properties, and your Drive backups.\n\n' +
    'This cannot be undone. Make a backup first if you might want anything back.\n\n' +
    'To go ahead, type exactly: ' + RC_ERASE.WORD, ui.ButtonSet.OK_CANCEL);
  if (ask.getSelectedButton() !== ui.Button.OK) return;
  if (String(ask.getResponseText()).trim() !== RC_ERASE.WORD) {
    ui.alert('Nothing was erased', 'What you typed was not ' + RC_ERASE.WORD + '. Nothing was changed.', ui.ButtonSet.OK);
    return;
  }
  var out;
  try { out = rcWithLock_(function () { return rcThenPublish_(rcEraseAllData_('Race Club menu'), 'all data erased'); }); }
  catch (err) { rcAlert_('It did not finish: ' + String((err && err.message) || err) + '\nSome tabs may already be empty. Run it again to finish.'); return; }
  var lines = Object.keys(out.cleared).map(function (t) { return t + ': ' + out.cleared[t] + ' rows'; });
  rcAlert_('All data erased.\n\n' + lines.join('\n') + (out.missing.length ? '\n\nTabs not found (use Set Up > Build or Repair Tabs): ' + out.missing.join(', ') : '') + '\n\n' +
    (out.published ? 'The website data was emptied; GitHub Pages shows it in 1 to 2 minutes.' : 'The website data was NOT emptied' + (out.publishError ? ': ' + out.publishError : ' because GitHub is not set up yet') + '. Until it is published, visitors still see the old data.'));
}

/* ===================== Backup (manual only) ===================== */

/** The Drive folder that holds the backups, made the first time one is taken. */
function rcBackupFolder_() {
  var it = DriveApp.getFoldersByName(RC.BACKUP_FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(RC.BACKUP_FOLDER_NAME);
}

/**
 * Request "backupSheet" (admin presses the button, nothing runs on a timer): a dated copy of this whole spreadsheet in the Drive folder
 * "Race Club - backups". It copies the Sheet only. Passwords and keys live in Script Properties and are NOT in the copy, so keep your own note of them.
 */
function rcBackupSheet_(admin) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH-mm');
  try {
    var file = DriveApp.getFileById(ss.getId()).makeCopy('Race Club backup ' + stamp, rcBackupFolder_());
    rcLog_(admin, 'Backup made', file.getName());
    return { ok: true, name: file.getName(), url: file.getUrl() };
  } catch (err) {
    rcAlertSafe_('Race Club: the Sheet backup failed', ['Pressed by: ' + admin, 'Reason: ' + String((err && err.message) || err).slice(0, 300), 'No backup was made. Try again on the Backup page.']);
    return { ok: false, error: 'failed', detail: String((err && err.message) || err) };
  }
}

/** Request "listBackups": the 15 newest backups, newest first. */
function rcListBackups_() {
  var out = [];
  try {
    var it = rcBackupFolder_().getFiles();
    while (it.hasNext()) { var f = it.next(); out.push({ name: f.getName(), url: f.getUrl(), made: f.getDateCreated().getTime() }); }
  } catch (err) { return { ok: false, error: 'failed', detail: String((err && err.message) || err) }; }
  out.sort(function (a, b) { return b.made - a.made; });
  return { ok: true, folder: RC.BACKUP_FOLDER_NAME, backups: out.slice(0, 15), total: out.length };
}

/* ===================== Shared helpers ===================== */

/** Shows a message box in the spreadsheet; from the editor, where there is no box, it writes to the log. */
function rcAlert_(text) {
  try { SpreadsheetApp.getUi().alert(text); } catch (err) { Logger.log(text); }
}

function rcSheet_(name) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('The ' + name + ' tab is missing. Use Race Club > Build or repair the tabs.');
  return sheet;
}

/** Adds any column of RC_TABS[name] that the live tab does not have yet (never removes or moves anything).
 *  Called by handlers that use a column added after the tab was first built, so they never need a manual repair. */
function rcEnsureColumns_(name) {
  var sheet = rcSheet_(name), have = rcHead_(sheet);
  var missing = (RC_TABS[name] || []).filter(function (h) { return have.indexOf(h) < 0; });
  if (!missing.length) return;
  sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

/** The column names in row 1, left to right. */
function rcHead_(sheet) {
  var n = sheet.getLastColumn();
  if (!n) return [];
  return sheet.getRange(1, 1, 1, n).getValues()[0].map(function (h) { return String(h); });
}

/** Every data row of a tab as an object keyed by column name. */
function rcRows_(name) {
  var sheet = rcSheet_(name), head = rcHead_(sheet), last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, head.length).getValues().map(function (row) {
    var o = {};
    head.forEach(function (h, i) { o[h] = row[i]; });
    if (name === 'Rounds' && o['Track'] !== undefined) o['Track'] = rcTrackName_(o['Track'], o['Layout']);   /* old rows saved before the fix read clean too */
    return o;
  });
}

/**
 * RaceRoom's track list calls a version "Brands Hatch Circuit - Indy" with the layout "Indy"; the game's own files say "Brands Hatch Circuit" and "Indy".
 * Drops the part after the dash when it only repeats the layout name. "Indianapolis Motor Speedway - Modern" (layout Road Course) keeps its version.
 */
function rcTrackName_(track, layout) {
  var t = String(track === undefined || track === null ? '' : track), m = /^(.*\S)\s+-\s+(.+)$/.exec(t);
  return m && m[2].trim().toLowerCase() === String(layout === undefined || layout === null ? '' : layout).trim().toLowerCase() ? m[1] : t;
}

/** Adds rows (objects keyed by column name) to the end of a tab. */
function rcAppend_(name, objects) {
  if (!objects.length) return;
  var sheet = rcSheet_(name), head = rcHead_(sheet);
  var rows = objects.map(function (o) { return head.map(function (h) { return rcCell_(o[h]); }); });
  var range = sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, head.length);
  if (RC_TEXT_TABS[name]) range.setNumberFormat('@');
  range.setValues(rows);
}

/** Makes a value safe for a cell. A text that starts with = + - or @ would be run as a formula, and some of
 *  these texts come from outside (driver names, server names), so it is stored as plain text instead. */
function rcCell_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

/** Replaces every data row of a tab with the given rows (objects keyed by column name). */
function rcReplace_(name, objects) {
  var sheet = rcSheet_(name), head = rcHead_(sheet), last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, head.length).clearContent();
  rcAppend_(name, objects);
}

/** One line in the AdminLog tab. Never stops the caller if the log cannot be written. */
function rcLog_(admin, action, detail) {
  try { rcAppend_('AdminLog', [{ When: new Date(), Admin: admin, Action: action, Detail: detail }]); } catch (err) {}
}

/** The current time as text in the spreadsheet's own time zone. */
function rcNowText_() {
  return Utilities.formatDate(new Date(), SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm');
}

function rcHex_(bytes) {
  return bytes.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

/** SHA-256 of a text, as hex. */
function rcSha_(text) {
  return rcHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8));
}

/** Compares two texts without stopping at the first difference. */
function rcSameText_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A long random text made from two random IDs. */
function rcRandom_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}
