/**
 * RACE CLUB (RaceRoom) -- Apps Script project. END OF SEASON.
 *
 * The "Season" tab of the Results page (league-management.html).
 *
 * End season: one champion per class, taken from the official standings (drop weeks and steward penalties applied, tie-break by wins, then
 * second places and so on). It then sets the season's Status to Finished, saves the champions and the end date on the Seasons tab and writes the
 * season recap story (kind 'finale', byline Race Club Press, shown on the News page; edit, rewrite or hide it in the News Editor).
 * It refuses while a round is waiting for your decision, while a protest is open, or when no round has been raced. A season with rounds not
 * raced yet is ended only when the request says allowUnfinished (the page asks first).
 * Reopen season: undo. The season is Active again, the champions are cleared and the recap story is withdrawn.
 * Website requests (rcApi_ in Web.gs, admin only): getSeasonEnd, endSeason, reopenSeason.
 */

/** The league's season object for one season id (the public data shape), or null. */
function rcEndLeagueSeason_(seasonId) {
  var league = rcBuildLeague_();
  var s = league.seasons.filter(function (x) { return x.id === String(seasonId); })[0];
  return s ? { season: s, league: league } : null;
}

/** Champion of every class from a league season: [{ cls, className, uid, name, points, wins, runnerUp, margin }]. */
function rcEndChampions_(found) {
  var s = found.season, nameBy = {}, out = [], idx = rcR3eIndex_();
  found.league.drivers.forEach(function (d) { nameBy[String(d.id)] = d.name; });
  Object.keys(s.order || {}).forEach(function (cls) {
    var list = s.order[cls];
    if (!list.length) return;
    var t = s.totalsWith, top = list[0], second = list[1];
    out.push({ cls: String(cls), className: String(idx.classes[String(cls)] || ('Class ' + cls)), uid: String(top), name: nameBy[String(top)] || String(top),
      points: Math.round((t[top].total) * 100) / 100, wins: (t[top].places && t[top].places[0]) || 0,
      runnerUp: second ? (nameBy[String(second)] || String(second)) : '', margin: second ? Math.round((t[top].total - t[second].total) * 100) / 100 : 0 });
  });
  out.sort(function (a, b) { return a.className.localeCompare(b.className); });
  return out;
}

/** Why a season cannot be ended now (words the page maps to messages), plus counts. */
function rcEndState_(seasonId) {
  var seasonRow = rcRows_('Seasons').filter(function (s) { return String(s['Season ID']) === String(seasonId); })[0];
  if (!seasonRow) return null;
  var rounds = rcRows_('Rounds').filter(function (r) { return String(r['Season ID']) === String(seasonId) && String(r['Type']) === 'Race'; });
  var ids = {};
  rounds.forEach(function (r) { ids[String(r['Round ID'])] = true; });
  var live = rounds.filter(function (r) { var st = String(r['Status']); return st === 'Provisional' || st === 'Final'; }).length;
  var cancelled = rounds.filter(function (r) { return String(r['Status']) === 'Cancelled'; }).length;
  var waiting = rcRows_('Inbox').filter(function (r) { var st = String(r['Status']); return ids[String(r['Round ID'])] && (st === 'AWAITING' || st === 'HELD'); })
    .map(function (r) { return String(r['Round ID']); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).length;
  var open = 0;
  rcRows_('Protests').forEach(function (p) { if (ids[String(p['Round ID'])] && String(p['Status']) !== 'Ruled') open++; });
  var zone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), nowMs = Date.now(), windowOpen = 0;
  rounds.forEach(function (r) {
    var stt = String(r['Status']);
    if ((stt === 'Provisional' || stt === 'Final') && rcZoneMs_(rcDateText_(r['Protest closes']), zone) > nowMs) windowOpen++;
  });
  var flagsOpen = 0;
  try { flagsOpen = rcPolicyFlags_(String(seasonId), rcRows_('Penalties'), {}).filter(function (f) { return f.state === 'open'; }).length; } catch (errF) { flagsOpen = 0; }
  var blockers = [];
  if (!live) blockers.push('no-rounds');
  if (waiting) blockers.push('results-waiting');
  if (open) blockers.push('protests-open');
  if (flagsOpen) blockers.push('flags-open');
  if (windowOpen) blockers.push('window-open');
  var champions = {};
  try { champions = JSON.parse(String(seasonRow['Champions'] || '{}')) || {}; } catch (err) { champions = {}; }
  return { row: seasonRow, total: rounds.length, live: live, cancelled: cancelled, notRun: rounds.length - live - cancelled, waiting: waiting, windowOpen: windowOpen, openProtests: open, openFlags: flagsOpen, blockers: blockers, champions: champions };
}

