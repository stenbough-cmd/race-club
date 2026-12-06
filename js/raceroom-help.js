/* Race Club public Help page: the league rules in short.
   Four tabs: The league (format and how a round goes), Race Conduct (how we expect drivers to race), Points (how a race scores), Penalties (stewarding and protests).
   The text is plain and written here. If a rule changes in the league, change it here too (Website Documentation, "How to change things").
   Built only from the shared builders in raceroom-shell.js (RR.*). */
(function () {
  'use strict';
  var RR = window.RR, el = RR.el, add = RR.add;

  function panel(title, items, extra) {
    var p = el('div', 'rr-panel rr-stack');
    p.appendChild(RR.heading(title));
    var ul = el('ul', 'rr-body rr-list');
    items.forEach(function (t) { ul.appendChild(RR.inline(el('li'), t, true)); });   /* [text](page.html#tab) is a link */
    p.appendChild(ul);
    if (extra) { var a = extra.querySelector('a'); if (a) { a.target = '_blank'; a.rel = 'noopener'; } p.appendChild(extra); }
    return p;
  }
  function stack() {
    var s = el('div', 'rr-stack');
    for (var i = 0; i < arguments.length; i++) s.appendChild(arguments[i]);
    return s;
  }

  /* ---------------- The league ---------------- */
  add(RR.view('league'), stack(
    panel('The format', [
      "Race Club is a RaceRoom league run in seasons. Each season has its own classes, cars, rules and calendar.",
      "A round is one night on a dedicated server: practice, qualifying, then one or more races. The [Season tab](leaderboards.html#season) shows the exact format.",
      "[Join the Discord](discord) to get the server name and, if the league has one, its password. There is no sign up on this site. You are in a season once you finish a session in one of its rounds.",
      "Names, results and lap times are public."
    ], RR.row(RR.linkButton('Join the Discord', RR.discord, 'chat'))),
    panel('One car for the season', [
      "Pick one car and class and stay in it all season. The first class you race in is your class for the whole season, and you can only ever score points in it.",
      "Results in any other class are never counted, and the stewards are told about them as soon as the results are uploaded. Racing a later round in another car can also get you disqualified from that night.",
      "Using the same livery all season is encouraged, but it is not a rule."
    ]),
    panel('After the race', [
      "RaceRoom decides the result. The finishing order and every penalty given in the game stand.",
      "The results are checked and posted on the [Race Results](leaderboards.html#results) tab, and the [Standings](leaderboards.html#standings) update at once. The race story follows later on the [News](news.html) page.",
      "You can [file a protest](protest.html) for 12 hours after the scheduled start of the round. The round counts in the standings as soon as it is confirmed, and a ruling can still change them.",
      "At the end of the season the champion of each class is crowned."
    ])
  ));

  /* ---------------- Race Conduct ---------------- */
  add(RR.view('conduct'), stack(
    panel('The standard', [
      "Race Club follows the standard rules of motorsport. Race hard, race clean, and leave the other driver room.",
      "No blocking. Pick one line to defend and hold it. Do not move to cover a car that is already alongside or close behind.",
      "No weaving. Do not swing from side to side to slow a car behind you.",
      "Race the driver next to you. Give them a car width of room, and expect the same back.",
      "Rejoin safely. After a spin or an off, wait until the track is clear, then rejoin without crossing the path of anyone at speed.",
      "Not everyone will finish first. Good racing is a fight over every position, not only the lead."
    ]),
    panel('Braking and closing up', [
      "Brake earlier. A gap of 0.3 seconds at 30 km/h is much smaller in distance than 0.3 seconds at 150 km/h. At 150 km/h, if you both brake at the same moment, you will hit the car in front.",
      "Learn to modulate the brakes. When you are following someone, brake sooner and ease the pedal. If you leave enough space, you can choose how close you get without crashing.",
      "Release the brakes if someone is coming up fast from behind. Do not stare at the mirror. Keep moving and let them go by or around you."
    ]),
    panel('Racing and defending', [
      "Race your opponents. Do not race for the win. During the race think only about who is in front of you and who is behind you. That is how you improve your racecraft and have more fun.",
      "Choose the corners where you will not pass. Do not force a move at a corner you know is risky. Another chance will come.",
      "Practice different lines through the braking zones. It takes less than 10 minutes to drive around the track on the inside line before each race.",
      "When you defend, be predictable and make your intentions clear. The other driver should always know where you are going."
    ]),
    panel('Lapping and being lapped', [
      "If you are the faster car, pass the slower car safely, in the proper zones.",
      "If you are the slower car, do not focus on the faster car passing. Just drive normally and be predictable.",
      "If you are off the racing line, brake earlier so you do not run wide, miss the corner, or ruin someone else\u2019s race."
    ]),
    panel('When things go wrong', [
      "Accidents will happen. It is okay. Breathe. These are high performance cars, and even when everyone does everything right, drivers will touch.",
      "Do not abandon the race. A race needs leaders, a middle of the pack and slower drivers, and it is most exciting with a mix of all of them. Leaving early makes the race worse for everyone.",
      "If something happened that the game missed, see [Penalties](help.html#penalties) for how to [file a protest](protest.html). Breaking these rules can lead to a penalty."
    ])
  ));

  /* ---------------- Points ---------------- */
  add(RR.view('points'), stack(
    panel('Race points', [
      "Only races score. Points go by your finishing place in your own class, using the points table for that class on the [Season tab](leaderboards.html#season).",
      "If a night has more than one race, each race scores on its own.",
      "To score you must finish, or retire having completed at least half the laps of the winner of your class. Fewer laps than that, a no start or a disqualification scores zero."
    ]),
    panel('Bonus points', [
      "Pole position: the fastest qualifying lap in your class. Given once per night.",
      "Fastest lap: the fastest valid race lap among the drivers who score in your class. Given in every race.",
      "Clean race: you finished the race with no incident points from the game. Given in every race.",
      "How many points each bonus is worth is set for each class, and is on the [Season tab](leaderboards.html#season).",
      "A disqualification in a race takes away that race\u2019s bonuses. A disqualification for the whole night also takes away the pole bonus."
    ]),
    panel('Dropped rounds and ties', [
      "Each season drops its worst rounds. A round you missed counts as zero and is dropped first. Bonus points go with the round they were earned in.",
      "Penalty points are taken off your season total. They stay even when the round they came from is dropped. A penalty only takes away points you scored in the round it was given for, so your points for a night, and for the season, never go below zero.",
      "Drivers are ranked inside their own class only. Drivers from different classes are never ranked together.",
      "If two drivers in a class have the same points, the one with more wins is ahead. If that is level, the one with more second places, then more third places, and so on down the finishing order. If they are still level, the one who reached their best result first, in an earlier round, is ahead.",
      "Finishing places count from every race you finished, including races in a dropped round. Every confirmed round counts, for points and for this tie-break, even while its protest window is open."
    ])
  ));

  /* ---------------- Penalties ---------------- */
  add(RR.view('penalties'), stack(
    panel('What stewards look at', [
      "Penalties given in the game are final. Stewards only look at what the game cannot see, such as contact it missed.",
      "Stewards also look at drivers who raced in a different car or class than the one they started the season in. Class changes are not allowed: the results in the other class are erased, and the steward decides whether a DSQ is also given. A driver who wants a different car in the same class has to ask a steward. If the steward allows it, the new car is their car from then on; after a DSQ they keep the old one.",
      "Penalties are points taken off your season total. There are no time penalties."
    ]),
    panel('The penalties', [
      "1 point: a light penalty, or a self report.",
      "3 points: a medium penalty, where the other driver lost some time.",
      "5 points: a severe penalty, where the other driver lost a lot of time.",
      "Disqualification: for the race, or the whole night for a car or class breach. You score no points and no bonus, and the drivers behind move up one place. The steward always writes a comment.",
      "Intentionally wrecking another driver can lead to a disqualification."
    ]),
    panel('Filing a protest', [
      "Open [File a protest](protest.html) and choose the round. If the round is still inside its protest window, the form is on that page. If the season has a race password, you need it from the race reminder in Discord, so only league members can protest.",
      "Choose the race, the driver, the lap and a reason, then describe what happened. If you caused the contact yourself, tick Self report. You can file up to 6 protests for one round.",
      "A protest must be filed within 12 hours of the scheduled start of the round.",
      "The league admin rules on every protest. They can dismiss it or give a penalty. All steward decisions are final.",
      "Protests are private until the stewards rule on them. Only a protest that ends in a penalty is shown, and it names only the driver who got the penalty, the infraction, the steward\u2019s comment and the points. Dismissed protests are never shown, and nobody who filed a protest is ever named.",
      "Filing a false or misleading protest, including one filed in another driver\u2019s name, is against Race Club\u2019s rules and the spirit of fair competition."
    ]),
    panel('Good to know', [
      "A ruling never changes the race result itself. It is added on top.",
      "The league can ban a driver from its servers.",
      "The race stories are written by Gemini, Google’s AI. If you do not want your name in them, email the admin (the link is on the [About page](about.html)). The stories then call you the driver of your car. Your name still shows in the results and standings."
    ])
  ));
})();
