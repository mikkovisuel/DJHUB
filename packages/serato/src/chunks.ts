/**
 * Les fichiers Serato (database V2, .crate, .scrate) sont une suite de blocs
 * « TLV » big-endian :
 *
 *   [tag: 4 octets ASCII][longueur: uint32 BE][données: <longueur> octets]
 *
 * La première lettre du tag indique le type de la valeur :
 *   b = booléen (1 octet)          u = entier 32 bits non signé
 *   s = entier 16 bits non signé   t = texte UTF-16BE
 *   p = chemin UTF-16BE            o / r = blocs imbriqués
 */

export interface Chunk {
  tag: string;
  data: Uint8Array;
}

export class SeratoFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SeratoFormatError';
  }
}

export function readChunks(buf: Uint8Array): Chunk[] {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out: Chunk[] = [];
  let i = 0;
  while (i < buf.length) {
    if (i + 8 > buf.length) {
      throw new SeratoFormatError(`En-tête de bloc tronqué à l'octet ${i}`);
    }
    const tag = String.fromCharCode(buf[i], buf[i + 1], buf[i + 2], buf[i + 3]);
    const len = view.getUint32(i + 4);
    const start = i + 8;
    const end = start + len;
    if (end > buf.length) {
      throw new SeratoFormatError(`Bloc « ${tag} » à l'octet ${i} : ${len} octets annoncés, fichier trop court`);
    }
    out.push({ tag, data: buf.subarray(start, end) });
    i = end;
  }
  return out;
}

export function writeChunks(chunks: readonly Chunk[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += 8 + c.data.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let i = 0;
  for (const c of chunks) {
    if (c.tag.length !== 4) throw new SeratoFormatError(`Tag invalide : « ${c.tag} »`);
    for (let k = 0; k < 4; k++) out[i + k] = c.tag.charCodeAt(k);
    view.setUint32(i + 4, c.data.length);
    out.set(c.data, i + 8);
    i += 8 + c.data.length;
  }
  return out;
}

// TextDecoder('utf-16be') n'est pas disponible partout (Cloudflare Workers) :
// on décode à la main.
export function decodeUtf16BE(data: Uint8Array): string {
  const n = data.length >> 1;
  let s = '';
  const CHUNK = 4096;
  const units = new Array<number>(Math.min(n, CHUNK));
  for (let start = 0; start < n; start += CHUNK) {
    const end = Math.min(n, start + CHUNK);
    units.length = end - start;
    for (let j = start; j < end; j++) units[j - start] = (data[2 * j] << 8) | data[2 * j + 1];
    s += String.fromCharCode.apply(null, units);
  }
  return s;
}

export function encodeUtf16BE(s: string): Uint8Array {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[2 * i] = c >> 8;
    out[2 * i + 1] = c & 0xff;
  }
  return out;
}

export function readU32(data: Uint8Array): number {
  if (data.length < 4) return 0;
  return new DataView(data.buffer, data.byteOffset, 4).getUint32(0);
}

export function u32Bytes(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n >>> 0);
  return out;
}

export function readBool(data: Uint8Array): boolean {
  return data.length > 0 && data[0] !== 0;
}

export const textChunk = (tag: string, value: string): Chunk => ({ tag, data: encodeUtf16BE(value) });
export const u32Chunk = (tag: string, value: number): Chunk => ({ tag, data: u32Bytes(value) });
export const boolChunk = (tag: string, value: boolean): Chunk => ({ tag, data: Uint8Array.of(value ? 1 : 0) });
export const nestedChunk = (tag: string, children: readonly Chunk[]): Chunk => ({ tag, data: writeChunks(children) });

/** Copie profonde (les données d'origine peuvent pointer dans un gros buffer). */
export function cloneChunks(chunks: readonly Chunk[]): Chunk[] {
  return chunks.map((c) => ({ tag: c.tag, data: c.data.slice() }));
}
