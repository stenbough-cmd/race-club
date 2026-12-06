#!/usr/bin/env node
/*
 * Race Club: one real-life photo of every RaceRoom track, from Wikipedia and Wikimedia Commons. Run it by hand, once (and again only for new tracks).
 *
 * Saved into assets/r3e/:
 *   tracks/<track id>/hero-image.jpg   the photo (1600 px wide at most), in the same numbered folder as the store's pictures
 *   hero-images.json                   per track: the file, the Wikipedia page, the Commons page and the credit line (used as the photo's caption)
 *   hero-images-report.json            which article each track matched, and the tracks that got no photo
 *
 * How a photo is chosen: the track's venue name is searched on Wikipedia; the article's lead picture is tried first, then the other
 * pictures in the article. A picture is only taken when it is a landscape photo (not a map, logo or flag), at least 1200 px wide, and its
 * licence is free to reuse (CC BY, CC BY-SA, CC0 or public domain). The credit line names the photographer and the licence.
 *
 *   node tools/r3e-hero-images.mjs --dry-run     show which article each track matches and which photo it would take. Nothing is saved.
 *   node tools/r3e-hero-images.mjs               tracks that do not have a photo yet
 *   node tools/r3e-hero-images.mjs --refresh     every track again
 *   node tools/r3e-hero-images.mjs --candidates --only 1670   saves up to 8 usable photos of that track (leave out --only to do every track; tracks of one venue share) into tracks/<id>/_candidates/ with a credits.txt, so you can look and choose
 *   --only <track id>[,<id>]   just these tracks
 *   --overrides <file>   (tools/r3e-hero-overrides.json) fixes a wrong match: { "2812": { "title": "Nürburgring Nordschleife" }, "12419": { "file": "File:Something.jpg" } }
 *
 * Needs Node 18 or newer. Uses nothing but what Node already has.
 */
import fs from 'node:fs';
import path from 'node:path';

const opts = { cands: false, dry: false, refresh: false, only: null, overrides: 'tools/r3e-hero-overrides.json', root: 'assets/r3e' };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--dry-run') opts.dry = true; else if (a === '--candidates') opts.cands = true; else if (a === '--refresh') opts.refresh = true;
  else if (a === '--only') opts.only = String(process.argv[++i]).split(',').map(s => s.trim());
  else if (a === '--overrides') opts.overrides = process.argv[++i];
  else { console.error('Unknown option: ' + a); process.exit(2); }
}
const API = 'https://en.wikipedia.org/w/api.php';
const UA = 'RaceClubSite/1.0 (https://www.raceclubonline.com; admin@raceclubonline.com)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BAD_NAME = /map|logo|layout|flag|icon|diagram|signature|symbol|poster|crest|badge|scheme|\.svg$|\.gif$|\.png$|\.webm$|\.ogv$|\.pdf$|\.tif/i;
const FREE = /^(cc[ -]?by|cc0|public domain|pd|attribution|fal|gfdl)/i;

async function call(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  for (let tries = 0; tries < 5; tries++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (tries + 1)); continue; }
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
    return res.json();
  }
  throw new Error('Wikipedia kept refusing: ' + url);
}
const tidy = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const titleCase = s => String(s).toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

/* The articles worth trying for a venue, best first. */
async function findArticles(venue, country) {
  const q = titleCase(venue);
  const found = [];
  for (const term of [q + ' motor racing circuit', q + ' ' + titleCase(country), q]) {
    const d = await call({ action: 'query', list: 'search', srsearch: term, srlimit: '4' });
    for (const hit of (d.query && d.query.search) || []) {
      if (/^(list of|\d{4} )/i.test(hit.title)) continue;
      if (!found.includes(hit.title)) found.push(hit.title);
    }
    if (found.length >= 3) break;
    await sleep(250);
  }
  return found.slice(0, 4);
}

