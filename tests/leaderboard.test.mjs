// Tests for the local Top 5 leaderboard. Plain node script: prints PASS/FAIL per check, exits 1 on any failure.
import { addScore, placeFor, TOP_N } from "../game/leaderboard.js";

let ok = true;
const check = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); ok &&= !!cond; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("an empty list gets the score", same(addScore([], 7), [7]));
check("the first score is placed at the top", placeFor([], 7) === 0);

{
  let list = [];
  for (const s of [3, 9, 1, 12, 5, 8, 2, 10]) list = addScore(list, s);
  check("the list keeps at most 5 entries", list.length === TOP_N);
  check("the list stays sorted highest first", same(list, [12, 10, 9, 8, 5]));
}
{
  const full = [50, 40, 30, 20, 10];
  check("a score lower than all 5 is not added", same(addScore(full, 5), full));
  check("a score lower than all 5 has no place", placeFor(full, 5) === -1);
  check("a high score pushes the lowest out", same(addScore(full, 35), [50, 40, 35, 30, 20]));
  check("the new row's place is reported", placeFor(full, 35) === 2);
  check("the old list is not changed", same(full, [50, 40, 30, 20, 10]));
}
{
  check("a tie goes below the older equal score", placeFor([30, 20], 20) === 2);
  check("a tie is added next to the equal score", same(addScore([30, 20], 20), [30, 20, 20]));
  const full = [50, 40, 30, 20, 10];
  check("a tie with the lowest of a full list is not added", same(addScore(full, 10), full) && placeFor(full, 10) === -1);
  check("a score of zero still counts on an empty list", same(addScore([], 0), [0]));
}
process.exit(ok ? 0 : 1);
