import { camelotSortValue } from '@djhub/serato';
import { type Track, placeholderTrack } from '../lib/model';
import { pathKey } from '@djhub/serato';
import type { CrateNode } from '../lib/model';
import type { SortColumn } from './store';

export interface Row {
  track: Track;
  /** Position (1…n) dans la caisse ou dans la base. */
  pos: number;
}

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

type Getter = (r: Row) => string | number | null;

const GETTERS: Record<SortColumn, Getter> = {
  pos: (r) => r.pos,
  key: (r) => (r.track.camelot ? camelotSortValue(r.track.camelot) : null),
  bpm: (r) => r.track.bpm,
  title: (r) => r.track.title || null,
  artist: (r) => r.track.artist || null,
  genre: (r) => r.track.genre || null,
  year: (r) => (r.track.year ? Number.parseInt(r.track.year, 10) || null : null),
  album: (r) => r.track.album || null,
  length: (r) => r.track.durationSec,
  plays: (r) => r.track.playCount || null,
  added: (r) => r.track.added,
  color: (r) => r.track.color,
  locked: (r) => (r.track.locked ? 1 : null),
};

export function buildRows(tracks: Track[], byKey: Map<string, Track>, crate: CrateNode | null): Row[] {
  if (!crate) return tracks.map((track, i) => ({ track, pos: i + 1 }));
  return crate.tracks.map((p, i) => ({ track: byKey.get(pathKey(p)) ?? placeholderTrack(p), pos: i + 1 }));
}

export function filterRows(rows: Row[], query: string): Row[] {
  const tokens = query.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return rows;
  return rows.filter((r) => tokens.every((t) => r.track.search.includes(t)));
}

export function sortRows(rows: Row[], column: SortColumn, dir: 1 | -1): Row[] {
  const get = GETTERS[column];
  const decorated = rows.map((r) => ({ r, v: get(r) }));
  decorated.sort((a, b) => {
    if (a.v === null && b.v === null) return a.r.pos - b.r.pos;
    if (a.v === null) return 1;
    if (b.v === null) return -1;
    const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : collator.compare(String(a.v), String(b.v));
    return c !== 0 ? c * dir : a.r.pos - b.r.pos;
  });
  return decorated.map((d) => d.r);
}

export function summarize(rows: Row[]): { count: number; seconds: number; bytes: number } {
  let seconds = 0;
  let bytes = 0;
  for (const r of rows) {
    seconds += r.track.durationSec ?? 0;
    bytes += r.track.sizeBytes ?? 0;
  }
  return { count: rows.length, seconds, bytes };
}
