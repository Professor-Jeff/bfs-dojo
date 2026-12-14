/* bfs-core.js: the BFS Dojo's logic, shared by the exercise (index.html) and
   (later) a batch grader, so both build the same room, judge the same moves
   and give the same grade. Exposes window.BF.
   Needs dojo-core.js (window.DOJO) loaded first.

   The exercise: a breadth-first search of a room, by hand. The room is a
   square grid with walls; open squares that share a side are connected (no
   diagonals). The search keeps a queue. It starts with the start square
   marked and in the queue. Then, again and again: take the square at the
   front of the queue (dequeue) and explore it, which means marking every
   neighbour that is not marked yet and putting it at the back of the queue
   (enqueue). The search is over when the queue is empty and the last square
   taken out has no unmarked neighbour.                                      */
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
   The page simulates the search alongside the student; every move is judged
   on the board as it stands, never against an answer key, so any valid
   breadth-first order passes (the neighbours of a square may be enqueued in
   any order).

   State: queue (front at index 0), cur = the square being explored (-1
   before the first dequeue), mark[], dist[] (distance given when marked),
   par[] (the square it was marked from), exp[] (explored and left behind).

   Moves (op letter, payload):
     q v      mark square v and put it at the back of the queue; v must be a
              neighbour of the square being explored
     d [v]    take a square out of the queue and explore it. Without v: the
              front. With v (a click on a square): strict mode insists that v
              is the front; free mode takes v from wherever it is
     r        start over
     e        end a self-test (test=1 links); the board does not change
     u        undo the previous move that changed the board
   A refused move is logged with an x in front (xq7, xd) and changes nothing.

   Two modes. STRICT (practice): a step the search would not take is refused
   with a reason. FREE (exam links, and a self-test until it ends): the page
   says nothing and lets wrong steps happen; replay marks each one:
     order     took a square out of the queue that was not at the front
     early     took the next square out while the one being explored still
               had an unmarked neighbour
     dup       enqueued a square that was already marked (it is in the queue
               twice, or again)
     revisit   explored a square that had already left the queue
   Walls, squares that are not neighbours and diagonals are refused in both
   modes. Encoded as <seconds since previous>[x]<op><payload>, joined by _:
     3d6_2.4q1_4xd_0.8q7_2d1 ...   (seconds may carry one decimal)           */
function emptyState(G) {
  var mark = new Array(G.N).fill(false), dist = new Array(G.N).fill(-1), par = new Array(G.N).fill(-1);
  mark[G.start] = true; dist[G.start] = 0;
  return { queue: [G.start], cur: -1, mark: mark, dist: dist, par: par, exp: new Array(G.N).fill(false), done: false };
}
function clone(s) { return { queue: s.queue.slice(), cur: s.cur, mark: s.mark.slice(), dist: s.dist.slice(), par: s.par.slice(), exp: s.exp.slice(), done: s.done }; }
function front(s) { return s.queue.length ? s.queue[0] : -1; }
function freshNb(G, s, v) { return v < 0 ? [] : G.nb[v].filter(function (w) { return !s.mark[w]; }); }

function freeOf(q) { return !!(q.lock || q.per || q.test === '1'); }
/* in free mode: the kinds of mistake an allowed move is (a list), or null */
function mistake(G, s, op) {
  var m = [];
  if (op.op === 'q') { if (s.mark[op.v]) m.push('dup'); }
  else if (op.op === 'd') {
    var v = op.v != null ? op.v : front(s), i = s.queue.indexOf(v);
    if (i < 0) m.push('revisit'); else if (i > 0) m.push('order');
    if (freshNb(G, s, s.cur).length) m.push('early');
  }
  return m.length ? m : null;
}
/* Why a move is not allowed: { cat, msg } or null if it is.
   cat: over | wall | far | diag | nocur | dup | early | order | revisit | empty */