/* The picture files of an article: the lead picture first, then the rest. */
async function articleFiles(title) {
  const d = await call({ action: 'query', titles: title, prop: 'pageimages|images', piprop: 'name', imlimit: '60', redirects: '1' });
  const page = d.query && d.query.pages && d.query.pages[0];
  if (!page || page.missing) return null;
  const lead = page.pageimage ? 'File:' + page.pageimage.replace(/_/g, ' ') : '';
  const rest = (page.images || []).map(x => x.title);
  const list = [];
  for (const f of [lead, ...rest]) if (f && !list.includes(f)) list.push(f);
  return { title: page.title, files: list };
}

/* Is this file a free landscape photo? Returns what is needed to save it and credit it, or null. */
async function checkFile(file) {
  if (!/\.jpe?g$/i.test(file) || BAD_NAME.test(file.replace(/\.jpe?g$/i, ''))) return null;
  const d = await call({ action: 'query', titles: file, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1600',
    iiextmetadatafilter: 'LicenseShortName|Artist|Credit|NonFree|Restrictions' });
  const p = d.query && d.query.pages && d.query.pages[0];
  const ii = p && p.imageinfo && p.imageinfo[0];
  if (!ii) return null;
  const meta = ii.extmetadata || {};
  const lic = tidy(meta.LicenseShortName && meta.LicenseShortName.value);
  if (!lic || !FREE.test(lic) || (meta.NonFree && /true|1|yes/i.test(String(meta.NonFree.value))) || (meta.Restrictions && tidy(meta.Restrictions.value))) return null;
  if (ii.width < 1200 || ii.width < ii.height * 1.2) return null;
  let artist = tidy(meta.Artist && meta.Artist.value) || tidy(meta.Credit && meta.Credit.value) || 'Unknown photographer';
  if (artist.length > 60) artist = artist.slice(0, 57).replace(/\s+\S*$/, '') + '...';
  return { file: p.title, url: ii.thumburl || ii.url, page: ii.descriptionurl, licence: lic, artist };
}

async function download(url, dest) {
  for (let tries = 0; tries < 4; tries++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429 || res.status >= 500) { await sleep(3000 * (tries + 1)); continue; }
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 20000) throw new Error('Too small to be a photo: ' + url);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    return buf.length;
  }
  throw new Error('Download kept failing: ' + url);
}

const tracks = JSON.parse(fs.readFileSync(path.join(opts.root, 'tracks.json'), 'utf8')).tracks;
const outFile = path.join(opts.root, 'hero-images.json');
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { v: 1, heroes: {} };
const overrides = fs.existsSync(opts.overrides) ? JSON.parse(fs.readFileSync(opts.overrides, 'utf8')) : {};
const report = { matched: {}, noPhoto: [] };
const byVenue = {};

/* --candidates: save several usable photos of the chosen track(s) to look at. Nothing else is changed. */
if (opts.cands) {
  const venueDone = {};   // venue -> the _candidates folder already made for it (tracks of one venue share the photos)
  for (const id of (opts.only || Object.keys(tracks))) {
    const t = tracks[id];
    if (!t) { console.error('No track ' + id); continue; }
    const ov = overrides[id] || {};
    const dir0 = path.join(opts.root, 'tracks', id, '_candidates');
    if (!opts.refresh && !opts.only && fs.existsSync(path.join(dir0, 'credits.txt'))) { venueDone[t.venue + '|' + (ov.title || '')] = dir0; continue; }
    const vk = t.venue + '|' + (ov.title || ''), same = venueDone[vk];
    if (same && fs.existsSync(path.join(same, 'credits.txt'))) {
      fs.mkdirSync(dir0, { recursive: true });
      for (const f of fs.readdirSync(same)) fs.copyFileSync(path.join(same, f), path.join(dir0, f));
      console.log(id + ' ' + t.venue + ': same venue as an earlier track, photos copied');
      continue;
    }
    const titles = ov.title ? [ov.title] : await findArticles(t.venue, t.country);
    console.log(id + ' ' + t.venue + ': articles tried: ' + titles.join(' | '));
    const got = [], seen = {};
    for (const title of titles) {
      const a = await articleFiles(title);
      if (!a) continue;
      for (const f of a.files.slice(0, 60)) {
        if (got.length >= 8) break;
        if (seen[f]) continue; seen[f] = true;
        const pick = await checkFile(f);
        if (pick) { pick.article = a.title; got.push(pick); console.log('  found ' + pick.file + ' (' + pick.licence + ')'); }
        await sleep(120);
      }
      if (got.length >= 8) break;
    }
    const dir = path.join(opts.root, 'tracks', id, '_candidates');
    const lines = [];
    for (let i = 0; i < got.length; i++) {
      try { await download(got[i].url, path.join(dir, (i + 1) + '.jpg')); lines.push((i + 1) + '.jpg | ' + got[i].file + ' | article: ' + got[i].article + ' | Photo: ' + got[i].artist + ', ' + got[i].licence + ' | ' + got[i].page); }
      catch (err) { console.error('Could not save ' + got[i].file + ': ' + err.message); }
      await sleep(500);
    }
    if (lines.length) fs.writeFileSync(path.join(dir, 'credits.txt'), lines.join('\n') + '\n');
    if (lines.length) venueDone[vk] = dir; else console.log('  NO usable photos for ' + id + ' ' + t.venue);
    console.log('Saved ' + lines.length + ' photos to ' + dir);
  }
  process.exit(0);
}
   // venue name -> the photo found (tracks of one venue share it)

