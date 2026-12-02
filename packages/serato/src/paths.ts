/**
 * Chemins et noms de caisses.
 *
 * Serato stocke les chemins relatifs à la racine du volume, sans « / » initial :
 *   « Users/mikko/Music/_DJ MIKKO MUSIQUE/ARTISTE - TITRE.mp3 »
 *
 * Sur macOS, une partie des chemins est en Unicode décomposé (NFD : « E » +
 * accent combinant) et une autre en composé (NFC : « É »). Pour comparer deux
 * chemins on passe donc par une clé normalisée, mais on réécrit toujours la
 * chaîne d'origine dans les fichiers Serato.
 */

export function pathKey(path: string): string {
  // APFS (macOS) est insensible à la casse par défaut.
  return path.normalize('NFC').toLowerCase();
}

export function fileName(path: string): string {
  const i = path.lastIndexOf('/');
  return i >= 0 ? path.slice(i + 1) : path;
}

export function dirName(path: string): string {
  const i = path.lastIndexOf('/');
  return i >= 0 ? path.slice(0, i) : '';
}

/** Séparateur de sous-caisses dans les noms de fichiers Serato. */
export const CRATE_SEPARATOR = '%%';

/** « 00__MIKKO 2025%%### CLUB.crate » → ["00__MIKKO 2025", "### CLUB"] */
export function crateFileToSegments(file: string): string[] {
  const base = fileName(file).replace(/\.s?crate$/i, '');
  return base.split(CRATE_SEPARATOR);
}

export function segmentsToCrateFile(segments: readonly string[], smart = false): string {
  return segments.join(CRATE_SEPARATOR) + (smart ? '.scrate' : '.crate');
}

/** Caractères refusés dans un nom de caisse (séparateur Serato, chemins). */
export function validateCrateName(name: string): string | null {
  const n = name.trim();
  if (!n) return 'Le nom ne peut pas être vide.';
  if (n.includes(CRATE_SEPARATOR)) return 'Le nom ne peut pas contenir « %% ».';
  if (/[/\\:]/.test(n)) return 'Le nom ne peut pas contenir « / », « \\ » ou « : ».';
  if (n.length > 200) return 'Nom trop long.';
  return null;
}
