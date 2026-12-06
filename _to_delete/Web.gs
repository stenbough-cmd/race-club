/**
 * RACE CLUB (RaceRoom) -- Apps Script project. WEB.
 *
 * Everything that arrives at the web app address comes through doPost in this file.
 *   - A post with the results secret in its address is a results file from the RaceRoom server (Results.gs).
 *   - A post without one must be a request from the website's admin pages. Every request except "login"
 *     needs a valid session token, which is only handed out after a correct name and password.
 *
 * Passwords: each admin has a random salt in Script Properties and a PBKDF2 (HMAC-SHA256) hash on the
 * Admins tab. Both are needed to check a password. The password itself is never stored or logged anywhere.
 */

/** Opening the address in a browser only says the service is up. It never shows a secret or any data. */
function doGet() {
  return ContentService.createTextOutput('Race Club service is running.');
}

function doPost(e) {
  var path = String((e && e.pathInfo) || '').split('/').filter(function (p) { return p; });
  var key = path[0] || (e && e.parameter && e.parameter.key) || '';
  if (key) return ContentService.createTextOutput(rcIngest_(e, key, path));

  var body = (e && e.postData && e.postData.contents) || '', req = null;
  if (body.length <= 2000000) { try { req = JSON.parse(body); } catch (err) {} }   // one results file is at most RC_MAX_UPLOAD (1,500,000) characters
  if (!req || typeof req.action !== 'string') return ContentService.createTextOutput('denied');
  return ContentService.createTextOutput(JSON.stringify(rcApi_(req))).setMimeType(ContentService.MimeType.JSON);
}

