/** Types MIME internes pour le glisser-déposer. */
export const DND_TRACKS = 'application/x-djhub-tracks';
export const DND_CRATE = 'application/x-djhub-crate';

export const hasType = (e: React.DragEvent, type: string) => Array.from(e.dataTransfer.types).includes(type);

/** Petite étiquette affichée sous le curseur pendant le glisser. */
export function setDragLabel(e: React.DragEvent, text: string) {
  const el = document.createElement('div');
  el.className = 'drag-label';
  el.textContent = text;
  document.body.appendChild(el);
  e.dataTransfer.setDragImage(el, -10, -10);
  setTimeout(() => el.remove(), 0);
}
