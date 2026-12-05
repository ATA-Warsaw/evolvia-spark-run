// Local "Top 5 Best Runs" list. Bookkeeping only: it never changes how the game plays.
// platform.js offers no storage, so the list lives in memory for the current visit only.

export const TOP_N = 5;

// Where a new score would go in the list (0 = top), or -1 if it does not make the list.
// Ties: a new score goes below the older runs with the same score.
export function placeFor(list, score) {
  let i = 0;
  while (i < list.length && list[i] >= score) i++;
  return i < TOP_N ? i : -1;
}

// Returns a new list with the score added, sorted highest first, at most TOP_N long.
// The old list is not changed.
export function addScore(list, score) {
  const i = placeFor(list, score);
  if (i < 0) return list.slice();
  const out = list.slice();
  out.splice(i, 0, score);
  return out.slice(0, TOP_N);
}
