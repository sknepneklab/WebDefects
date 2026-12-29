// Which positive defect belongs to which negative one? Nobody can say for sure. This is the best guess: all of them are joined in
// pairs so that the sum of all distances is as small as possible.

export const FAR = 3;              // partners that are farther apart than this are drawn in another colour
export const MOST = 250;           // pairs. With more, this would take too long for each frame, and nobody could see it.

/**
 * spots: seven numbers for each defect, as in a frame. size: the length of the periodic box.
 * Returns four numbers for each pair: the place of the positive one, and the shortest way from there to the negative one.
 */
export function partners(spots, size) {
  const plus = [], minus = [], fold = (d) => d - size * Math.round(d / size);
  for (let i = 0; i < spots.length; i += 7) (spots[i + 6] > 0 ? plus : minus).push(i);
  const n = plus.length, out = new Float32Array(4 * n);
  if (n !== minus.length || n > MOST) return new Float32Array(0);
  const cost = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cost[i * n + j] = Math.hypot(fold(spots[minus[j]] - spots[plus[i]]), fold(spots[minus[j] + 1] - spots[plus[i] + 1]));
  match(cost, n).forEach((i, j) => {
    const a = plus[i], b = minus[j];
    out.set([spots[a], spots[a + 1], fold(spots[b] - spots[a]), fold(spots[b + 1] - spots[a + 1])], 4 * i);
  });
  return out;
}

/** The row for each column of a square table, with the smallest sum (the Hungarian method). Most defects sit next to their partner,
    so most rows are done before the long part begins. */
function match(cost, n) {
  const u = new Float64Array(n), v = new Float64Array(n), rowOf = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let j = 1; j < n; j++) if (cost[i * n + j] < cost[i * n + best]) best = j;
    u[i] = cost[i * n + best];
    if (rowOf[best] < 0) { rowOf[best] = i;  done[i] = 1; }
  }
  const far = new Float64Array(n), from = new Int32Array(n), seen = new Uint8Array(n);
  for (let start = 0; start < n; start++) {
    if (done[start]) continue;
    // The shortest way from this row to a free column, through columns that have a row already
    far.fill(Infinity);
    seen.fill(0);
    let i = start, j0 = -1, way = 0;
    for (;;) {
      let next = -1;
      for (let j = 0; j < n; j++) {
        if (seen[j]) continue;
        const d = way + cost[i * n + j] - u[i] - v[j];
        if (d < far[j]) { far[j] = d;  from[j] = j0; }
        if (next < 0 || far[j] < far[next]) next = j;
      }
      way = far[next];
      seen[next] = 1;
      j0 = next;
      if (rowOf[next] < 0) break;
      i = rowOf[next];
    }
    u[start] += way;
    for (let j = 0; j < n; j++) if (seen[j] && j !== j0) { u[rowOf[j]] += way - far[j];  v[j] -= way - far[j]; }
    for (let j = j0; j >= 0;) { const before = from[j];  rowOf[j] = before < 0 ? start : rowOf[before];  j = before; }
  }
  return rowOf;
}
