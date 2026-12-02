import { segmentsToCrateFile, serializeCrate } from '@djhub/serato';
import { strToU8, zipSync } from 'fflate';
import type { CrateNode, Crates } from './model';

export interface ExportPlan {
  /** Chemin dans le zip → contenu. */
  files: Record<string, Uint8Array>;
  written: string[];
  changed: string[];
  removed: string[];
  /** true si les dossiers complets sont fournis (remplacement possible). */
  fullFolders: { subcrates: boolean; smartcrates: boolean };
}

export function crateFilePath(c: CrateNode): string {
  return `${c.kind === 'smart' ? 'SmartCrates' : 'Subcrates'}/${segmentsToCrateFile(c.segments, c.kind === 'smart')}`;
}

/** Nombre de changements à appliquer dans Serato (sans sérialiser). */
export function countPending(crates: Crates, originFiles: string[]): number {
  const all = Object.values(crates);
  const current = new Set(all.map(crateFilePath));
  const changed = all.filter((c) => c.dirty || c.originFile !== crateFilePath(c)).length;
  return changed + originFiles.filter((f) => !current.has(f)).length;
}

export function planExport(
  crates: Crates,
  originFiles: string[],
  imported: { subcrates: boolean; smartcrates: boolean },
): ExportPlan {
  const files: Record<string, Uint8Array> = {};
  const written: string[] = [];
  const changed: string[] = [];
  const all = Object.values(crates);
  for (const c of all) {
    const folderImported = c.kind === 'smart' ? imported.smartcrates : imported.subcrates;
    // Dossier non importé en entier : on ne fournit que ce qui a changé (à copier, pas à remplacer).
    if (!folderImported && !c.dirty) continue;
    const path = crateFilePath(c);
    files[`_Serato_/${path}`] = serializeCrate({ version: c.version, header: c.header, tracks: c.tracks, smart: c.smart });
    written.push(path);
    if (c.dirty || c.originFile !== path) changed.push(path);
  }
  const current = new Set(all.map(crateFilePath));
  const removed = originFiles.filter((f) => !current.has(f));
  return { files, written, changed, removed, fullFolders: { ...imported } };
}

function readme(plan: ExportPlan, date: Date): string {
  const lines = [
    'DJHUB — export de caisses Serato',
    `Généré le ${date.toLocaleString('fr-FR')}`,
    '',
    'INSTALLATION',
    '1. Quitte complètement Serato DJ Pro (sinon il réécrit ses caisses en fermant).',
    '2. Fais une copie de sauvegarde du dossier ~/Music/_Serato_ (par ex. _Serato_ BACKUP).',
  ];
  let step = 3;
  if (plan.fullFolders.subcrates) {
    lines.push(`${step++}. Remplace le dossier ~/Music/_Serato_/Subcrates par celui de ce zip (il contient TOUTES tes caisses).`);
  } else {
    lines.push(`${step++}. Copie le contenu de _Serato_/Subcrates de ce zip dans ~/Music/_Serato_/Subcrates.`);
  }
  if (plan.written.some((p) => p.startsWith('SmartCrates/'))) {
    lines.push(
      plan.fullFolders.smartcrates
        ? `${step++}. Remplace le dossier ~/Music/_Serato_/SmartCrates par celui de ce zip.`
        : `${step++}. Copie le contenu de _Serato_/SmartCrates de ce zip dans ~/Music/_Serato_/SmartCrates.`,
    );
  }
  lines.push(`${step}. Relance Serato DJ Pro.`, '');
  lines.push(`CAISSES MODIFIÉES OU CRÉÉES (${plan.changed.length})`, ...plan.changed.map((p) => `  + ${p}`), '');
  if (plan.removed.length) {
    lines.push(`CAISSES SUPPRIMÉES OU RENOMMÉES (${plan.removed.length})`, ...plan.removed.map((p) => `  - ${p}`));
    if (!plan.fullFolders.subcrates) lines.push('  → supprime ces fichiers à la main dans ~/Music/_Serato_.');
    lines.push('');
  }
  return lines.join('\n');
}

export function buildZip(plan: ExportPlan, date = new Date()): { bytes: Uint8Array; name: string } {
  const files: Record<string, Uint8Array> = { ...plan.files, 'LISEZMOI.txt': strToU8(readme(plan, date)) };
  const stamp = date.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  return { bytes: zipSync(files, { level: 6 }), name: `DJHUB-caisses-${stamp}.zip` };
}

export function download(bytes: Uint8Array, name: string, type = 'application/zip'): void {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
