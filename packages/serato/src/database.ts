/**
 * Fichier « _Serato_/database V2 » : la liste de tous les morceaux connus de
 * Serato avec leurs métadonnées.
 *
 *   vrsn  « 2.0/Serato Scratch LIVE Database »
 *   otrk  (un bloc par morceau, contenant pfil, tsng, tart, tbpm, tkey…)
 */

import {
  type Chunk,
  SeratoFormatError,
  decodeUtf16BE,
  readBool,
  readChunks,
  readU32,
  textChunk,
  writeChunks,
} from './chunks.js';

/** Nom lisible des champs connus d'un bloc « otrk ». */
export const TRACK_FIELDS = {
  pfil: 'chemin',
  tsng: 'titre',
  tart: 'artiste',
  talb: 'album',
  tgen: 'genre',
  tbpm: 'bpm',
  tkey: 'tonalité',
  ttyr: 'année',
  tlen: 'durée',
  tcom: 'commentaire',
  tgrp: 'regroupement',
  tlbl: 'label',
  trmx: 'remixeur',
  tcmp: 'compositeur',
  tbit: 'débit',
  tsmp: 'échantillonnage',
  tsiz: 'taille',
  ttyp: 'type',
  tadd: 'ajouté (texte)',
  tcor: 'erreur de fichier',
  uadd: 'ajouté',
  utme: 'modifié',
  utpc: 'lectures',
  ulbl: 'couleur',
  bmis: 'manquant',
  bply: 'joué',
  bbgl: 'grille verrouillée',
  bcrt: 'corrompu',
} as const;

export interface SeratoTrack {
  /** Chemin tel que stocké par Serato (relatif à la racine du volume). */
  path: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  key: string;
  bpm: number | null;
  year: string;
  /** Durée telle qu'affichée (« 03:51.81 »). */
  length: string;
  durationSec: number | null;
  comment: string;
  grouping: string;
  label: string;
  remixer: string;
  composer: string;
  bitrate: string;
  sampleRate: string;
  /** Taille telle qu'affichée (« 8.9MB »). */
  size: string;
  sizeBytes: number | null;
  fileType: string;
  /** Date d'ajout (secondes Unix). */
  dateAdded: number | null;
  playCount: number;
  /** Couleur stockée (RGB 0xRRGGBB) ; 0xFFFFFF = pas de couleur. */
  color: number | null;
  missing: boolean;
  corrupt: string;
  beatgridLocked: boolean;
  played: boolean;
  /** Blocs d'origine, pour une réécriture sans perte. */
  raw: Chunk[];
}

export interface SeratoDatabase {
  version: string;
  tracks: SeratoTrack[];
  /** Blocs de premier niveau autres que vrsn/otrk (conservés tels quels). */
  extra: Chunk[];
}

export const DATABASE_VERSION = '2.0/Serato Scratch LIVE Database';

export function parseLength(s: string): number | null {
  const m = /^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(s.trim());
  if (!m) return null;
  return (m[1] ? Number(m[1]) * 3600 : 0) + Number(m[2]) * 60 + Number(m[3]);
}

export function parseSize(s: string): number | null {
  const m = /^([\d.]+)\s*(B|KB|MB|GB|TB)$/i.exec(s.trim());
  if (!m) return null;
  // Serato compte en base 1024 (« 8.9MB » = 8,9 × 1 048 576 octets).
  const mult: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };
  return Math.round(Number(m[1]) * mult[m[2].toUpperCase()]);
}

export function decodeTrack(raw: Chunk[]): SeratoTrack {
  const text: Record<string, string> = {};
  const num: Record<string, number> = {};
  const bool: Record<string, boolean> = {};
  for (const c of raw) {
    const t = c.tag[0];
    if (t === 't' || t === 'p') text[c.tag] = decodeUtf16BE(c.data);
    else if (t === 'u') num[c.tag] = readU32(c.data);
    else if (t === 'b') bool[c.tag] = readBool(c.data);
  }
  const bpm = text.tbpm ? Number.parseFloat(text.tbpm) : Number.NaN;
  const length = text.tlen ?? '';
  const size = text.tsiz ?? '';
  return {
    path: text.pfil ?? '',
    title: text.tsng ?? '',
    artist: text.tart ?? '',
    album: text.talb ?? '',
    genre: text.tgen ?? '',
    key: text.tkey ?? '',
    bpm: Number.isFinite(bpm) && bpm > 0 ? bpm : null,
    year: text.ttyr ?? '',
    length,
    durationSec: parseLength(length),
    comment: text.tcom ?? '',
    grouping: text.tgrp ?? '',
    label: text.tlbl ?? '',
    remixer: text.trmx ?? '',
    composer: text.tcmp ?? '',
    bitrate: text.tbit ?? '',
    sampleRate: text.tsmp ?? '',
    size,
    sizeBytes: parseSize(size),
    fileType: text.ttyp ?? '',
    dateAdded: num.uadd ?? (text.tadd ? Number(text.tadd) || null : null),
    playCount: num.utpc ?? 0,
    color: 'ulbl' in num ? num.ulbl & 0xffffff : null,
    missing: bool.bmis ?? false,
    corrupt: text.tcor ?? '',
    beatgridLocked: bool.bbgl ?? false,
    played: bool.bply ?? false,
    raw,
  };
}

export function parseDatabase(buf: Uint8Array): SeratoDatabase {
  const top = readChunks(buf);
  const vrsn = top.find((c) => c.tag === 'vrsn');
  if (!vrsn) throw new SeratoFormatError('Fichier « database V2 » invalide : bloc vrsn absent');
  const version = decodeUtf16BE(vrsn.data);
  if (!version.includes('Database')) {
    throw new SeratoFormatError(`Ce fichier n'est pas une base Serato (version « ${version} »)`);
  }
  const tracks: SeratoTrack[] = [];
  const extra: Chunk[] = [];
  for (const c of top) {
    if (c.tag === 'otrk') tracks.push(decodeTrack(readChunks(c.data)));
    else if (c.tag !== 'vrsn') extra.push(c);
  }
  return { version, tracks, extra };
}

export function serializeDatabase(db: SeratoDatabase): Uint8Array {
  const chunks: Chunk[] = [textChunk('vrsn', db.version || DATABASE_VERSION), ...db.extra];
  for (const t of db.tracks) chunks.push({ tag: 'otrk', data: writeChunks(t.raw) });
  return writeChunks(chunks);
}

/** Modifie (ou ajoute) un champ texte d'un morceau, en conservant l'ordre des blocs. */
export function setTrackText(track: SeratoTrack, tag: string, value: string): SeratoTrack {
  const raw = track.raw.slice();
  const i = raw.findIndex((c) => c.tag === tag);
  const chunk = textChunk(tag, value);
  if (i >= 0) raw[i] = chunk;
  else raw.push(chunk);
  return decodeTrack(raw);
}