function judge(G, s, op, free) {
  if (op.op === 'r' || op.op === 'e') return null;
  if (s.done) return { cat: 'over', msg: 'The search is over: the queue is empty.' };
  var c = s.cur, v = op.v;
  if (op.op === 'q') {
    if (!(v >= 0 && v < G.N)) return { cat: 'far', msg: 'No such square.' };
    if (G.wall[v]) return { cat: 'wall', msg: name(G, v) + ' is a wall. It is not part of the graph.' };
    if (c < 0) return { cat: 'nocur', msg: 'No square is being explored yet. Take a square out of the queue first.' };
    if (!adjacent(G, c, v)) {
      var p = rc(G, c), q = rc(G, v);
      if (Math.abs(p.r - q.r) === 1 && Math.abs(p.c - q.c) === 1) return { cat: 'diag', msg: 'Diagonal squares are not connected: neighbors are up, down, left and right.' };
      return { cat: 'far', msg: name(G, v) + ' is not next to ' + name(G, c) + ', the square being explored. Only its neighbors can be enqueued now.' };
    }
    if (s.mark[v] && !free) return { cat: 'dup', msg: name(G, v) + ' is already marked: it has been put in the queue once. A square is enqueued only one time.' };
    return null;
  }
  if (op.op === 'd') {
    if (v != null) {
      if (!(v >= 0 && v < G.N)) return { cat: 'far', msg: 'No such square.' };
      if (G.wall[v]) return { cat: 'wall', msg: name(G, v) + ' is a wall. It is not part of the graph.' };
      if (!s.mark[v]) return { cat: 'far', msg: name(G, v) + ' has not been marked, so it is not in the queue.' };
      if (v === c) return { cat: 'far', msg: name(G, v) + ' is the square being explored already.' };
    }
    if (free) return v == null && !s.queue.length ? { cat: 'empty', msg: 'The queue is empty.' } : null;
    var fresh = freshNb(G, s, c);
    if (fresh.length) return { cat: 'early', msg: name(G, c) + ' still has a neighbor that has not been marked. Enqueue every one of them before the next square comes out of the queue.' };
    if (!s.queue.length) return { cat: 'empty', msg: 'The queue is empty.' };
    if (v != null && v !== front(s)) {
      if (s.queue.indexOf(v) < 0) return { cat: 'revisit', msg: name(G, v) + ' has already been explored: it left the queue earlier.' };
      return { cat: 'order', msg: name(G, v) + ' is not at the front. A queue is first in, first out: the next square out is the one that has waited longest.' };
    }
    return null;
  }
  return { cat: 'far', msg: 'Unknown move.' };
}
function whyNot(G, s, op, free) { var j = judge(G, s, op, free); return j ? j.msg : null; }
/* The search is over when the queue is empty and the square taken out last
   has no unmarked neighbour. No button says so: in strict mode the board
   stops there by itself (done); in free mode the page gives no sign, and a
   run counts as finished only if it ends in this state.                    */