/** Request "getSeasonEnd": { seasonId (optional) }. What the Season tab shows. */
function rcGetSeasonEnd_(req) {
  try { rcEnsureColumns_('Seasons'); } catch (err0) { /* the columns are added on the first end */ }
  var seasons = rcRows_('Seasons').filter(function (s) { return String(s['Season ID']) !== ''; });
  var list = seasons.map(function (s) { return { seasonId: String(s['Season ID']), name: String(s['Name']), status: String(s['Status']) }; });
  var id = String(req && req.seasonId || '');
  if (!list.some(function (s) { return s.seasonId === id; })) {
    var active = list.filter(function (s) { return s.status === 'Active'; })[0] || list[list.length - 1];
    id = active ? active.seasonId : '';
  }
  var out = { ok: true, seasons: list, seasonId: id };
  if (!id) return out;
  var st = rcEndState_(id);
  out.season = { seasonId: id, name: String(st.row['Name']), status: String(st.row['Status']), ended: rcDmy_(rcDateText_(st.row['Ended']).slice(0, 10)), total: st.total, live: st.live, cancelled: st.cancelled,
    notRun: st.notRun, waiting: st.waiting, openProtests: st.openProtests, blockers: st.blockers };
  var finished = String(st.row['Status']) === 'Finished', found = null;
  try { found = rcEndLeagueSeason_(id); } catch (err) { found = null; }
  if (found) {
    var champs = rcEndChampions_(found);
    if (finished && Object.keys(st.champions).length) {
      champs = champs.map(function (c) { var kept = st.champions[c.cls]; return kept && kept.uid ? Object.assign({}, c, { uid: kept.uid, name: kept.name, points: kept.points }) : c; });
    }
    out.champions = champs;
  } else out.champions = [];
  var story = rcRows_('Stories').filter(function (r) { return String(r['Season ID']) === id && String(r['Kind']) === 'finale'; })[0];
  out.story = story ? rcStoryState_(story) : null;
  return out;
}

/**
 * Request "endSeason": { seasonId, allowUnfinished }. Fixes the champions, sets Status Finished, writes the recap story.
 * The story is written after the status change (talking to Gemini must not hold the lock); if it fails the season is still ended and the page offers Retry.
 */
function rcEndSeason_(req, admin) {
  var seasonId = String(req.seasonId || '');
  var res = rcWithLock_(function () {
    var st = rcEndState_(seasonId);
    if (!st) return { ok: false, error: 'no-season' };
    if (String(st.row['Status']) === 'Finished') return { ok: false, error: 'already-ended' };
    if (st.blockers.length) return { ok: false, error: st.blockers[0], blockers: st.blockers };
    if (st.notRun > 0 && !req.allowUnfinished) return { ok: false, error: 'rounds-left', notRun: st.notRun };
    var found = rcEndLeagueSeason_(seasonId);
    if (!found) return { ok: false, error: 'no-season' };
    var champs = rcEndChampions_(found), keep = {};
    champs.forEach(function (c) { keep[c.cls] = { uid: c.uid, name: c.name, points: c.points }; });
    rcEnsureColumns_('Seasons');
    rcStewardUpdate_('Seasons', 'Season ID', seasonId, { 'Status': 'Finished', 'Champions': JSON.stringify(keep), 'Ended': rcNowText_() });
    /* Rounds that were never raced are cancelled, so nothing can be confirmed into a finished season. */
    /* The ids are kept on the season so Reopen season can bring back exactly these rounds (a round you cancelled yourself stays cancelled). */
    var cancelledNow = [];
    rcRows_('Rounds').filter(function (r) { return String(r['Season ID']) === seasonId && String(r['Type']) === 'Race' && ['Provisional', 'Final', 'Cancelled'].indexOf(String(r['Status'])) < 0; })
      .forEach(function (r) { cancelledNow.push(String(r['Round ID'])); rcStewardUpdate_('Rounds', 'Round ID', String(r['Round ID']), { 'Status': 'Cancelled' }); });
    rcStewardUpdate_('Seasons', 'Season ID', seasonId, { 'Ended cancelled': cancelledNow.join(',') });
    rcLog_(admin, 'Season ended', seasonId + ' ' + String(st.row['Name']) + ' | ' + champs.map(function (c) { return c.className + ': ' + c.name; }).join('; '));
    return { ok: true, champions: champs };
  });
  if (!res.ok) return res;
  /* force: a recap left over from an earlier ending is replaced. The recap is shown again only once the new one is written. */
  res.story = rcStoryWrite_(seasonId, 'finale', '', true);
  if (res.story && res.story.ok && !res.story.already) {
    var fin = rcRows_('Stories').filter(function (r) { return String(r['Season ID']) === seasonId && String(r['Kind']) === 'finale'; })[0];
    if (fin && String(fin['Hidden'] || '') !== '') rcStoryUpdate_(String(fin['Story ID']), { 'Hidden': '' });
  }
  return res;
}

/** Request "reopenSeason": { seasonId }. Undo the end: Active again, champions cleared, the recap story withdrawn (not erased). */
function rcReopenSeason_(req, admin) {
  var seasonId = String(req.seasonId || '');
  return rcWithLock_(function () {
    var st = rcEndState_(seasonId);
    if (!st) return { ok: false, error: 'no-season' };
    if (String(st.row['Status']) !== 'Finished') return { ok: false, error: 'not-ended' };
    rcEnsureColumns_('Seasons');
    var restore = {};
    String(st.row['Ended cancelled'] || '').split(',').forEach(function (id) { if (id) restore[id] = true; });
    var restored = 0;
    rcRows_('Rounds').forEach(function (r) {
      if (restore[String(r['Round ID'])] && String(r['Season ID']) === seasonId && String(r['Status']) === 'Cancelled') { rcStewardUpdate_('Rounds', 'Round ID', String(r['Round ID']), { 'Status': 'Scheduled' }); restored++; }
    });
    rcStewardUpdate_('Seasons', 'Season ID', seasonId, { 'Status': 'Active', 'Champions': '', 'Ended': '', 'Ended cancelled': '' });
    var story = rcRows_('Stories').filter(function (r) { return String(r['Season ID']) === seasonId && String(r['Kind']) === 'finale'; })[0];
    if (story && String(story['Hidden'] || '') === '') rcStoryUpdate_(String(story['Story ID']), { 'Hidden': 'withdrawn' });
    rcLog_(admin, 'Season reopened', seasonId + (restored ? ' | ' + restored + ' round(s) brought back' : ''));
    return { ok: true, restored: restored };
  });
}
