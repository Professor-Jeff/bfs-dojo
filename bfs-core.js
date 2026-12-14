/* bfs-core.js: the BFS Dojo's logic, shared by the exercise (index.html) and
   (later) a batch grader, so both build the same room, judge the same moves
   and give the same grade. Exposes window.BF.
   Needs dojo-core.js (window.DOJO) loaded first.

   The exercise: a breadth-first search of a room, by hand, done in the
   queue. The room is a square grid with walls; open squares that share a
   side are connected (no diagonals). The student puts the start square in
   the queue. Then, again and again: take the item at the front (in an exam
   the student has to pick it), put each of its neighbours that is not marked yet at the back of
   the queue (it is marked, one step farther from the start), and dequeue the
   explored item. The search is over when the queue is empty.                */
(function (root) {
'use strict';
var D = root.DOJO;
var DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];   // up, right, down, left

/* ================= the room =================
   side: squares per side; cells are numbered row by row, cell = r * side + c.
   wall[cell], start, nb[cell] = open neighbours (up, right, down, left),
   reach[cell] = reachable from start, k = number of reachable squares,
   td[cell] = true distance from the start (-1 if unreachable).              */
function build(side, wall, start) {
  var N = side * side, nb = [], reach = new Array(N).fill(false), td = new Array(N).fill(-1), k = 0;
  for (var v = 0; v < N; v++) {
    var r = Math.floor(v / side), c = v % side, a = [];
    if (!wall[v]) DIRS.forEach(function (d) {
      var rr = r + d[0], cc = c + d[1];
      if (rr >= 0 && rr < side && cc >= 0 && cc < side && !wall[rr * side + cc]) a.push(rr * side + cc);
    });
    nb.push(a);
  }
  var q = [start]; reach[start] = true; td[start] = 0;
  while (q.length) { var u = q.shift(); k++; nb[u].forEach(function (w) { if (!reach[w]) { reach[w] = true; td[w] = td[u] + 1; q.push(w); } }); }
  return { n: side, side: side, N: N, wall: wall, start: start, nb: nb, reach: reach, td: td, k: k,
           open: wall.filter(function (x) { return !x; }).length };
}
/* A seeded room: about a quarter of the squares are walls. Rooms are redrawn
   until the search can reach most of the open floor, has a real choice to
   make (a square with three or more open neighbours) and at least two dead
   ends.                                                                     */
function generate(seedStr, side) {
  var rnd = D.mulberry32(D.hashStr('bfs|' + seedStr + '|' + side)), N = side * side, best = null;
  for (var attempt = 0; attempt < 400; attempt++) {
    var wall = [];
    for (var i = 0; i < N; i++) wall.push(rnd() < 0.26);
    var opens = []; wall.forEach(function (w, i) { if (!w) opens.push(i); });
    if (opens.length < N * 0.6) continue;
    var G = build(side, wall, opens[Math.floor(rnd() * opens.length)]);
    if (!best) best = G;
    if (G.k < Math.max(6, Math.ceil(N * 0.55))) continue;
    var branch = 0, dead = 0;
    for (var v = 0; v < N; v++) if (G.reach[v]) { if (G.nb[v].length >= 3) branch++; if (G.nb[v].length === 1 && v !== G.start) dead++; }
    if (branch < 1 || dead < 2) continue;
    return G;
  }
  return best;
}
/* An instructor-written room: rows joined by dots, o = open floor, x = wall,
   s = the start square.   g=soox.oxoo.ooox.xooo                            */
function parseRoom(g) {
  var rows = String(g).toLowerCase().split('.').filter(Boolean), side = Math.max(2, Math.min(10, rows.length)), wall = [], start = -1;
  for (var r = 0; r < side; r++) for (var c = 0; c < side; c++) {
    var ch = (rows[r] || '').charAt(c) || 'x';
    wall.push(ch !== 'o' && ch !== 's');
    if (ch === 's' && start < 0) start = r * side + c;
  }
  if (start < 0) { start = wall.indexOf(false); if (start < 0) { start = 0; wall[0] = false; } }
  return build(side, wall, start);
}
function rc(G, v) { return { r: Math.floor(v / G.side), c: v % G.side }; }
/* squares are named like a spreadsheet: column letter, row number (B3) */
function name(G, v) { var p = rc(G, v); return String.fromCharCode(65 + p.c) + (p.r + 1); }
function adjacent(G, a, b) { var p = rc(G, a), q = rc(G, b); return Math.abs(p.r - q.r) + Math.abs(p.c - q.c) === 1; }

/* ================= the board, and the moves on it =================
   All the work happens in the queue; the room is only a map. The page
   simulates the search alongside the student; every move is judged on the
   board as it stands, never against an answer key, so any valid
   breadth-first order passes (the neighbours of a square may be enqueued in
   any order).

   State: queue (front at index 0), foc = the queue item being explored (-1
   if none; its neighbours hang below it on the page), mark[], dist[]
   (distance given when marked: the explored item's distance + 1), par[] (the
   square it was marked from), exp[] (dequeued).

   Moves (op letter, payload):
     q v      put square v at the back of the queue and mark it. The first
              move of a search is q <start>; after that v must be a neighbour
              of the item being explored
     x v      explore queue item v: its neighbours are shown hanging below it
     d        dequeue the item being explored
     r        start over
     e        end a self-test (test=1 links); the board does not change
     u        undo the previous move that changed the board
   A refused move is logged with an x in front (xq7, xd) and changes nothing.

   Two modes. STRICT (practice): the front of the queue is always the item
   being explored (no x moves: its neighbours are shown without asking), and
   a step the search would not take is refused with a reason. FREE (exam links, and a self-test until it ends): the page
   says nothing and lets wrong steps happen; replay marks each one:
     order     explored a queue item that was not at the front (and every
               square enqueued from such an item)
     early     dequeued an item that still had an unmarked neighbour
     dup       enqueued a square that was already marked
   Encoded as <seconds since previous>[x]<op><payload>, joined by _:
     3q6_2.4x6_4q1_0.8q7_2d ...   (seconds may carry one decimal)            */
function emptyState(G) {
  return { queue: [], foc: -1, mark: new Array(G.N).fill(false), dist: new Array(G.N).fill(-1), par: new Array(G.N).fill(-1), exp: new Array(G.N).fill(false), done: false };
}
function clone(s) { return { queue: s.queue.slice(), foc: s.foc, mark: s.mark.slice(), dist: s.dist.slice(), par: s.par.slice(), exp: s.exp.slice(), done: s.done }; }
function front(s) { return s.queue.length ? s.queue[0] : -1; }
function freshNb(G, s, v) { return v < 0 ? [] : G.nb[v].filter(function (w) { return !s.mark[w]; }); }

function freeOf(q) { return !!(q.lock || q.per || q.test === '1'); }
/* in free mode: the kinds of mistake an allowed move is (a list), or null */
function mistake(G, s, op) {
  var m = [];
  if (op.op === 'q' && s.mark[G.start]) { if (s.mark[op.v]) m.push('dup'); if (s.foc !== front(s)) m.push('order'); }
  else if (op.op === 'x') { if (op.v !== front(s)) m.push('order'); }
  else if (op.op === 'd') { if (freshNb(G, s, s.foc).length) m.push('early'); }
  return m.length ? m : null;
}
/* Why a move is not allowed: { cat, msg } or null if it is.
   cat: over | wall | far | noroot | nocur | dup | order | early            */
function judge(G, s, op, free) {
  if (op.op === 'r' || op.op === 'e') return null;
  if (s.done) return { cat: 'over', msg: 'The search is over: the queue is empty.' };
  var c = s.foc, v = op.v;
  if (op.op === 'q') {
    if (!(v >= 0 && v < G.N)) return { cat: 'far', msg: 'No such square.' };
    if (G.wall[v]) return { cat: 'wall', msg: name(G, v) + ' is a wall. It is not part of the graph.' };
    if (!s.mark[G.start]) return v === G.start ? null : { cat: 'noroot', msg: 'The search begins by putting the start square ' + name(G, G.start) + ' in the queue.' };
    if (c < 0) return { cat: 'nocur', msg: 'No queue item is being explored. Click the item to explore first.' };
    if (!adjacent(G, c, v)) return { cat: 'far', msg: name(G, v) + ' is not next to ' + name(G, c) + ', the item being explored.' };
    if (s.mark[v] && !free) return { cat: 'dup', msg: name(G, v) + ' is already marked: it is in the queue, or it has been. Only neighbors that are not marked yet go into the queue.' };
    return null;
  }
  if (op.op === 'x') {
    if (s.queue.indexOf(v) < 0) return { cat: 'far', msg: 'That square is not in the queue.' };
    if (v === c) return { cat: 'far', msg: name(G, v) + ' is being explored already.' };
    if (!free && v !== front(s)) return { cat: 'order', msg: name(G, v) + ' is not at the front. A queue is first in, first out: the search explores the item that has waited longest.' };
    return null;
  }
  if (op.op === 'd') {
    if (c < 0) return { cat: 'nocur', msg: 'No queue item is being explored. Click the item to explore first.' };
    if (!free && freshNb(G, s, c).length) return { cat: 'early', msg: name(G, c) + ' still has a neighbor that is not marked. Every one of them goes into the queue before ' + name(G, c) + ' leaves it.' };
    return null;
  }
  return { cat: 'far', msg: 'Unknown move.' };
}
function whyNot(G, s, op, free) { var j = judge(G, s, op, free); return j ? j.msg : null; }
/* The search is over when the start square has been through the queue and
   the queue is empty. No button says so: in strict mode the board stops
   there by itself (done); in free mode the page gives no sign.             */
function atEnd(G, s) { return s.mark[G.start] && !s.queue.length; }
function apply(G, s, op, free) {
  var t = clone(s);
  if (op.op === 'r') t = emptyState(G);
  else if (op.op === 'q') {
    if (!t.mark[op.v]) { t.dist[op.v] = t.foc >= 0 ? t.dist[t.foc] + 1 : 0; t.par[op.v] = t.foc; }
    t.mark[op.v] = true; t.queue.push(op.v);
  } else if (op.op === 'x') t.foc = op.v;
  else if (op.op === 'd') {
    var i = t.queue.indexOf(t.foc);
    if (i >= 0) t.queue.splice(i, 1);
    t.exp[t.foc] = true; t.foc = -1;
    if (!free && !t.queue.length) t.done = true;
  }
  if (!free && !t.done) t.foc = front(t);   // strict: the front is always the item being explored
  return t;
}
/* states[k] = board after the first k moves; why[k-1] = reason move k was
   refused (or null); cat[k-1] its category; mark[k-1] = the mistakes move k
   was (free mode; a list or null); undoable[k] = undo possible              */
function replay(G, ops, free) {
  var states = [emptyState(G)], why = [], cat = [], mark = [], undoable = [false], stack = [];
  free = !!free;
  ops.forEach(function (op) {
    var cur = states[states.length - 1], j = null;
    mark.push(null);
    if (op.op === 'e' && !op.x) { free = false; cur = clone(cur); cur.foc = front(cur); states.push(cur); why.push(null); cat.push(null); undoable.push(stack.length > 0); return; }
    if (op.op === 'u') { if (stack.length) states.push(stack.pop()); else { j = { cat: 'undo', msg: 'Nothing to undo.' }; states.push(cur); } }
    else if (op.x) { j = judge(G, cur, op, free) || { cat: 'other', msg: 'Refused.' }; states.push(cur); }
    else {
      j = judge(G, cur, op, free);
      if (j) { op.forged = true; states.push(cur); }          // only a hand-edited link gets here
      else { if (free) mark[mark.length - 1] = mistake(G, cur, op); stack.push(cur); states.push(apply(G, cur, op, free)); }
    }
    why.push(j ? j.msg : null); cat.push(j ? j.cat : null); undoable.push(stack.length > 0);
  });
  return { states: states, why: why, cat: cat, mark: mark, undoable: undoable, free: free };
}
function encodeOps(ops) {
  return ops.map(function (o) { return o.dt + (o.x ? 'x' : '') + o.op + (o.v != null && o.v >= 0 ? o.v : ''); }).join('_');
}
function decodeOps(str) {
  if (!str) return [];
  return String(str).split('_').map(function (tok) {
    var m = /^(\d+(?:\.\d)?)(x?)([qxdrue])(\d*)$/.exec(tok); if (!m) return null;
    var o = { dt: +m[1], op: m[3] };
    if (m[2] && m[4] === '' && m[3] === 'x') return null;
    if (m[2]) o.x = true;
    if (m[4] !== '') o.v = +m[4];
    return o;
  }).filter(Boolean);
}
function describe(G, o) {
  return o.op === 'q' ? 'Enqueue ' + name(G, o.v)
    : o.op === 'x' ? 'Explore ' + name(G, o.v)
    : o.op === 'd' ? 'Dequeue'
    : o.op === 'r' ? 'Start over' : o.op === 'e' ? 'End test' : 'Undo';
}
/* The moves among the first k that are still in force: not undone, not
   refused, and after the last surviving start-over.                        */
function liveMoves(ops, k) {
  var live = [];
  ops.slice(0, k).forEach(function (o, i) { if (o.op === 'e') return; if (o.op === 'u') live.pop(); else if (!o.x && !o.forged) live.push(i); });
  for (var li = live.length - 1; li >= 0; li--) if (ops[live[li]].op === 'r') { live = live.slice(li + 1); break; }
  return live;
}

/* ================= demo: a correct run =================
   Enqueues the neighbours in the order up, right, down, left.              */
function demoRun(G) {
  var ops = [{ op: 'q', v: G.start, dt: 2 }], mark = new Array(G.N).fill(false), q = [G.start];
  mark[G.start] = true;
  while (q.length) {
    var u = q.shift();
    G.nb[u].forEach(function (w) { if (!mark[w]) { mark[w] = true; q.push(w); ops.push({ op: 'q', v: w, dt: 2 }); } });
    ops.push({ op: 'd', dt: 2 });
  }
  return ops;
}
var DEMO_FIELDS = ['demo', 's', 'n', 'g'];
var DEMO_SEALER = D.makeSealer([90, 71, 66, 81, 95, 68, 77, 73, 84, 70, 89, 65, 72, 79, 94, 67, 80, 74, 88, 69].map(function (c) { return String.fromCharCode(c ^ 0x2b); }).join(''), DEMO_FIELDS);
function demoLink(base, q) {
  var d = { demo: '1', s: q.s, n: q.n, g: q.g };
  var parts = []; DEMO_FIELDS.forEach(function (k) { if (d[k] !== undefined && d[k] !== null && d[k] !== '') parts.push(k + '=' + D.enc(d[k])); });
  return base + '#' + parts.join('&') + '&dz=' + DEMO_SEALER.seal(d);
}
function demoOk(q) {
  if (q.lock || q.per) return false;                           // never an exam room
  if (!q.g && /^[a-z0-9]{6}$/.test(q.s || '')) return true;    // practice seed
  var d = {}; DEMO_FIELDS.forEach(function (k) { d[k] = q[k]; });
  return q.dz === DEMO_SEALER.seal(d);
}

/* ================= links =================
   #s=<seed>&n=<side>[&g=<room>][&lock=1][&per=1][&r=..][&t0=..]
    [&name=..][&p=1][&at=..][&a=<moves>][&z=<seal>]   (as in the other dojos)
   test=1: a self-test (Test me); sealed with a second key.                 */
var SEAL_FIELDS = ['v', 's', 'n', 'g', 'lock', 'per', 'r', 't0', 'name', 'p', 'at', 'a'];
var FIELDS = ['v', 's', 'n', 'g', 'test', 'lock', 'per', 'r', 't0', 'name', 'p', 'at', 'a'];   // order in the link
var SEAL_KEY = [79, 88, 70, 93, 66, 84, 91, 72, 65, 77, 68, 90, 73, 81, 94, 67, 86, 75, 89, 71].map(function (c) { return String.fromCharCode(c ^ 0x2b); }).join('');
var SEALER = D.makeSealer(SEAL_KEY, SEAL_FIELDS), TEST_SEALER = D.makeSealer(SEAL_KEY + '|test', SEAL_FIELDS);
function seal(q) { return (q.test === '1' ? TEST_SEALER : SEALER).seal(q); }
function sealOk(q) { return !q.a && !q.p ? true : q.z === seal(q); }
function clampN(n) { return Math.max(4, Math.min(8, parseInt(n, 10) || 5)); }
function roomOf(q) {
  if (q.g) return parseRoom(q.g);
  return generate(D.graphSeedOf(q), clampN(q.n));
}

/* ================= grading =================
   A correct search puts every reachable square in the queue once and
   dequeues it once: 2k steps for k reachable squares. In free mode the
   student also chooses the item to explore each time, k more steps. Score: the
   steps in force that carry no mistake, as a share of the steps of a correct
   search (or of the steps taken, if more). A student who treats the queue as
   a stack marks every square in the same number of steps but loses every exploration of a
   non-front item and everything enqueued from it.                           */
var CATS = ['early', 'order', 'dup', 'nocur', 'noroot', 'far', 'wall', 'over'];
var MISTAKES = ['order', 'early', 'dup'];
var MISTAKE_TEXT = { order: 'not the front of the queue', early: 'dequeued too soon', dup: 'enqueued a marked square' };
var CAT_TEXT = { early: 'dequeued too soon', order: 'not the front of the queue', dup: 'enqueued a marked square',
  nocur: 'nothing being explored', noroot: 'before the start square', far: 'not possible', wall: 'a wall', over: 'after the search was over' };
function analyze(link) {
  var q = D.readHash(link), G = roomOf(q), ops = decodeOps(q.a), R = replay(G, ops, freeOf(q)), S = R.states, fin = S[S.length - 1];
  var times = [0]; ops.forEach(function (o, i) { times.push(times[i] + o.dt); });
  var refused = {}, nRefused = 0, forged = 0, undos = 0, restarts = 0, waits = { q: [], x: [], d: [] }, testEndAt = null, maxQueue = 0;
  CATS.forEach(function (c) { refused[c] = 0; });
  ops.forEach(function (o, i) {
    if (o.op === 'e' && !o.x && testEndAt === null) testEndAt = times[i + 1];
    if (o.forged) { forged++; return; }
    if (o.x) { nRefused++; var c = R.cat[i]; refused[c] = (refused[c] || 0) + 1; return; }
    if (o.op === 'u') { undos++; return; }
    if (o.op === 'r') { restarts++; return; }
    if (waits[o.op]) waits[o.op].push(o.dt);
    maxQueue = Math.max(maxQueue, S[i + 1].queue.length);
  });
  var live = liveMoves(ops, ops.length).filter(function (i) { return ops[i].op === 'q' || ops[i].op === 'x' || ops[i].op === 'd'; }), steps = live.length;
  var marked = fin.mark.filter(Boolean).length, liveX = live.filter(function (i) { return ops[i].op === 'x'; }).length;
  var free0 = freeOf(q), total = 2 * G.k + (free0 && testEndAt === null ? G.k : liveX), over = fin.done || (free0 && atEnd(G, fin));   // finished: the queue has emptied
  // mistakes the page let happen (free mode): all of them, and those still in force
  var mistakes = {}, liveMistakes = {}, nMistakes = 0, nLiveMistakes = 0, good = 0;
  MISTAKES.forEach(function (c) { mistakes[c] = 0; liveMistakes[c] = 0; });
  R.mark.forEach(function (m) { if (m) m.forEach(function (c) { mistakes[c]++; nMistakes++; }); });
  live.forEach(function (i) { var m = R.mark[i]; if (m) m.forEach(function (c) { liveMistakes[c]++; nLiveMistakes++; }); else good++; });
  var coverage = marked / G.k, score = good / Math.max(steps, total);
  var wrongDist = 0; for (var v = 0; v < G.N; v++) if (fin.mark[v] && fin.dist[v] !== G.td[v]) wrongDist++;
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  var sig = function (list) { return list.filter(function (o) { return o.op !== 'x'; }).map(function (o) { return o.op + (o.op === 'd' ? '' : o.v); }).join(' '); };
  var matchesDemo = over && sig(live.map(function (i) { return ops[i]; })) === sig(demoRun(G));
  var gaps = live.slice(1).map(function (i) { return ops[i].dt; }), gm = mean(gaps), timingCV = null;
  if (gaps.length >= 15) timingCV = gm > 0 ? Math.sqrt(mean(gaps.map(function (d) { return (d - gm) * (d - gm); }))) / gm : 0;
  return {
    q: q, G: G, ops: ops, R: R, final: fin, times: times,
    sealOk: sealOk(q), forged: forged, test: q.test === '1', testEndAt: testEndAt,
    free: free0, done: over, perfect: over && marked === G.k && steps === total && !nLiveMistakes,
    steps: steps, good: good, total: total, marked: marked, k: G.k, missed: G.k - marked,
    coverage: coverage, score: score, wrongDist: wrongDist,
    mistakes: mistakes, nMistakes: nMistakes, liveMistakes: liveMistakes, nLiveMistakes: nLiveMistakes,
    refused: refused, nRefused: nRefused, undos: undos, restarts: restarts, maxQueue: maxQueue,
    meanEnqWait: mean(waits.q), meanExpWait: mean(waits.x), meanDeqWait: mean(waits.d),
    matchesDemo: matchesDemo, timingCV: timingCV, timedMoves: gaps.length,
    seconds: times[times.length - 1],
    submitted: D.toDate(q.at), started: D.toDate(q.t0),
    total_s: q.t0 && q.at ? Math.max(0, Math.round((parseInt(q.at, 36) - parseInt(q.t0, 36)) / 1000)) : null
  };
}

root.BF = { generate: generate, parseRoom: parseRoom, roomOf: roomOf, clampN: clampN, build: build,
  rc: rc, name: name, adjacent: adjacent, front: front, freshNb: freshNb,
  emptyState: emptyState, atEnd: atEnd, freeOf: freeOf, mistake: mistake, MISTAKES: MISTAKES, MISTAKE_TEXT: MISTAKE_TEXT, judge: judge, whyNot: whyNot, apply: apply, replay: replay,
  encodeOps: encodeOps, decodeOps: decodeOps, describe: describe, liveMoves: liveMoves,
  FIELDS: FIELDS, seal: seal, sealOk: sealOk, analyze: analyze, CATS: CATS, CAT_TEXT: CAT_TEXT,
  demoRun: demoRun, demoLink: demoLink, demoOk: demoOk };
})(typeof window !== 'undefined' ? window : global);
