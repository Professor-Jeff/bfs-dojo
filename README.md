# BFS Dojo

An in-browser practice board for COMP 220, a sibling of the Backtrack Dojo. The
student carries out a **breadth-first search** of a walled room by hand, and
does all of it **in the queue**: put the start square in, pick the queue item
to explore, drag each of its unmarked neighbours to the back, dequeue it. The
page simulates the search alongside them, so **any valid breadth-first order is
accepted** (a square's neighbours may be enqueued in any order). **Submit**
produces one link that records the room and every step (including refused
moves) with timing; opening it plays the work back.

Same conventions as the other dojos: state in the URL hash, sealed links,
exam / per-student modes, saved work in Canvas iframes, Test me, demo links,
instructor key (`scc_key` slot). `dojo-core.js` is copied unchanged from the
Backtrack Dojo.

## The board

- The room is a read-only map: unmarked squares, marked squares in the queue
  (yellow), dequeued squares (green), the item being explored (orange border).
  Marked squares show their distance from the start and a line to the square
  they were reached from. Clicking the room does nothing.
- The queue is a horizontal lane under the room: **enqueue on the left (back),
  dequeue on the right (front)**. Every item shows its distance (`d=2`).
- The search starts with an **empty queue**. The student:
  1. drags (or clicks) the start square into the queue: marked, distance 0;
  2. sees all the open neighbours of the **front** item hanging below it,
     each coloured as it is in the room (not marked, in the queue, dequeued),
     in practice and on exam links alike. In practice
     they are always showing; on an exam link or in a self-test nothing opens
     by itself and the student clicks the queue item to **explore**;
  3. drags (or clicks) each unmarked neighbour to the back of the queue: it is
     marked at the explored item's distance + 1;
  4. presses **Dequeue** on the explored item.
- The search is over when the queue is empty. There is no "finish" button.

## Rules (judged on the board as it stands, never against a key)

- **enqueue `v`** (`q`): the start square first; after that `v` must be a
  neighbour of the item being explored, and not marked.
- **explore `v`** (`x`, exam links and self-tests only): `v` is the front of
  the queue. In practice the front is explored automatically and no `x` is
  logged; clicking another item is refused (`order`).
- **dequeue** (`d`): the explored item has no unmarked neighbour left.
- Refused moves are logged by kind: `early`, `order`, `dup`, `nocur`,
  `noroot`, `far`, `wall`, `over`.
- A full run is `2k` steps for `k` reachable squares (every square enqueued
  once and dequeued once), plus `k` explore clicks on an exam link: `3k`.

## Two modes

- **Strict (practice):** the front item's neighbours and its Dequeue button
  are always showing; a wrong step is refused with a reason and a hint.
- **Free (exam links `lock=1` / `per=1`, and a self-test until it ends):** the
  page says nothing: wrong steps are allowed, and nothing says the search is
  over. **The student chooses which queue item to explore** (any item, not
  only the front), because showing the front's neighbours unasked would give
  first-in-first-out away. Test me is where students rehearse this. Replay marks each wrong step: `order` (explored an item that was not
  at the front, and every square enqueued from such an item), `early`
  (dequeued an item that still had an unmarked neighbour), `dup` (enqueued a
  marked square).
- **Score** (`BF.analyze`): the steps in force that carry no mistake, as a
  share of the steps of a correct run (or of the steps taken, if more). A student who treats the
  queue as a stack marks every square and scores about 43% (median over 1,000
  rooms). The analysis also counts marked squares that ended with the wrong
  distance (`wrongDist`).
- Playback of an exam link hides the mistakes and the score without the
  instructor key.

## Links

| Purpose | Link |
| --- | --- |
| Practice | `…/bfs-dojo/` |
| Exam, same room for everyone | `…/#s=F26-BFS-1&n=4&lock=1` |
| Exam, a different room per student | `…/#s=F26-BFS-1&n=4&lock=1&per=1` |
| Instructor-written room | `…/#g=soox.oxoo.ooox.xooo&lock=1&s=F26-BFS-EX` |
| Demo (practice seed) | `…/#demo=1&s=abcdef&n=5` |

Parameters: `v` version (1), `s` seed, `n` squares per side (4–8, default 5;
on an exam link 4 × 4 is 27–42 steps, 5 × 5 is 42–69), `g` explicit room (rows joined by `.`;
`o` floor, `x` wall, `s` start), `lock=1`, `per=1` (random code `r`),
`test=1`, `t0`, `name`, `a` step log, `p=1` playback, `at`, `z`
seal; demo links carry `dz`. Never use a six-character lowercase seed for an
exam.

**Step log** (`a`): `<seconds since previous>[x]<op><cell>` joined by `_`; ops
`q` enqueue, `x` explore, `d` dequeue (no cell), `r` start over, `u` undo,
`e` end self-test; a leading `x` before the op marks a refused move (`xq7`,
`xx5`, `xd`). Cells are numbered row by row (`row * n + column`) and shown as
column letter + row number (B3).

## Not done yet

- No batch grader yet, and not in any Canvas quiz.

Changing `bfs-core.js` or `dojo-core.js` can change how submitted links replay
or seal: keep the rules, encoding and seal stable, or bump `v`.
