/**
 * Serato stocke une couleur « claire » (ex. 0x99FF99) et en affiche une
 * version assombrie. Mesuré sur une capture de Serato DJ Pro :
 *   0x99FF99 → #339933 (vert)   0xFFDD99 → #997733 (ocre)
 * soit chaque composante − 0x66. 0x999999 s'affiche en noir et
 * 0xFFFFFF signifie « pas de couleur ».
 */
export function displayTrackColor(stored: number | null | undefined): string | null {
  if (stored === null || stored === undefined) return null;
  const c = stored & 0xffffff;
  if (c === 0xffffff) return null;
  if (c === 0x999999) return '#000000';
  const ch = (shift: number) => Math.max(0, ((c >> shift) & 0xff) - 0x66);
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${hex(ch(16))}${hex(ch(8))}${hex(ch(0))}`;
}
