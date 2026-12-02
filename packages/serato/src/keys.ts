/**
 * Conversion des tonalités (telles que stockées par Serato : « Fm », « G#m »,
 * « EBM »…) vers la notation Camelot affichée dans Serato (« 4A », « 1A »…).
 */

export interface CamelotKey {
  /** 1 à 12 */
  number: number;
  /** A = mineur, B = majeur */
  letter: 'A' | 'B';
  /** ex. « 8A » */
  code: string;
}

const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const mod = (n: number, m: number) => ((n % m) + m) % m;

function camelotFromPitch(pc: number, minor: boolean): CamelotKey {
  // Chaque quinte ascendante (+7 demi-tons) avance d'un cran sur la roue.
  // Références : La mineur = 8A, Do majeur = 8B.
  const steps = mod((pc - (minor ? 9 : 0)) * 7, 12);
  const number = mod(7 + steps, 12) + 1;
  const letter = minor ? 'A' : 'B';
  return { number, letter, code: `${number}${letter}` };
}

export function toCamelot(raw: string | undefined | null): CamelotKey | null {
  if (!raw) return null;
  const s = raw.trim().replace('♯', '#').replace('♭', 'b');
  if (!s) return null;

  // Déjà en Camelot : « 8A », « 12b »
  let m = /^(1[0-2]|[1-9])\s*([ABab])$/.exec(s);
  if (m) {
    const number = Number(m[1]);
    const letter = m[2].toUpperCase() as 'A' | 'B';
    return { number, letter, code: `${number}${letter}` };
  }

  // Open Key : « 1m » = La mineur (8A), « 1d » = Do majeur (8B)
  m = /^(1[0-2]|[1-9])\s*([dmDM])$/.exec(s);
  if (m) {
    const number = mod(Number(m[1]) + 6, 12) + 1;
    const letter = m[2].toLowerCase() === 'm' ? 'A' : 'B';
    return { number, letter, code: `${number}${letter}` };
  }

  // Notation musicale
  m = /^([A-Ga-g])([#bB]?)\s*(m|min|minor|M|maj|major|MIN|MINOR|MAJ|MAJOR)?$/.exec(s);
  if (!m) return null;
  let pc = PITCH[m[1].toUpperCase()];
  if (m[2] === '#') pc += 1;
  else if (m[2] === 'b' || m[2] === 'B') pc -= 1;
  const mode = m[3] ?? '';
  const allCaps = s === s.toUpperCase();
  let minor: boolean;
  if (mode === '') minor = false;
  else if (/^(m|min|minor)$/.test(mode)) minor = true;
  else if (/^(maj|major)$/i.test(mode)) minor = false;
  else if (/^(MIN|MINOR)$/.test(mode)) minor = true;
  // « M » seul : dans une valeur tout en majuscules (« EBM », « G#M ») c'est un
  // « m » mis en majuscule par un autre logiciel → mineur. Sinon « M » = majeur.
  else minor = allCaps;
  return camelotFromPitch(mod(pc, 12), minor);
}

/** Couleurs de la roue des tonalités, proches de l'affichage de Serato. */
export const CAMELOT_COLORS: Record<number, string> = {
  1: '#1fd6b0',
  2: '#4fdc6a',
  3: '#a8dc3c',
  4: '#e8d23a',
  5: '#f5a341',
  6: '#f57a4a',
  7: '#f0584f',
  8: '#ec5fc0',
  9: '#b77cf2',
  10: '#8a8ef7',
  11: '#3cc8f0',
  12: '#5fa6f5',
};

/** Ordre de tri : 1A, 1B, 2A, 2B… */
export function camelotSortValue(k: CamelotKey | null): number {
  return k ? k.number * 2 + (k.letter === 'B' ? 1 : 0) : Number.POSITIVE_INFINITY;
}
