// All built-in levels, in play order, validated at load.
import type { Level } from '../sim/types';
import { parseLevel } from './schema';
import index from './data/index.json';

const files = import.meta.glob<{ default: unknown }>('./data/*.json', { eager: true });

export const LEVELS: Level[] = index.order.map(id => {
  const f = files[`./data/${id}.json`];
  if (!f) throw new Error(`level file missing: ${id}.json`);
  return parseLevel(f.default);
});