/** One request from the website. Always answers { ok: true, ... } or { ok: false, error: 'word' }. */
function rcApi_(req) {
  try {
    if (req.action === 'login') return rcLogin_(req.name, req.password);
    /* A protest is filed by a driver, not an admin: the round password is the key (Stewarding.gs). */
    if (req.action === 'fileProtest') return rcThenPublish_(rcFileProtest_(req), 'a protest filed');
    var admin = rcSessionAdmin_(req.token);
    if (!admin) return { ok: false, error: 'signed-out' };
    if (req.action === 'logout') { rcSessionEnd_(req.token); return { ok: true }; }
    if (req.action === 'listSeasons') return rcListSeasons_();
    if (req.action === 'loadSeason') return rcLoadSeason_(req.seasonId);
    if (req.action === 'saveSeason') {
      var saved = rcWithLock_(function () { return rcSaveSeason_(req, admin); });
      /* Creating a season does NOT write the season preview any more: the organizer adds context first and then presses Write story on the
         News Editor, Story writer tab. */
      return rcThenPublish_(saved, 'a season saved', function (r) {
        return rcAnnSafe_('season', function () { return rcAnnSeason_(r.seasonId); },
          { title: 'A new season is set up: ' + r.name, text: r.rounds + ' rounds. The schedule, classes, cars and rules are on the Season page.', page: 'leaderboards.html' });
      });
    }
    if (req.action === 'deleteSeason') return rcThenPublish_(rcWithLock_(function () { return rcDeleteSeason_(req.seasonId, admin); }), 'a season deleted');
    if (req.action === 'changePassword') return rcThenPublish_(rcWithLock_(function () { return rcChangePassword_(req, admin); }), 'a season password changed');
    if (req.action === 'previewResults') return rcPreviewResults_(req);
    if (req.action === 'saveResults') return rcWithLock_(function () { return rcSaveResults_(req, admin); });
    if (req.action === 'listPosted') return rcListPosted_();
    if (req.action === 'deletePosted') return rcWithLock_(function () { return rcDeletePosted_(req, admin); });
    if (req.action === 'listRounds') return rcListRounds_();
    if (req.action === 'roundPreview') return rcRoundPreview_(req);
    if (req.action === 'confirmRound') {
      var confirmed = rcWithLock_(function () { return rcConfirmRound_(req, admin); });
      /* Confirming only puts the results live. The round's story is NOT written here: the organizer adds context first and then presses Write story
         on the News Editor, Story writer tab. */
      return rcThenPublish_(confirmed, 'a round confirmed', function (r) {
        var rd = r.protestEnds !== undefined ? rcFindRound_(String(req.roundId || '').replace(/\s/g, '')) : null;
        if (!rd) return null;
        var results = rcAnnSafe_('results', function () { return rcAnnResults_(String(rd['Round ID'])); },
          { title: 'Results are in: Round ' + rd['Round'] + ', ' + rd['Track'], text: 'The results are on the League page.', page: 'leaderboards.html' });
        /* The welcome for drivers racing in the league for the first time is a separate post that follows the results post. */
        var welcome = rcAnnSafe_('welcome', function () { return rcAnnWelcome_(String(rd['Round ID']), r.newDriverList); }, null);
        return welcome ? [results, welcome] : results;
      });
    }
    if (req.action === 'saveRoundNotes') return rcWithLock_(function () { return rcSaveRoundNotes_(req, admin); });
    /* Changing a picture also changes it in a story that is already written (no rewrite), and the public data follows. */
    if (req.action === 'savePhotoChoice' || req.action === 'saveRoundPhoto') {
      var pr = req.action === 'savePhotoChoice' ? rcWithLock_(function () { return rcSavePhotoChoice_(req, admin); }) : rcSaveRoundPhoto_(req, admin);
      if (pr && pr.ok) {
        var rd0 = rcFindRound_(String(req.roundId || '').replace(/\s/g, ''));
        if (rd0) pr.storyUpdated = rcStoryRefreshPhotos_(String(rd0['Season ID']), 'race', String(rd0['Round ID'])).updated;
        return rcThenPublish_(pr, 'a story picture changed');
      }
      return pr;
    }
    if (req.action === 'saveSeasonContext') {
      var sc = rcSaveSeasonContext_(req, admin);
      if (sc && sc.ok && (req.slot !== undefined)) { sc.storyUpdated = rcStoryRefreshPhotos_(String(req.seasonId), req.kind === 'finale' ? 'finale' : 'preview', '').updated; return rcThenPublish_(sc, 'a story picture changed'); }
      return sc;
    }
    if (req.action === 'writeStory') return rcThenPublish_(rcWriteStoryRequest_(req, admin), 'a story written', function (r) {
      if (req.rewrite || !r.story || !r.story.ok || r.story.already) return null;
      var what = req.kind === 'preview' ? 'The season preview is up' : (req.kind === 'finale' ? 'The season recap is up' : 'The race story is up');
      return rcAnnSafe_('story', function () { return rcAnnStory_(r.story.storyId); }, { title: what, text: 'Read it on the News page.', page: 'news.html' });
    });
    if (req.action === 'getSeasonEnd') return rcGetSeasonEnd_(req);
    if (req.action === 'endSeason') return rcThenPublish_(rcEndSeason_(req, admin), 'a season ended', function (r) {
      var lines = (r.champions || []).map(function (c) { return c.className + ': ' + c.name; });
      return rcAnnSafe_('season ended', function () { return rcAnnEnded_(String(req.seasonId || ''), r.champions); },
        { title: 'The season has ended', text: lines.length ? 'Champions\n' + lines.join('\n') : 'See the final standings on the League page.', page: 'leaderboards.html' });
    });
    if (req.action === 'reopenSeason') return rcThenPublish_(rcReopenSeason_(req, admin), 'a season reopened');
    if (req.action === 'moveRound') return rcThenPublish_(rcWithLock_(function () { return rcMoveRound_(req, admin); }), 'a round moved');
    if (req.action === 'voidRound') return rcThenPublish_(rcWithLock_(function () { return rcVoidRound_(req, admin); }), 'a round voided');
    if (req.action === 'listNews') return rcListNews_();
    if (req.action === 'savePost') return rcThenPublish_(rcWithLock_(function () { return rcSavePost_(req, admin); }), 'a news post published', function (r) {
      return rcAnnSafe_('news post', function () { return rcAnnPost_(r.key); },
        { title: 'New on the News page: ' + String(req.title || '').slice(0, 150), text: 'Read it on the News page.', page: 'news.html' });
    });
    if (req.action === 'editNewsItem') return rcThenPublish_(rcWithLock_(function () { return rcEditNewsItem_(req, admin); }), 'a news item edited');
    if (req.action === 'setNewsState') return rcThenPublish_(rcWithLock_(function () { return rcSetNewsState_(req, admin); }), 'a news item withdrawn, republished or deleted');
    if (req.action === 'saveNewsPhoto') return rcSaveNewsPhoto_(req, admin);
    if (req.action === 'saveStoryPhoto') return rcThenPublish_(rcSaveStoryPhoto_(req, admin), 'a story picture swapped');
    if (req.action === 'listStewarding') { var ls = rcListStewarding_(req); if (ls && ls.ok) ls.rulingsWaiting = rcRulingsWaiting_(ls.seasonId); return ls; }
    if (req.action === 'reviewProtest') return rcWithLock_(function () { return rcReviewProtest_(req, admin); });
    /* A ruling is never posted to Discord by itself: the admin presses Announce rulings (action announceRulings, below) when ready. */
    if (req.action === 'ruleProtest') return rcThenPublish_(rcWithLock_(function () { return rcRuleProtest_(req, admin); }), 'a protest ruled');
    if (req.action === 'announceRulings') return rcAnnounceRulingsRequest_(req, admin);
    if (req.action === 'reopenProtest') {
      var reopened = rcWithLock_(function () { return rcReopenProtest_(req, admin); });
      if (reopened && reopened.ok) rcRulingUnmark_(String(req.protestId || ''));   // a changed ruling can be announced again
      return rcThenPublish_(reopened, 'a protest reopened');
    }
    if (req.action === 'ruleFlag') return rcThenPublish_(rcWithLock_(function () { return rcRuleFlag_(req, admin); }), 'a car or class change decided');
    if (req.action === 'reverseFlag') {
      var undone = rcWithLock_(function () { return rcReverseFlag_(req, admin); });
      if (undone && undone.ok) rcRulingUnmark_('pol:' + String(req.penaltyId || ''));   // a changed decision can be announced again
      return rcThenPublish_(undone, 'a car or class decision undone');
    }
    if (req.action === 'denyRound') return rcWithLock_(function () { return rcDenyRound_(req, admin); });
    if (req.action === 'cancelRound') return rcThenPublish_(rcWithLock_(function () { return rcCancelRound_(req, admin); }), 'a round cancelled or restored', function (r) {
      return rcAnnSafe_('round cancelled', function () { return rcAnnRoundCancelled_(r.roundId, r.cancelled); },
        { title: r.cancelled ? 'A round is cancelled' : 'A round is back on', text: 'The schedule on the League page is up to date.', page: 'leaderboards.html#schedule' });
    });
    if (req.action === 'announceNextRace') return rcAnnounceNextRaceRequest_(req, admin);
    /* The Discord page (Discord.gs): settings, channels, posting by hand and a custom message. The webhook addresses only ever go to a signed-in admin. */
    if (req.action === 'discordResend') return rcDiscordResend_(req, admin);
    if (req.action === 'discordClearLog') return rcDiscordClearLog_(admin);
    if (req.action === 'discordGet') return rcDiscordGet_();
    if (req.action === 'discordSave') return rcWithLock_(function () { return rcDiscordSave_(req, admin); });
    if (req.action === 'discordTest') return rcDiscordTest_(req, admin);
    if (req.action === 'discordPost') return rcDiscordPostRequest_(req, admin);
    if (req.action === 'discordCustom') return rcDiscordCustom_(req, admin);
    if (req.action === 'publishSite') { var out = rcPublishLeague_('a request on the website'); return { ok: out.ok, unchanged: !!out.unchanged, error: out.error || '' }; }
    if (req.action === 'backupSheet') return rcBackupSheet_(admin);
    if (req.action === 'listBackups') return rcListBackups_();
    if (req.action === 'listMembers') return rcListMembers_();
    if (req.action === 'saveMembers') return rcWithLock_(function () { return rcSaveMembers_(req, admin); });
    return { ok: false, error: 'unknown-action' };
  } catch (err) {
    return { ok: false, error: 'failed', detail: String((err && err.message) || err) };
  }
}

