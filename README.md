# BFS Dojo

An in-browser practice board for COMP 220, a sibling of the Backtrack Dojo. The
student carries out a **breadth-first search** of a walled room by hand: take
the next square out of the queue (dequeue) and explore it, which means marking
each unmarked neighbour and putting it in the queue (enqueue). The page
simulates the search alongside them, so **any valid breadth-first order is
accepted** (a square's neighbours may be enqueued in any order). **Submit**
produces one link that records the room and every step (including refused
moves) with timing; opening it plays the work back.

Same conventions as the other dojos: state in the URL hash, sealed links,
exam / per-student modes, saved work in Canvas iframes, Test me, demo links,
instructor key (`scc_key` slot). `dojo-core.js` is copied unchanged from the
Backtrack Dojo.

## The board

- The room: unmarked squares, marked squares waiting in the queue (yellow),
  squares already taken out (green), the square being explored (orange
  border). Marked squares show their distance from the start and a line to the
  square they were marked from.
- The queue is a horizontal lane under the room: **enqueue on the left (back),
  dequeue on the right (front)**.
- Click a marked square (or its chip in the queue, or the Dequeue button) to
  take it out of the queue; click an unmarked neighbour of the explored square
  to enqueue it. Arrow keys work from the explored square.
- The search starts with the start square marked and alone in the queue, and is
  over when the queue is empty and the last square out has no unmarked
  neighbour. There is no "finish" button.

## Rules (judged on the board as it stands, never against a key)

- **enqueue `v`** (`q`): `v` is open, next to the square being explored, and
  not marked.
- **dequeue** (`d`): the explored square has no unmarked neighbour left, and
  the square taken is the front of the queue.
- Refused moves are logged by kind: `early`, `order`, `revisit`, `dup`,
  `nocur`, `far`, `diag`, `wall`, `empty`, `over`.
- A full run is `2k - 1` steps for `k` reachable squares: every square is
  dequeued once and every square but the start is enqueued once.

## Two modes

- **Strict (practice):** a wrong step is refused with a reason and a hint.
- **Free (exam links `lock=1` / `per=1`, and a self-test until it ends):** the
  page says nothing and lets wrong steps happen (walls and squares that are not
  neighbours are still refused). The **queue is hidden**, waiting and finished
  squares share one colour, distances are hidden, and nothing says the search
  is over. Replay marks each wrong step: `order` (took a square that was not at
  the front), `early` (dequeued while the explored square still had an unmarked
  neighbour), `dup` (enqueued a marked square), `revisit` (explored a square
  that had already left the queue).
- `showq=1` on an exam link keeps the queue (and the waiting / finished
  colours) on screen; the page still does not say when a step is wrong.
- **Score** (`BF.analyze`): the steps in force that carry no mistake, as a
  share of `2k - 1` (or of the steps taken, if more). A student who treats the
  queue as a stack marks every square and scores about 60%. The analysis also
  counts marked squares that ended with the wrong distance (`wrongDist`).
- Playback of an exam link hides the queue, mistakes and score without the
  instructor key.

## Links

| Purpose | Link |
| --- | --- |
| Practice | `…/bfs-dojo/` |
| Exam, same room for everyone | `…/#s=F26-BFS-1&n=4&lock=1` |
| Exam, a different room per student | `…/#s=F26-BFS-1&n=4&lock=1&per=1` |
| Exam with the queue on screen | add `&showq=1` |
| Instructor-written room | `…/#g=soox.oxoo.ooox.xooo&lock=1&s=F26-BFS-EX` |
| Demo (practice seed) | `…/#demo=1&s=abcdef&n=5` |

Parameters: `v` version (1), `s` seed, `n` squares per side (4–8, default 5;
4 × 4 is 17–27 steps, 5 × 5 is 27–45), `g` explicit room (rows joined by `.`;
`o` floor, `x` wall, `s` start), `lock=1`, `per=1` (random code `r`),
`showq=1`, `test=1`, `t0`, `name`, `a` step log, `p=1` playback, `at`, `z`
seal; demo links carry `dz`. Never use a six-character lowercase seed for an
exam.

**Step log** (`a`): `<seconds since previous>[x]<op><cell>` joined by `_`; ops
`q` enqueue, `d` dequeue (cell optional: none means the front), `r` start
over, `u` undo, `e` end self-test; cells are numbered row by row
(`row * n + column`) and shown as column letter + row number (B3).

## Not done yet

- No batch grader yet, and not in any Canvas quiz.

Changing `bfs-core.js` or `dojo-core.js` can change how submitted links replay
or seal: keep the rules, encoding and seal stable, or bump `v`.
