// Small helpers for building test pages.
export function blankMap() {
  const rows = [];
  for (let y = 0; y < 18; y++) {
    let r = '';
    for (let x = 0; x < 32; x++) r += (x === 0 || x === 31 || y === 0 || y >= 16) ? '#' : '.';
    rows.push(r);
  }
  // defaults: starts, spine and three marks so the page is valid
  put(rows, 1, 15, '1'); put(rows, 2, 15, '2');
  put(rows, 29, 15, '|'); put(rows, 30, 15, '|');
  put(rows, 20, 3, '+'); put(rows, 21, 3, '+'); put(rows, 22, 3, '+');
  return rows;
}

export function put(rows, x, y, ch) {
  // moving a start: clear the old one first
  if (ch === '1' || ch === '2') rows.forEach((r, yy) => { const i = r.indexOf(ch); if (i >= 0) rows[yy] = r.slice(0, i) + '.' + r.slice(i + 1); });
  rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1);
  return rows;
}