for (const id of Object.keys(tracks)) {
  if (opts.only && !opts.only.includes(id)) continue;
  const t = tracks[id];
  if (!opts.refresh && !opts.dry && done.heroes[id] && fs.existsSync(path.join(opts.root, 'tracks', id, done.heroes[id].file))) continue;
  const ov = overrides[id] || {};
  const key = t.venue + '|' + (ov.title || '') + '|' + (ov.file || '');
  let pick = byVenue[key], article = '';
  if (pick === undefined) {
    pick = null;
    try {
      if (ov.file) {
        pick = await checkFile(ov.file.startsWith('File:') ? ov.file : 'File:' + ov.file);
        article = 'override file';
      } else {
        const titles = ov.title ? [ov.title] : await findArticles(t.venue, t.country);
        for (const title of titles) {
          const a = await articleFiles(title);
          if (!a) continue;
          for (const f of a.files.slice(0, 40)) {
            pick = await checkFile(f);
            if (pick) break;
            await sleep(120);
          }
          if (pick) { article = a.title; break; }
        }
        report.matched[id + ' ' + t.venue] = { tried: titles, used: article || null };
      }
    } catch (err) { console.error(id + ' ' + t.venue + ': ' + err.message); }
    if (pick) pick.article = article;
    byVenue[key] = pick;
    await sleep(300);
  } else if (pick) article = pick.article;
  if (!pick) { console.log('NO PHOTO  ' + id + '  ' + t.venue); report.noPhoto.push(id + ' ' + t.venue); continue; }
  const credit = 'Photo: ' + pick.artist + ', ' + pick.licence + ', Wikimedia Commons';
  console.log((opts.dry ? 'WOULD USE ' : 'SAVED     ') + id + '  ' + t.venue + '  <-  ' + pick.file + '  (article: ' + article + ')  ' + credit);
  if (opts.dry) continue;
  try {
    const dest = path.join(opts.root, 'tracks', id, 'hero-image.jpg');
    await download(pick.url, dest);
    done.heroes[id] = { file: 'hero-image.jpg', article: article, commons: pick.page, credit: credit };
    fs.writeFileSync(outFile, JSON.stringify(done, null, 1));
  } catch (err) { console.error('Could not save ' + id + ': ' + err.message); report.noPhoto.push(id + ' ' + t.venue); }
  await sleep(500);
}
if (!opts.dry) fs.writeFileSync(path.join(opts.root, 'hero-images-report.json'), JSON.stringify(report, null, 1));
console.log('\nDone. ' + Object.keys(done.heroes).length + ' tracks have a photo; ' + report.noPhoto.length + ' got none this run.' + (opts.dry ? ' (dry run, nothing saved)' : ''));
if (report.noPhoto.length) console.log('No photo: ' + report.noPhoto.join('; ') + '\nFix a wrong or missing one in tools/r3e-hero-overrides.json (see the top of this file), then run again.');
