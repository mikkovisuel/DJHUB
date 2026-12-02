import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CRATE_VERSION,
  boolChunk,
  createCrate,
  crateFileToSegments,
  decodeUtf16BE,
  displayTrackColor,
  encodeUtf16BE,
  nestedChunk,
  parseCrate,
  parseDatabase,
  pathKey,
  readChunks,
  segmentsToCrateFile,
  serializeCrate,
  serializeDatabase,
  setTrackText,
  textChunk,
  toCamelot,
  u32Chunk,
  writeChunks,
} from '../src/index.js';

describe('blocs TLV', () => {
  it('encode et décode l’UTF-16BE (accents, caractères hors BMP)', () => {
    const s = 'TOUTE LA JOURNÉE — 강남스타일 🎧';
    expect(decodeUtf16BE(encodeUtf16BE(s))).toBe(s);
  });

  it('relit ce qu’il écrit', () => {
    const chunks = [textChunk('vrsn', '1.0/Test'), u32Chunk('uadd', 0x69e51297), boolChunk('bmis', true)];
    const back = readChunks(writeChunks(chunks));
    expect(back.map((c) => c.tag)).toEqual(['vrsn', 'uadd', 'bmis']);
    expect(decodeUtf16BE(back[0].data)).toBe('1.0/Test');
  });

  it('refuse un fichier tronqué', () => {
    const buf = writeChunks([textChunk('vrsn', 'abc')]);
    expect(() => readChunks(buf.subarray(0, buf.length - 1))).toThrow();
  });
});

describe('tonalités Camelot', () => {
  const cases: Array<[string, string]> = [
    ['G#m', '1A'], ['Abm', '1A'], ['Ebm', '2A'], ['Bbm', '3A'], ['Fm', '4A'], ['Cm', '5A'], ['Gm', '6A'],
    ['Dm', '7A'], ['Am', '8A'], ['Em', '9A'], ['Bm', '10A'], ['F#m', '11A'], ['C#m', '12A'],
    ['B', '1B'], ['F#', '2B'], ['Db', '3B'], ['Ab', '4B'], ['Eb', '5B'], ['Bb', '6B'], ['F', '7B'],
    ['C', '8B'], ['G', '9B'], ['D', '10B'], ['A', '11B'], ['E', '12B'],
    // valeurs en majuscules écrites par d'autres logiciels
    ['EBM', '2A'], ['G#M', '1A'], ['BBM', '3A'], ['AM', '8A'],
    // déjà en Camelot / Open Key
    ['8A', '8A'], ['12b', '12B'], ['1m', '8A'], ['1d', '8B'],
  ];
  it.each(cases)('%s → %s', (raw, code) => {
    expect(toCamelot(raw)?.code).toBe(code);
  });
  it('ignore les valeurs inconnues', () => {
    expect(toCamelot('')).toBeNull();
    expect(toCamelot('???')).toBeNull();
  });
});

describe('caisses', () => {
  it('crée, sérialise et relit une caisse', () => {
    const crate = createCrate(['Users/dj/Music/A.mp3', 'Users/dj/Music/É.mp3']);
    const back = parseCrate(serializeCrate(crate));
    expect(back.version).toBe(CRATE_VERSION);
    expect(back.tracks).toEqual(crate.tracks);
    expect(back.smart).toBeNull();
  });

  it('lit les règles d’une caisse intelligente', () => {
    const buf = writeChunks([
      textChunk('vrsn', '1.0/Serato ScratchLive Smart Crate'),
      nestedChunk('rart', [boolChunk('brut', true)]),
      nestedChunk('rlut', [boolChunk('brut', true)]),
      nestedChunk('rurt', [textChunk('trft', 'cond_is_str'), u32Chunk('urkt', 9), textChunk('trpt', '_BOOTY PATROL')]),
      nestedChunk('otrk', [textChunk('ptrk', 'Users/dj/a.mp3')]),
    ]);
    const crate = parseCrate(buf);
    expect(crate.smart?.rules[0]).toMatchObject({ condition: 'cond_is_str', field: 9, value: '_BOOTY PATROL' });
    expect(serializeCrate(crate)).toEqual(buf);
  });

  it('gère les noms de sous-caisses', () => {
    expect(crateFileToSegments('00__MIKKO 2025%%### CLUB.crate')).toEqual(['00__MIKKO 2025', '### CLUB']);
    expect(segmentsToCrateFile(['A', 'B'], true)).toBe('A%%B.scrate');
  });
});

