// Combines reports/findability/*.json into one Markdown table (also posted to the
// GitHub Actions run summary when GITHUB_STEP_SUMMARY is set).
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = 'reports/findability';
const rows = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
  .map(f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const pct = x => (x == null ? '-' : (x * 100).toFixed(1) + '%');
const md = [
  '## Findability', '',
  `Grid: every ${rows[0]?.grid.step ?? '?'} px, rotations -45° to 45° in 15° steps, both flips. The first placed part of each solution is moved; the rest stays.`, '',
  '| Level | Moved part | Wins / legal | Share | Floor |', '|---|---|---|---|---|',
  ...rows.map(r => `| ${r.id} | ${r.part} | ${r.wins} / ${r.valid} | ${pct(r.share)} | ${pct(r.floor)} |`), '',
].join('\n');
writeFileSync('reports/findability.md', md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
console.log(md);
