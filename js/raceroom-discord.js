/* Race Club admin: Discord.
   Automation tab: a switch for every kind of automatic post, the channel each one goes to, and one pause for all automatic posts to members.
   Channels tab: the channels (name and webhook address). Two are built in: Announcements (members) and Alerts. Add more and send any kind of post to any of them.
   Post tab: post any of the usual posts by hand (results, a story, news, a season set up or ended, the next race, the reminders, steward rulings) and write a custom message.
   Activity tab: every post and alert the Sheet logged (Sent, Failed or Skipped), with filters, a Resend button on a failed row and Clear all activity.
   A switch only stops AUTOMATIC posts. A post sent from the Post tab always goes out, to the channel set on the Automation tab.
   The webhook addresses are secrets: they are only ever sent to a signed-in admin and never appear in the public league data.
   Everything is read in one request when the page opens and again after a save or a post made here (never on a timer).
   Built only from the shared builders in raceroom-shell.js (RR.*). */
(function () {
  'use strict';
  var RR = window.RR;
  var el = RR.el, add = RR.add;
  var views = { auto: RR.view('automation'), chan: RR.view('channels'), post: RR.view('post'), log: RR.view('activity') };

  var data = null, draft = null, busy = false, failed = false;
  var msg = { auto: null, chan: null, post: null, log: null };
  var picks = {};   // the item chosen for each "post by hand" row
  var custom = { channel: '', title: '', text: '', link: '', image: '' };
  var logFilter = { status: 'all', kind: 'all' };   // the two filters of the Activity tab
  var customKey = 0;   // changes after a successful post so the boxes are drawn empty again

  var HOOK_HELP = 'In Discord: right-click the channel > Edit Channel > Integrations > Webhooks > New Webhook > Copy Webhook URL.';

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function problem(res) {
    var e = res && res.error;
    if (e === 'bad-webhook') return (res.which ? res.which + ': ' : '') + 'that does not look like a Discord webhook address. ' + HOOK_HELP;
    if (e === 'name-needed') return 'Every extra channel needs a name.';
    if (e === 'name-taken') return 'Two channels are called ' + (res.which || 'the same') + '. Give each a different name.';
    if (e === 'too-many') return 'There is a limit of ' + (data ? data.maxChannels : 10) + ' extra channels.';
    if (e === 'no-webhook') return 'That channel has no webhook address yet. Add it on the [Channels tab](discord.html#channels).';
    if (e === 'nothing') return 'There is nothing to post for that choice, and the reason could not be found.';
    if (e === 'pick-one') return 'Choose which one to post first.';
    if (e === 'no-round') return 'That round is not in the Sheet any more. Press Refresh and choose again.';
    if (e === 'no-story') return 'That story is not in the Sheet any more. Press Refresh and choose again.';
    if (e === 'story-empty') return 'That story has no text yet, so there is nothing to post.';
    if (e === 'no-news-post') return 'That news post is not in the Sheet any more. Press Refresh and choose again.';
    if (e === 'no-season') return 'That season is not in the Sheet any more. Press Refresh and choose again.';
    if (e === 'no-next-race') return (res.season ? res.season + ' has' : 'That season has') + ' no race waiting: every race is already run or cancelled, so there is no next race to announce.';
    if (e === 'no-season-file') return 'The saved setup of ' + (res.season || 'that season') + ' could not be found, so its race password cannot be read. Open the [Season Wizard](season-wizard.html) to check the season.';
    if (e === 'no-password') return (res.season || 'That season') + ' has no race password saved. Set one with Change password in the [Season Wizard](season-wizard.html) (or tick No password), then post again.';
    if (e === 'build-failed') return 'The post could not be built' + (res.detail ? ' (' + res.detail + ')' : '') + '. It was written to the AdminLog tab.';
    if (e === 'no-rulings') return 'No ruling is waiting: every penalty ruling is already on Discord.';
    if (e === 'discord') return 'Discord did not accept the post. Check the webhook address on the [Channels tab](discord.html#channels), and look at the [Activity tab](discord.html#activity) for what Discord answered.';
    if (e === 'not-failed') return 'That row is not a failed post any more.';
    if (e === 'no-row') return 'That row is gone. Press Refresh.';
    if (e === 'no-payload') return 'That post was too big to keep, so it cannot be sent again. Post it again from the [Post tab](discord.html#post).';
    if (e === 'text-needed') return 'Write a message first.';
    if (e === 'bad-link') return 'The link must be a page of this site (for example news.html) or a full https address.';
    if (e === 'bad-image') return 'The picture address must start with https://.';
    return 'Could not do that. Try again.';
  }

  /* The settings being edited. Built from what the Sheet answered; nothing is written until Save settings. */
  function makeDraft() {
    draft = { paused: !!data.paused, channels: data.channels.map(function (c) { return { id: c.id, name: c.name, webhook: c.webhook, builtin: !!c.builtin }; }), routes: {} };
    data.types.forEach(function (t) { draft.routes[t.key] = { on: t.on, channel: t.channel }; });
  }

  function load() {
    if (busy) return;
    busy = true; failed = false; drawAll();
    RR.api('discordGet', {}).then(function (res) {
      busy = false;
      if (res && res.ok) {
        data = res; makeDraft();
        if (!custom.channel) custom.channel = 'announcements';
      } else failed = true;
      drawAll();
    });
  }

  function channelName(id) {
    var name = '';
    if (data) data.channels.forEach(function (c) { if (c.id === id) name = c.name; });
    return name || 'Announcements';
  }
  function channelOptions(onlyWithHook) {
    return (data ? data.channels : []).filter(function (c) { return !onlyWithHook || c.webhook; }).map(function (c) { return [c.id, c.name + (c.webhook ? '' : ' (no webhook)')]; });
  }
  function typeOf(key) { return (data ? data.types : []).filter(function (t) { return t.key === key; })[0] || { label: key }; }

  /* Shared by the tabs: opening line, a notice, and the page state. */
  function shell(view, title, text, tab) {
    view.textContent = '';
    var box = add(el('div', 'rr-panel rr-stack'), RR.heading(title), RR.inline(el('p', 'rr-body'), text, true));
    view.appendChild(box);
    if (failed) { box.appendChild(RR.notice('Could not reach the Sheet. Try again.', 'error')); return null; }
    if (data === null) { box.appendChild(RR.notice('Reading the Sheet...', 'info')); return null; }
    return box;
  }
  function note(box, tab) { if (msg[tab]) box.appendChild(RR.message(msg[tab])); }

  function save(tab, doneText) {
    var payload = { paused: draft.paused, routes: draft.routes, channels: draft.channels.map(function (c) { return { id: c.id, name: c.name, webhook: String(c.webhook || '').trim() }; }) };
    RR.api('discordSave', payload).then(function (res) {
      if (res && res.ok) { data = res; makeDraft(); msg[tab] = { text: doneText, kind: 'ok' }; }
      else msg[tab] = { text: 'Not saved. ' + problem(res), kind: 'error' };
      drawAll();
    });
  }
  function saveButton(tab, doneText) { return RR.button('Save settings', function () { save(tab, doneText); }, true); }

  /* ---------------- Automation ---------------- */

  function routeProblems() {
    var out = [];
    data.types.forEach(function (t) {
      var r = draft.routes[t.key], ch = null;
      data.channels.forEach(function (c) { if (c.id === r.channel) ch = c; });
      if ((t.group === 'manual' || r.on) && (!ch || !ch.webhook)) out.push(t.label + ' goes to ' + (ch ? ch.name : 'a channel that is gone') + ', which has no webhook address yet.');
    });
    return out;
  }

  function channelPick(key) {
    return RR.select('Channel', channelOptions(false), function (v) { draft.routes[key].channel = v; }, draft.routes[key].channel);
  }

  function drawAuto() {
    var box = shell(views.auto, 'Automatic posts',
      'A switch turns one kind of automatic post on or off, and the Sent to column says which channel gets it. To use an extra channel, add it on the [Channels tab](discord.html#channels), then choose it here. A post you send yourself from the [Post tab](discord.html#post) always goes out, even when its switch is off. Nothing is saved until you press Save settings.');
    if (!box) return;
    box.appendChild(RR.checkbox('Pause every automatic post to members (admin alerts keep working)', function (v) { draft.paused = v; }, draft.paused));
    var rows = data.types.filter(function (t) { return t.group !== 'manual'; });
    box.appendChild(RR.table([
      { key: 'what', label: 'Post' }, { key: 'on', label: 'Automatic' }, { key: 'ch', label: 'Sent to' }
    ], rows.map(function (t) {
      return { cells: { what: RR.cell(t.label, t.note), on: RR.checkbox('On', function (v) { draft.routes[t.key].on = v; }, draft.routes[t.key].on), ch: channelPick(t.key) } };
    }), 'No posts.'));
    var manual = data.types.filter(function (t) { return t.group === 'manual' && t.key !== 'custom'; });
    box.appendChild(RR.heading('Posts you send by hand'));
    box.appendChild(el('p', 'rr-body', 'These never post by themselves. Choose where they go.'));
    box.appendChild(RR.table([{ key: 'what', label: 'Post' }, { key: 'ch', label: 'Sent to' }], manual.map(function (t) {
      return { cells: { what: RR.cell(t.label, t.note), ch: channelPick(t.key) } };
    }), 'No posts.'));
    var probs = routeProblems();
    probs.forEach(function (p) { box.appendChild(RR.notice(p, 'important')); });
    box.appendChild(RR.row(saveButton('auto', 'Saved. The switches and channels are in use now.')));
    note(box, 'auto');
  }

  /* ---------------- Channels ---------------- */

  function channelRow(c) {
    var test = RR.button('Send test', function () {
      RR.api('discordTest', { channel: c.id, webhook: String(c.webhook || '').trim() }).then(function (res) {
        msg.chan = res && res.ok ? { text: 'A test line was sent to ' + (c.name || 'the channel') + '. Look for it in Discord.', kind: 'ok' } : { text: 'The test was not sent. ' + problem(res), kind: 'error' };
        drawChan();
      });
    }, false, 'chat');
    var row = [
      RR.input({ label: 'Name', value: c.name, readOnly: c.builtin, placeholder: 'For example #results', onChange: function (v) { c.name = v; } }),
      RR.input({ label: 'Webhook address', value: c.webhook, wide: true, placeholder: 'https://discord.com/api/webhooks/...', onChange: function (v) { c.webhook = v; } }),
      test
    ];
    if (!c.builtin) row.push(RR.confirmButton('Remove', 'Confirm remove: press Save settings to finish', function () {
      draft.channels = draft.channels.filter(function (x) { return x !== c; });
      msg.chan = { text: 'Removed here. Press Save settings to finish. Posts that went to it will go to Announcements.', kind: 'important' };
      drawChan();
    }));
    return RR.row.apply(null, row);
  }

  /* One line under a channel: the kinds of post that go to it right now (from the settings being edited). */
  function receivesText(c) {
    if (!c.id) return 'Save settings first, then choose this channel in the Sent to column on the [Automation tab](discord.html#automation).';
    var list = data.types.filter(function (t) { return draft.routes[t.key] && draft.routes[t.key].channel === c.id; }).map(function (t) {
      return t.label + (t.group !== 'manual' && !draft.routes[t.key].on ? ' (off)' : '');
    });
    return list.length ? 'Gets: ' + list.join(', ') + '.' : 'Nothing is sent here yet. Choose this channel in the Sent to column on the [Automation tab](discord.html#automation).';
  }

  function drawChan() {
    var box = shell(views.chan, 'Channels',
      'Each channel is a Discord channel with a webhook address. Announcements is for members and Alerts is for you only; add more if you want, for example one for results. ' + HOOK_HELP +
      ' Treat the addresses like passwords: anyone who has one can post in that channel.');
    if (!box) return;
    draft.channels.forEach(function (c) { box.appendChild(channelRow(c)); box.appendChild(RR.inline(el('p', 'rr-body'), receivesText(c), true)); });
    var extras = draft.channels.filter(function (c) { return !c.builtin; }).length;
    var addBtn = RR.button('Add channel', function () {
      draft.channels.push({ id: '', name: '', webhook: '', builtin: false });
      drawChan();
    });
    if (extras >= data.maxChannels) addBtn.disabled = true;
    box.appendChild(RR.row(addBtn, saveButton('chan', 'Saved. The channels are in use now.')));
    note(box, 'chan');
  }

  /* ---------------- Post ---------------- */

  /* The posts are grouped the way you look for them: News and Stories, Race Event and Season Announcements, Results and Rulings. desc is the line under each name. */
  var POST_GROUPS = [
    { title: 'News and Stories', posts: [
      { kind: 'story', label: 'A story', type: 'story', from: 'stories', desc: 'A race story, season preview or season recap, with a link to read it.' },
      { kind: 'news', label: 'A news post', type: 'news', from: 'posts', desc: 'A post written on the [News Editor](news-editor.html), with a link to the News page.' }
    ] },
    { title: 'Race, Event and Season Announcements', posts: [
      { kind: 'season', label: 'A season is set up', type: 'season', from: 'seasons', desc: 'The season is created: its classes, cars and calendar.' },
      { kind: 'nextrace', label: 'Next race', type: 'nextrace', from: 'seasons', desc: 'The next round in the schedule: when, where and what to drive.' },
      { kind: 'raceday', label: 'Race day reminder', type: 'reminder_day', from: 'seasons', desc: 'The morning post on race day: when the server opens, the track, the cars and the race password.' },
      { kind: 'soon', label: 'Server opens soon reminder', type: 'reminder_soon', from: 'seasons', desc: 'The short post just before the server opens, with the race password.' },
      { kind: 'password', label: 'Password updated', type: 'password', from: 'seasons', desc: 'Tells drivers the race password changed. It carries the new password, hidden until a member clicks it, and the next race.' },
      { kind: 'ended', label: 'A season has ended', type: 'ended', from: 'seasons', desc: 'The season is over: the champions and the final standings.' }
    ] },
    { title: 'Results and Rulings', posts: [
      { kind: 'results', label: 'Results are in', type: 'results', from: 'rounds', desc: 'The results of a confirmed round, with the standings.' },
      { kind: 'rulings', label: 'Steward rulings', type: 'rulings', from: 'seasons', desc: 'The penalties and car or class decisions from the stewards that are not on Discord yet.' }
    ] }
  ];
  var POSTS = [];
  POST_GROUPS.forEach(function (g) { g.posts.forEach(function (p) { POSTS.push(p); }); });

  function pickOptions(p) {
    var list = data.options[p.from] || [];
    if (p.from === 'seasons') {
      var sorted = list.slice().sort(function (a, b) { return (b.id === data.options.activeSeason ? 1 : 0) - (a.id === data.options.activeSeason ? 1 : 0); });
      return sorted.map(function (s) { return [s.id, s.label + (p.kind === 'rulings' ? ' · ' + s.waitingRulings + ' waiting' : '')]; });
    }
    return list.map(function (x) { return [x.id, x.label.length > 70 ? x.label.slice(0, 67) + '...' : x.label]; });
  }

  function postRow(p) {
    var opts = pickOptions(p), route = draft.routes[p.type] || { channel: 'announcements' };
    var label = RR.kv(p.label, 'Goes to ' + channelName(route.channel)), about = el('p', 'rr-body', p.desc);
    if (!opts.length) return add(el('div', 'rr-stack'), RR.row(label, el('p', 'rr-body', 'Nothing to choose from yet.')), about);
    if (!picks[p.kind] || !opts.some(function (o) { return o[0] === picks[p.kind]; })) picks[p.kind] = opts[0][0];
    var select = RR.select('Choose', opts, function (v) { picks[p.kind] = v; }, picks[p.kind]);
    var go = RR.confirmButton('Announce', 'Confirm: post to Discord', function () {
      RR.api('discordPost', { kind: p.kind, id: picks[p.kind] }).then(function (res) {
        if (res && res.ok) {
          msg.post = { text: p.kind === 'rulings' ? 'Posted to Discord: ' + plural(res.rulings, 'ruling', 'rulings') + ' in ' + plural(res.posts, 'post', 'posts') + '.' : 'Posted to Discord: ' + res.title, kind: 'ok' };
          load();
        } else { msg.post = { text: 'Not posted. ' + problem(res), kind: 'error' }; drawPost(); }
      });
    });
    return add(el('div', 'rr-stack'), RR.row(label, select, go), about);
  }

  function drawPost() {
    var box = shell(views.post, 'Post by hand',
      'Find the post in its group, choose which one, and press Announce. These go out even when their automatic switch is off, to the channel set on the [Automation tab](discord.html#automation). A post cannot be taken back from here: delete it in Discord. The race reminders and the Password updated post include the current race password, hidden until a member clicks it.');
    if (!box) return;
    note(box, 'post');
    POST_GROUPS.forEach(function (g) {
      var panel = add(el('div', 'rr-panel rr-stack'), RR.heading(g.title));
      g.posts.forEach(function (p) { panel.appendChild(postRow(p)); });
      views.post.appendChild(panel);
    });

    var cbox = add(el('div', 'rr-panel rr-stack'), RR.heading('Custom message'),
      el('p', 'rr-body', 'Write your own message. With only a message it posts as plain text. Add a title, a link or a picture and it posts as a card like the other posts. Mentions such as @everyone do not ping anyone.'));
    var withHook = channelOptions(true);
    if (!withHook.length) cbox.appendChild(RR.notice('No channel has a webhook address yet. Add one on the [Channels tab](discord.html#channels).', 'important'));
    else {
      if (!withHook.some(function (o) { return o[0] === custom.channel; })) custom.channel = withHook[0][0];
      cbox.appendChild(RR.row(RR.select('Channel', withHook, function (v) { custom.channel = v; }, custom.channel)));
      var form = el('div', 'rr-stack');
      form.setAttribute('data-key', String(customKey));
      form.appendChild(RR.input({ label: 'Title (optional)', value: custom.title, wide: true, onChange: function (v) { custom.title = v; } }));
      form.appendChild(RR.textarea({ label: 'Message (up to 1,800 characters)', value: custom.text, onChange: function (v) { custom.text = v.slice(0, 1800); } }));
      form.appendChild(RR.input({ label: 'Link (optional): a page like news.html, or a full https address', value: custom.link, wide: true, onChange: function (v) { custom.link = v; } }));
      form.appendChild(RR.input({ label: 'Picture address (optional): starts with https://', value: custom.image, wide: true, onChange: function (v) { custom.image = v; } }));
      cbox.appendChild(form);
      var send = RR.confirmButton('Announce message', 'Confirm: post this message to Discord', function () {
        RR.api('discordCustom', { channel: custom.channel, title: custom.title, text: custom.text, link: custom.link, image: custom.image }).then(function (res) {
          if (res && res.ok) {
            var where = channelName(custom.channel);
            custom.title = ''; custom.text = ''; custom.link = ''; custom.image = ''; customKey++;
            msg.post = { text: 'Your message was posted to ' + where + '.', kind: 'ok' };
            load();
          } else { msg.post = { text: 'Not posted. ' + problem(res), kind: 'error' }; drawPost(); }
        });
      }, undefined, function () {
        if (!custom.text.trim()) { msg.post = { text: problem({ error: 'text-needed' }), kind: 'error' }; drawPost(); return false; }
        return true;
      });
      cbox.appendChild(RR.row(send));
    }
    views.post.appendChild(cbox);
  }

  /* ---------------- Activity ---------------- */

  var STATUS_OPTIONS = [['all', 'All'], ['Sent', 'Sent'], ['Failed', 'Failed'], ['Skipped', 'Skipped'], ['Resent', 'Resent']];
  var KIND_OPTIONS = [['all', 'All'], ['alerts', 'Alerts'], ['posts', 'Posts']];

  /* A segment with the remembered option pressed (RR.segment starts on the first one). */
  function segment(opts, value, onChange) {
    var seg = RR.segment(opts, onChange);
    Array.prototype.forEach.call(seg.children, function (b, i) { b.setAttribute('aria-pressed', opts[i][0] === value ? 'true' : 'false'); });
    return seg;
  }

  /* A small label above a control (RR.kv only takes text). */
  function labeled(text, node) { return add(el('div', 'rr-kv'), RR.label(text), node); }

  function resendButton(a) {
    return RR.confirmButton('Resend', 'Confirm resend to Discord', function () {
      RR.api('discordResend', { id: a.id }).then(function (res) {
        msg.log = res && res.ok ? { text: 'Sent again: ' + (a.title || a.kindLabel), kind: 'ok' }
          : { text: 'Not sent. ' + problem(res) + (res && res.detail ? ' (' + res.detail + ')' : ''), kind: 'error' };
        load();
      });
    });
  }

  function clearButton() {
    return RR.confirmButton('Clear all activity', 'Confirm clear all activity', function () {
      RR.api('discordClearLog', {}).then(function (res) {
        msg.log = res && res.ok ? { text: 'Cleared ' + plural(res.cleared, 'row', 'rows') + ' from this page and the Sheet.', kind: 'ok' } : { text: 'Not cleared. Try again.', kind: 'error' };
        load();
      });
    });
  }

  function drawLog() {
    var refresh = RR.button(busy ? 'Reading...' : 'Refresh', load);
    if (busy) refresh.disabled = true;
    var box = shell(views.log, 'Activity', 'Every post and alert, with whether it was sent, failed or skipped. A failed row has a Resend button. Skipped means its switch was off, posts were paused or the channel had no webhook.');
    if (!box) return;
    var act = data.activity, c = act.counts;
    box.appendChild(RR.statRow([
      RR.stat('Failed', c.Failed, c.Failed ? 'Press Resend on the row' : 'Nothing to fix'), RR.stat('Sent', c.Sent), RR.stat('Skipped', c.Skipped), RR.stat('Resent', c.Resent)
    ], true));
    var filters = RR.row(
      labeled('Show', segment(STATUS_OPTIONS, logFilter.status, function (v) { logFilter.status = v; drawLog(); })),
      labeled('Type', segment(KIND_OPTIONS, logFilter.kind, function (v) { logFilter.kind = v; drawLog(); })),
      add(el('div', 'rr-row-end'), refresh, clearButton())   // the two buttons sit at the right end of the filter row
    );
    filters.classList.add('rr-row-filters');   // tighter spacing so the whole row fits on one line in a narrower window
    box.appendChild(filters);
    var rows = act.rows.filter(function (a) {
      return (logFilter.status === 'all' || a.status === logFilter.status) && (logFilter.kind === 'all' || (logFilter.kind === 'alerts' ? a.alert : !a.alert));
    });
    /* Four columns so everything fits on a narrow window: the time with who did it, the kind with its channel, the status (a failed row has its Resend button right under it), and what happened. */
    box.appendChild(RR.table([
      { key: 'when', label: 'When', sorted: true }, { key: 'kind', label: 'Kind' }, { key: 'status', label: 'Status' }, { key: 'what', label: 'What' }
    ], rows.map(function (a) {
      var detail = a.detail + (a.status === 'Failed' && !a.canResend ? ' Post it again from the Post tab.' : '');
      var status = a.status === 'Failed' ? add(el('div', 'rr-stack rr-stack-tight'), el('span', 'rr-red', a.status), a.canResend ? resendButton(a) : null) : a.status;
      return { cells: { when: RR.cell(a.when, a.by), kind: RR.cell(a.alert ? 'Alert' : a.kindLabel, a.channel || '-'), status: status, what: RR.cell(a.title || a.kindLabel, detail) } };
    }), act.total ? 'Nothing matches these filters.' : 'Nothing yet.'));
    if (act.total > act.rows.length) box.appendChild(el('p', 'rr-body', 'Showing the newest ' + act.rows.length + ' of ' + act.total + ' rows. The Sheet keeps the newest 1,000 in its DiscordLog tab.'));
    note(box, 'log');
  }

  function drawAll() { drawAuto(); drawChan(); drawPost(); drawLog(); }

  drawAll();
  load();
})();