describe('chemins et couleurs', () => {
  it('compare les chemins NFC/NFD', () => {
    expect(pathKey('JOURNÉE.mp3')).toBe(pathKey('JOURNÉE.mp3'));
  });
  it('convertit les couleurs stockées', () => {
    expect(displayTrackColor(0xffffff)).toBeNull();
    expect(displayTrackColor(0x999999)).toBe('#000000');
    expect(displayTrackColor(0x99ff99)).toBe('#339933');
    expect(displayTrackColor(0xffdd99)).toBe('#997733');
  });
});

describe('base de données', () => {
  it('relit une base synthétique et modifie un champ', () => {
    const track = [textChunk('ttyp', 'mp3'), textChunk('pfil', 'Users/dj/a.mp3'), textChunk('tsng', 'Titre'), textChunk('tkey', 'Am'), textChunk('tbpm', '124.00'), textChunk('tlen', '03:30.50'), u32Chunk('utpc', 4), u32Chunk('ulbl', 0x99ff99)];
    const buf = writeChunks([textChunk('vrsn', '2.0/Serato Scratch LIVE Database'), nestedChunk('otrk', track)]);
    const db = parseDatabase(buf);
    expect(db.tracks[0]).toMatchObject({ path: 'Users/dj/a.mp3', title: 'Titre', key: 'Am', bpm: 124, playCount: 4, color: 0x99ff99, durationSec: 210.5 });
    expect(serializeDatabase(db)).toEqual(buf);
    db.tracks[0] = setTrackText(db.tracks[0], 'tgen', 'HOUSE');
    expect(parseDatabase(serializeDatabase(db)).tracks[0].genre).toBe('HOUSE');
  });
});

/**
 * Tests sur une vraie bibliothèque (jamais versionnée) :
 *   SERATO_DIR=/chemin/vers/_Serato_ npm test
 * ou SERATO_DB / SERATO_CRATES (fichiers séparés par « : »).
 */
const SERATO_DIR = process.env.SERATO_DIR;
const realDb = process.env.SERATO_DB ?? (SERATO_DIR ? join(SERATO_DIR, 'database V2') : undefined);
const realCrates = [
  ...(process.env.SERATO_CRATES?.split(':').filter(Boolean) ?? []),
  ...(SERATO_DIR
    ? ['Subcrates', 'SmartCrates'].flatMap((d) =>
        existsSync(join(SERATO_DIR, d)) ? readdirSync(join(SERATO_DIR, d)).map((f) => join(SERATO_DIR, d, f)) : [],
      )
    : []),
];

describe.skipIf(!realDb || !existsSync(realDb))('vraie base Serato', () => {
  it('relit et réécrit la base à l’octet près', () => {
    const buf = new Uint8Array(readFileSync(realDb!));
    const db = parseDatabase(buf);
    expect(db.tracks.length).toBeGreaterThan(0);
    expect(Buffer.from(serializeDatabase(db)).equals(Buffer.from(buf))).toBe(true);
  });
});

describe.skipIf(realCrates.length === 0)('vraies caisses Serato', () => {
  it.each(realCrates)('réécrit %s à l’octet près', (file) => {
    const buf = new Uint8Array(readFileSync(file));
    const crate = parseCrate(buf);
    expect(Buffer.from(serializeCrate(crate)).equals(Buffer.from(buf))).toBe(true);
  });
});
