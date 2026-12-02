import {
  type CamelotKey,
  type Chunk,
  type SeratoTrack,
  type SmartCrateInfo,
  displayTrackColor,
  fileName,
  pathKey,
  toCamelot,
} from '@djhub/serato';

export interface Track {
  /** Clé de comparaison (chemin normalisé). */
  key: string;
  /** Chemin tel que stocké par Serato. */
  path: string;
  index: number;
  title: string;
  artist: string;
  album: string;
  genre: string;
  year: string;
  keyRaw: string;
  camelot: CamelotKey | null;
  bpm: number | null;
  length: string;
  durationSec: number | null;
  sizeBytes: number | null;
  playCount: number;
  color: string | null;
  added: number | null;
  locked: boolean;
  missing: boolean;
  corrupt: boolean;
  comment: string;
  label: string;
  grouping: string;
  fileType: string;
  /** Texte en minuscules pour la recherche. */
  search: string;
  /** Présent dans une caisse mais absent de « database V2 ». */
  unknown?: boolean;
}

export type CrateKind = 'crate' | 'smart';

export interface CrateNode {
  uid: string;
  kind: CrateKind;
  /** Nom complet : ["00__MIKKO 2025", "### CLUB"]. */
  segments: string[];
  version: string;
  header: Chunk[];
  /** Chemins (forme d'origine) dans l'ordre de la caisse. */
  tracks: string[];
  smart: SmartCrateInfo | null;
  /** Fichier d'origine (« Subcrates/x.crate »), null si créée dans DJHUB. */
  originFile: string | null;
  dirty: boolean;
}

export type Crates = Record<string, CrateNode>;

function searchText(parts: string[]): string {
  return parts.join(' \u0001 ').normalize('NFC').toLowerCase();
}

export function toTrack(t: SeratoTrack, index: number): Track {
  const camelot = toCamelot(t.key);
  const title = t.title || fileName(t.path).replace(/\.[^.]+$/, '');
  return {
    key: pathKey(t.path),
    path: t.path,
    index,
    title,
    artist: t.artist,
    album: t.album,
    genre: t.genre,
    year: t.year,
    keyRaw: t.key,
    camelot,
    bpm: t.bpm,
    length: t.length,
    durationSec: t.durationSec,
    sizeBytes: t.sizeBytes,
    playCount: t.playCount,
    color: displayTrackColor(t.color),
    added: t.dateAdded,
    locked: t.beatgridLocked,
    missing: t.missing,
    corrupt: Boolean(t.corrupt),
    comment: t.comment,
    label: t.label,
    grouping: t.grouping,
    fileType: t.fileType,
    search: searchText([title, t.artist, t.album, t.genre, t.year, t.comment, t.label, t.grouping, t.remixer, camelot?.code ?? '', t.key, fileName(t.path)]),
  };
}

const placeholders = new Map<string, Track>();

/** Morceau référencé par une caisse mais inconnu de la base. */
export function placeholderTrack(path: string): Track {
  const key = pathKey(path);
  let t = placeholders.get(key);
  if (!t) {
    const title = fileName(path).replace(/\.[^.]+$/, '');
    t = {
      key, path, index: -1, title, artist: '', album: '', genre: '', year: '', keyRaw: '', camelot: null, bpm: null,
      length: '', durationSec: null, sizeBytes: null, playCount: 0, color: null, added: null, locked: false,
      missing: true, corrupt: false, comment: '', label: '', grouping: '', fileType: '', unknown: true,
      search: searchText([title]),
    };
    placeholders.set(key, t);
  }
  return t;
}

export function newUid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const sameSegments = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((s, i) => s === b[i]);

/** b est-il strictement sous a ? */
export const isUnder = (child: readonly string[], parent: readonly string[]) =>
  child.length > parent.length && parent.every((s, i) => s === child[i]);

/** Tri façon Serato : ordre des codes caractères, insensible à la casse. */
export function compareNames(a: string, b: string): number {
  const x = a.toUpperCase();
  const y = b.toUpperCase();
  return x < y ? -1 : x > y ? 1 : 0;
}
