export function formatTotalDuration(seconds: number): string {
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const hs = h > 0 ? `${h} heure${h > 1 ? 's' : ''} ` : '';
  return `${hs}${m} minute${m > 1 ? 's' : ''}`;
}

export function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

/** « 03:51.81 » → « 03:51 » */
export function formatLength(length: string): string {
  return length.replace(/\.\d+$/, '');
}

export function formatBpm(bpm: number | null): string {
  if (bpm === null) return '';
  return Number.isInteger(bpm) ? String(bpm) : bpm.toFixed(1).replace(/\.0$/, '');
}

export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
}
