// One-time export of the prototype's levels.js into versioned JSON files (src/levels/data).
// Kept for reference; the JSON files are now the source of truth.
const fs = require('fs'), path = require('path');
const LV = require('../archive/prototype/src/levels.js');
const dir = path.join(__dirname, '..', 'src', 'levels', 'data');
const slug = ['first-roll', 'over-the-wall', 'fire', 'winning-punch', 'pendulum', 'seesaw', 'chain-reaction',
  'tailwind', 'balloon', 'assembly-line', 'cut', 'power', 'windmill', 'gears', 'light-beam'];

// Readable layout: one part per line.
function fmt(o) {
  const lines = Object.entries(o).map(([k, v]) => {
    const val = Array.isArray(v) && v.length && typeof v[0] === 'object'
      ? '[\n' + v.map(x => '    ' + JSON.stringify(x)).join(',\n') + '\n  ]'
      : JSON.stringify(v);
    return '  ' + JSON.stringify(k) + ': ' + val;
  });
  return '{\n' + lines.join(',\n') + '\n}\n';
}

const order = [];
LV.forEach((L, i) => {
  const id = L.sandbox ? 'sandbox' : String(i + 1).padStart(2, '0') + '-' + slug[i];
  const goal = { kinds: L.goal.kinds };
  if (L.goal.ids) goal.ids = L.goal.ids;
  const out = { formatVersion: 1, id, name: L.name, text: L.text, tip: L.tip };
  if (L.sandbox) out.sandbox = true;
  Object.assign(out, { goal, fixed: L.fixed, inv: L.inv, sol: L.sol });
  fs.writeFileSync(path.join(dir, id + '.json'), fmt(out));
  order.push(id);
});
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ formatVersion: 1, order }, null, 2) + '\n');
console.log('exported', order.length, 'levels');