/**
 * After an action that changed what the public pages show, sends the new league data to GitHub. This runs AFTER the lock is released
 * (it talks to GitHub, which can take a few seconds) and can never undo the action: a publishing problem is only reported as
 * published: false and publishError. When GitHub is not set up yet nothing is attempted and published stays false with no error.
 */
function rcThenPublish_(result, why, announce) {
  if (!result || !result.ok) return result;
  /* Re-plan the one-time race reminders (Reminders.gs): a round may have been added, moved, cancelled or finished. Never stops the action. */
  if (typeof rcRemindersSyncSafe_ === 'function') rcRemindersSyncSafe_(why);
  if (!rcGithubConfig_()) { result.published = false; return result; }
  var pub = rcPublishLeague_(why);
  result.published = !!pub.ok;
  if (!pub.ok) {
    result.publishError = pub.error;
    rcAlertSafe_('Race Club: the website was not updated', ['Why it ran: ' + why, 'Reason: ' + String(pub.error || 'unknown').slice(0, 300), 'The Sheet changed but the public site still shows the old data. Open the Publish page and try again.']);
  }
  /* `announce` (optional): a function that turns the result into a note { title, text, page, label, color, image, fields } (see Announce.gs). It is posted to the members' Discord channel, but only
     when the site data was really updated (so the link shows the new thing), and a problem posting never changes the result. */
  if (announce && pub.ok) {
    try {
      var made = announce(result), list = Array.isArray(made) ? made : (made ? [made] : []);   // one post, or several that go out in this order
      list.forEach(function (note) { if (note) rcAnnounce_(note); });
    } catch (err) { rcLog_('(system)', 'Announcement failed', String((err && err.message) || err)); }
  }
  return result;
}

