// Proves every page can be finished: a breadth-first search over each level's
// lever, shift and stamp states, moving the blots with the game's own physics.
//   node tools/solve.mjs          all pages
//   node tools/solve.mjs 2-4      just one (prints the route)
import { ALL_LEVELS } from '../src/levels/index.js';
import { parseLevel } from '../src/core/level.js';
import { solveLevel } from '../src/core/solver.js';

const only = process.argv[2];
let bad = 0;
for (const data of ALL_LEVELS) {
  if (only && data.id !== only) continue;
  const t0 = Date.now();
  let r;
  try { r = solveLevel(parseLevel(data)); } catch (e) { r = { solved: false, reason: e.message, marks: [] }; }
  const ms = Date.now() - t0;
  const marks = (r.marks || []).map((m) => (m ? '+' : '-')).join('');
  const ok = r.solved && (r.marks || []).every(Boolean);
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${data.id.padEnd(5)} ${data.title.padEnd(26)} marks ${marks.padEnd(3)} ${String(r.expanded ?? '').padStart(6)} states ${String(ms).padStart(6)}ms${r.solved ? ` ${r.steps.length} moves` : ' ' + r.reason}`);
  if (only && r.solved) r.steps.forEach((s, i) => console.log(`   ${i + 1}. ${s}`));
}
if (bad) { console.log(`\n${bad} page(s) could not be finished or have unreachable marks.`); process.exit(1); }
console.log('\nEvery page can be finished and every registration mark reached.');
