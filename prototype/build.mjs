// Assembles the single-file playable prototype: prototype/index.html
import { readFileSync, writeFileSync } from 'node:fs';
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/<\/script/g, '<\\/script');
let html = readFileSync(new URL('./src/shell.html', import.meta.url), 'utf8');
const parts = { MATTER: './node_modules/matter-js/build/matter.min.js', CORE: './src/core.js', LEVELS: './src/levels.js', UI: './src/ui.js' };
for (const [k, f] of Object.entries(parts)) html = html.replace(`/*${k}*/`, () => read(f));
writeFileSync(new URL('./index.html', import.meta.url), html);
console.log('built index.html', html.length, 'bytes');