/** Runs one job at a time, so two saves or a save and a results post can never write over each other. */
function rcWithLock_(job) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return job(); } finally { try { lock.releaseLock(); } catch (err) {} }
}

/* ===================== Passwords ===================== */

/** PBKDF2 with HMAC-SHA256, one 32-byte block. Returns hex. */
function rcPbkdf2_(password, saltBytes, rounds) {
  var key = Utilities.newBlob(String(password)).getBytes();
  var u = Utilities.computeHmacSha256Signature(saltBytes.concat([0, 0, 0, 1]), key);
  var out = u.slice();
  for (var i = 1; i < rounds; i++) {
    u = Utilities.computeHmacSha256Signature(u, key);
    for (var j = 0; j < out.length; j++) out[j] ^= u[j];
  }
  return rcHex_(out);
}

function rcHexToBytes_(hex) {
  var out = [];
  for (var i = 0; i < hex.length; i += 2) { var b = parseInt(hex.substr(i, 2), 16); out.push(b > 127 ? b - 256 : b); }
  return out;
}

/** Saves an admin: a new random salt (Script Properties) and the hash of the password (Admins tab).
 *  Used by the Race Club menu. */
function rcSetAdmin_(name, password) {
  var salt = rcSha_(rcRandom_()).slice(0, 32);   // 16 random bytes as hex
  var row = { 'Name': name, 'Hash': rcPbkdf2_(password, rcHexToBytes_(salt), RC.HASH_ROUNDS),
    'Rounds': String(RC.HASH_ROUNDS), 'Changed': rcNowText_() };
  rcReplace_('Admins', rcRows_('Admins').filter(function (a) { return a['Name'] !== '' && String(a['Name']) !== name; }).concat([row]));
  // The sheet row is written first, so a failed write never leaves a new salt with an old hash.
  PropertiesService.getScriptProperties().setProperty(RC.PROP_ADMIN + name,
    JSON.stringify({ salt: salt, stamp: rcRandom_().slice(0, 12) }));   // a new stamp ends any session made with the old password
}