function atEnd(G, s) { return s.cur >= 0 && !s.queue.length && !freshNb(G, s, s.cur).length; }
function apply(G, s, op, free) {
  var t = clone(s);
  if (op.op === 'r') t = emptyState(G);
  else if (op.op === 'q') {
    t.mark[op.v] = true;
    if (t.dist[op.v] < 0) { t.dist[op.v] = t.dist[t.cur] + 1; t.par[op.v] = t.cur; }
    t.queue.push(op.v);
  } else if (op.op === 'd') {
    var v = op.v != null ? op.v : t.queue[0], i = t.queue.indexOf(v);
    if (i >= 0) t.queue.splice(i, 1);
    if (t.cur >= 0) t.exp[t.cur] = true;
    t.cur = v;
    if (!free && atEnd(G, t)) { t.done = true; t.exp[v] = true; }
  }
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
    if (op.op === 'e' && !op.x) { free = false; states.push(cur); why.push(null); cat.push(null); undoable.push(stack.length > 0); return; }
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
    var m = /^(\d+(?:\.\d)?)(x?)([qdrue])(\d*)$/.exec(tok); if (!m) return null;
    var o = { dt: +m[1], op: m[3] };
    if (m[2]) o.x = true;
    if (m[4] !== '') o.v = +m[4];
    return o;
  }).filter(Boolean);
}
function describe(G, o) {
  return o.op === 'q' ? 'Enqueue ' + name(G, o.v)
    : o.op === 'd' ? 'Dequeue' + (o.v != null ? ' ' + name(G, o.v) : '')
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
  var ops = [], mark = new Array(G.N).fill(false), q = [G.start];
  mark[G.start] = true;
  while (q.length) {
    var u = q.shift(); ops.push({ op: 'd', v: u, dt: 2 });
    G.nb[u].forEach(function (w) { if (!mark[w]) { mark[w] = true; q.push(w); ops.push({ op: 'q', v: w, dt: 2 }); } });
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
   #s=<seed>&n=<side>[&g=<room>][&lock=1][&per=1][&showq=1][&r=..][&t0=..]
    [&name=..][&p=1][&at=..][&a=<moves>][&z=<seal>]   (as in the other dojos)
   showq=1: an exam link that keeps the queue on screen (still free mode).
   test=1: a self-test (Test me); sealed with a second key.                 */
var SEAL_FIELDS = ['v', 's', 'n', 'g', 'lock', 'per', 'showq', 'r', 't0', 'name', 'p', 'at', 'a'];
var FIELDS = ['v', 's', 'n', 'g', 'test', 'lock', 'per', 'showq', 'r', 't0', 'name', 'p', 'at', 'a'];   // order in the link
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
   A correct search enqueues every reachable square but the start once
   (k - 1 moves) and dequeues every reachable square once (k moves): 2k - 1
   steps. Score: the steps in force that carry no mistake, as a share of the
   steps of a correct search (or of the steps taken, if more). Taking squares
   out of the queue in the wrong order is the mistake that matters most: a
   student who treats the queue as a stack marks every square in 2k - 1 steps
   and still loses most of the dequeues.                                     */
var CATS = ['early', 'order', 'revisit', 'dup', 'nocur', 'far', 'diag', 'wall', 'empty', 'over'];
var MISTAKES = ['order', 'early', 'dup', 'revisit'];
var MISTAKE_TEXT = { order: 'not the front of the queue', early: 'dequeued too soon', dup: 'enqueued a marked square', revisit: 'explored a square twice' };
var CAT_TEXT = { early: 'dequeued too soon', order: 'not the front of the queue', revisit: 'explored a square twice', dup: 'enqueued a marked square',
  nocur: 'enqueued before any dequeue', far: 'not a neighbor', diag: 'diagonal', wall: 'a wall', empty: 'dequeued from an empty queue', over: 'after the search was over' };
function analyze(link) {
  var q = D.readHash(link), G = roomOf(q), ops = decodeOps(q.a), R = replay(G, ops, freeOf(q)), S = R.states, fin = S[S.length - 1];
  var times = [0]; ops.forEach(function (o, i) { times.push(times[i] + o.dt); });
  var refused = {}, nRefused = 0, forged = 0, undos = 0, restarts = 0, enqWaits = [], deqWaits = [], testEndAt = null, maxQueue = 1;
  CATS.forEach(function (c) { refused[c] = 0; });
  ops.forEach(function (o, i) {
    if (o.op === 'e' && !o.x && testEndAt === null) testEndAt = times[i + 1];
    if (o.forged) { forged++; return; }
    if (o.x) { nRefused++; var c = R.cat[i]; refused[c] = (refused[c] || 0) + 1; return; }
    if (o.op === 'u') { undos++; return; }
    if (o.op === 'r') { restarts++; return; }
    if (o.op === 'q') enqWaits.push(o.dt);
    if (o.op === 'd') deqWaits.push(o.dt);
    maxQueue = Math.max(maxQueue, S[i + 1].queue.length);
  });
  var live = liveMoves(ops, ops.length).filter(function (i) { return ops[i].op === 'q' || ops[i].op === 'd'; }), steps = live.length;
  var total = 2 * G.k - 1, marked = fin.mark.filter(Boolean).length;
  var free0 = freeOf(q), over = fin.done || (free0 && atEnd(G, fin));   // finished: queue empty, nothing left around the last square
  // mistakes the page let happen (free mode): all of them, and those still in force
  var mistakes = {}, liveMistakes = {}, nMistakes = 0, nLiveMistakes = 0, good = 0;
  MISTAKES.forEach(function (c) { mistakes[c] = 0; liveMistakes[c] = 0; });
  R.mark.forEach(function (m) { if (m) m.forEach(function (c) { mistakes[c]++; nMistakes++; }); });
  live.forEach(function (i) { var m = R.mark[i]; if (m) m.forEach(function (c) { liveMistakes[c]++; nLiveMistakes++; }); else good++; });
  var coverage = marked / G.k, score = good / Math.max(steps, total);
  var wrongDist = 0; for (var v = 0; v < G.N; v++) if (fin.mark[v] && fin.dist[v] !== G.td[v]) wrongDist++;
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  var sig = function (SS, idx, list) { return idx.map(function (i) { return list[i].op + (list[i].op === 'q' ? list[i].v : SS[i + 1].cur); }).join(' '); };
  var demo = demoRun(G), DR = replay(G, demo, false), all = demo.map(function (o, i) { return i; });
  var matchesDemo = over && sig(S, live, ops) === sig(DR.states, all, demo);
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
    meanEnqWait: mean(enqWaits), meanDeqWait: mean(deqWaits),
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
