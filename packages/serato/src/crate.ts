/**
 * Caisses Serato :
 *   _Serato_/Subcrates/<nom>.crate     caisse classique
 *   _Serato_/SmartCrates/<nom>.scrate  caisse intelligente (règles)
 *
 * Structure d'une caisse :
 *   vrsn  « 1.0/Serato ScratchLive Crate » (ou « … Smart Crate »)
 *   rart / rlut / rurt…                 (règles — caisses intelligentes)
 *   osrt  { tvcn: colonne de tri, brev: tri inversé }
 *   ovct  { tvcn: nom de colonne, tvcw: largeur }   × n
 *   otrk  { ptrk: chemin du morceau }                × n (dans l'ordre)
 */

import {
  type Chunk,
  SeratoFormatError,
  boolChunk,
  decodeUtf16BE,
  nestedChunk,
  readBool,
  readChunks,
  readU32,
  textChunk,
  writeChunks,
} from './chunks.js';

export const CRATE_VERSION = '1.0/Serato ScratchLive Crate';
export const SMART_CRATE_VERSION = '1.0/Serato ScratchLive Smart Crate';

export interface SmartRule {
  /** Condition brute (« cond_is_str », « cond_con_str »…). */
  condition: string;
  /** Identifiant numérique du champ testé. */
  field: number;
  /** Valeur comparée (texte), si présente. */
  value: string | null;
  /** Valeur numérique (dates, nombres), si présente. */
  numberValue: number | null;
  raw: Chunk[];
}

export interface SmartCrateInfo {
  /** true : toutes les règles doivent correspondre ; false : au moins une. */
  matchAll: boolean;
  /** Mise à jour automatique (« live update »). */
  liveUpdate: boolean;
  rules: SmartRule[];
}

export interface SeratoCrate {
  version: string;
  /** Tous les blocs hors vrsn/otrk, dans leur ordre d'origine. */
  header: Chunk[];
  /** Chemins des morceaux, dans l'ordre de la caisse. */
  tracks: string[];
  smart: SmartCrateInfo | null;
}

/** Identifiants de champs des règles (rétro-ingénierie ; 9 = genre vérifié). */
export const SMART_FIELDS: Record<number, string> = {
  4: 'nom de fichier',
  6: 'titre',
  7: 'artiste',
  8: 'album',
  9: 'genre',
  15: 'bpm',
  17: 'commentaire',
  19: 'regroupement',
  20: 'remixeur',
  21: 'label',
  22: 'compositeur',
  23: 'année',
  25: 'date d’ajout',
  51: 'tonalité',
  79: 'lectures',
};

export const SMART_CONDITIONS: Record<string, string> = {
  cond_is_str: 'est',
  cond_isnot_str: 'n’est pas',
  cond_con_str: 'contient',
  cond_dnc_str: 'ne contient pas',
  cond_sta_str: 'commence par',
  cond_end_str: 'finit par',
  cond_is_int: '=',
  cond_isnot_int: '≠',
  cond_gre_int: '>',
  cond_les_int: '<',
  cond_bef_date: 'avant le',
  cond_aft_date: 'après le',
  cond_is_time: 'est',
  cond_isnot_time: 'n’est pas',
};

export function describeRule(r: SmartRule): string {
  const field = SMART_FIELDS[r.field] ?? `champ n°${r.field}`;
  const cond = SMART_CONDITIONS[r.condition] ?? r.condition;
  const value = r.value ?? (r.numberValue !== null ? String(r.numberValue) : '');
  return `${field} ${cond} « ${value} »`;
}

function parseSmart(header: Chunk[]): SmartCrateInfo | null {
  const rules: SmartRule[] = [];
  let matchAll = true;
  let liveUpdate = true;
  let isSmart = false;
  const flag = (c: Chunk) => {
    try {
      const sub = readChunks(c.data).find((x) => x.tag === 'brut');
      if (sub) return readBool(sub.data);
    } catch {
      // valeur non imbriquée
    }
    return readBool(c.data);
  };
  for (const c of header) {
    if (c.tag === 'rart') {
      isSmart = true;
      matchAll = flag(c);
    } else if (c.tag === 'rlut') {
      isSmart = true;
      liveUpdate = flag(c);
    } else if (c.tag === 'rurt') {
      isSmart = true;
      const raw = readChunks(c.data);
      const get = (tag: string) => raw.find((x) => x.tag === tag);
      const trft = get('trft');
      const urkt = get('urkt');
      const trpt = get('trpt');
      const urpt = get('urpt');
      rules.push({
        condition: trft ? decodeUtf16BE(trft.data) : '',
        field: urkt ? readU32(urkt.data) : -1,
        value: trpt ? decodeUtf16BE(trpt.data) : null,
        numberValue: urpt ? readU32(urpt.data) : null,
        raw,
      });
    }
  }
  return isSmart ? { matchAll, liveUpdate, rules } : null;
}

export function parseCrate(buf: Uint8Array): SeratoCrate {
  const top = readChunks(buf);
  const vrsn = top.find((c) => c.tag === 'vrsn');
  if (!vrsn) throw new SeratoFormatError('Caisse invalide : bloc vrsn absent');
  const version = decodeUtf16BE(vrsn.data);
  if (!version.includes('Crate')) throw new SeratoFormatError(`Ce fichier n'est pas une caisse Serato (« ${version} »)`);
  const header: Chunk[] = [];
  const tracks: string[] = [];
  for (const c of top) {
    if (c.tag === 'vrsn') continue;
    if (c.tag === 'otrk') {
      const ptrk = readChunks(c.data).find((x) => x.tag === 'ptrk');
      if (ptrk) tracks.push(decodeUtf16BE(ptrk.data));
    } else {
      header.push({ tag: c.tag, data: c.data.slice() });
    }
  }
  return { version, header, tracks, smart: parseSmart(header) };
}

export function serializeCrate(crate: SeratoCrate): Uint8Array {
  const chunks: Chunk[] = [textChunk('vrsn', crate.version), ...crate.header];
  for (const p of crate.tracks) chunks.push(nestedChunk('otrk', [textChunk('ptrk', p)]));
  return writeChunks(chunks);
}

/** Colonnes par défaut d'une nouvelle caisse (identiques à celles de Serato). */
export const DEFAULT_COLUMNS: ReadonlyArray<[name: string, width: string]> = [
  ['song', '0'],
  ['artist', '0'],
  ['bpm', '0'],
  ['key', '0'],
  ['genre', '0'],
  ['album', '0'],
  ['length', '0'],
  ['comment', '0'],
  ['added', '0'],
];

export function defaultCrateHeader(): Chunk[] {
  return [
    nestedChunk('osrt', [textChunk('tvcn', 'song'), boolChunk('brev', false)]),
    ...DEFAULT_COLUMNS.map(([name, width]) => nestedChunk('ovct', [textChunk('tvcn', name), textChunk('tvcw', width)])),
  ];
}

/**
 * En-tête à utiliser pour une nouvelle caisse : on reprend les colonnes d'une
 * caisse existante (préférences de l'utilisateur) en retirant les règles.
 */
export function headerFromTemplate(template: SeratoCrate | null | undefined): Chunk[] {
  if (!template) return defaultCrateHeader();
  const kept = template.header.filter((c) => c.tag === 'osrt' || c.tag === 'ovct');
  return kept.length ? kept.map((c) => ({ tag: c.tag, data: c.data.slice() })) : defaultCrateHeader();
}

export function createCrate(tracks: string[] = [], header?: Chunk[]): SeratoCrate {
  return { version: CRATE_VERSION, header: header ?? defaultCrateHeader(), tracks, smart: null };
}