/** The hash and rounds for an admin from the Admins tab, or null. */
function rcAdminHash_(name) {
  var row = rcRows_('Admins').filter(function (a) { return String(a['Name']) === name; })[0];
  return row && /^[0-9a-f]{64}$/.test(String(row['Hash'])) ? { hash: String(row['Hash']), rounds: Number(row['Rounds']) || RC.HASH_ROUNDS } : null;
}

function rcAdminRecord_(name) {
  var raw = PropertiesService.getScriptProperties().getProperty(RC.PROP_ADMIN + name);
  try { return raw ? JSON.parse(raw) : null; } catch (err) { return null; }
}

/* ===================== Log in ===================== */

function rcLogin_(nameGiven, password) {
  var cache = CacheService.getScriptCache();
  var name = rcAdminName_(nameGiven), nameKey = 'F_' + (name || 'x'), allKey = 'F_ALL';
  var triesName = Number(cache.get(nameKey) || 0), triesAll = Number(cache.get(allKey) || 0);
  if (triesName >= RC.LOGIN_TRIES || triesAll >= RC.LOGIN_TRIES_ALL) return { ok: false, error: 'locked' };

  var record = name ? rcAdminRecord_(name) : null, kept = record && record.salt ? rcAdminHash_(name) : null, good = false;
  password = String(password === undefined || password === null ? '' : password);
  if (kept && password.length >= 1 && password.length <= 200) {
    good = rcSameText_(rcPbkdf2_(password, rcHexToBytes_(record.salt), kept.rounds), kept.hash);
  } else {
    // Unknown name: do the same amount of work, so the answer takes as long as a real check.
    rcPbkdf2_(password.slice(0, 200) || 'x', rcHexToBytes_('00000000000000000000000000000000'), RC.HASH_ROUNDS);
  }
  if (!good) {
    cache.put(nameKey, String(triesName + 1), RC.LOGIN_WAIT_SECONDS);
    cache.put(allKey, String(triesAll + 1), RC.LOGIN_WAIT_SECONDS);
    if (triesName + 1 === RC.LOGIN_TRIES || triesAll + 1 === RC.LOGIN_TRIES_ALL) {   // one alert when a lock starts, not one for every later try
      rcAlertSafe_('Race Club: admin login is locked', [triesName + 1 === RC.LOGIN_TRIES ? 'Too many wrong passwords for the name "' + String(name || '(none)').slice(0, 40) + '".' : 'Too many wrong passwords from all names together.', 'Logins are blocked for a short while. If this was not you, use the Race Club menu: Log every admin out, then set a new password.']);
    }
    return { ok: false, error: 'wrong' };   // the same answer for a wrong name and a wrong password
  }
  cache.remove(nameKey);
  var token = rcRandom_();
  cache.put(rcSessionKey_(token), JSON.stringify({ name: name, stamp: record.stamp }), RC.SESSION_SECONDS);
  rcLog_(name, 'Logged in', '');
  return { ok: true, name: name, token: token, seconds: RC.SESSION_SECONDS };
}

/** Sessions are kept under a hash of the token, so the token itself is never stored on Google's side. */
function rcSessionKey_(token) {
  var epoch = PropertiesService.getScriptProperties().getProperty(RC.PROP_EPOCH) || '1';
  return 'S' + epoch + '_' + rcSha_(token);
}

/** The admin name for a valid token, or '' when the token is unknown, expired, or the admin has changed. */
function rcSessionAdmin_(token) {
  if (typeof token !== 'string' || token.length < 32 || token.length > 100) return '';
  var raw = CacheService.getScriptCache().get(rcSessionKey_(token));
  if (!raw) return '';
  var s = null;
  try { s = JSON.parse(raw); } catch (err) { return ''; }
  var record = rcAdminRecord_(s.name);
  return record && record.stamp === s.stamp ? s.name : '';
}

function rcSessionEnd_(token) {
  CacheService.getScriptCache().remove(rcSessionKey_(token));
}
