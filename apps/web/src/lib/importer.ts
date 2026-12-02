import { crateFileToSegments, parseCrate, parseDatabase } from '@djhub/serato';
import { type CrateNode, type Crates, type Track, newUid, toTrack } from './model';

export interface ImportedFile {
  /** Chemin relatif (« _Serato_/Subcrates/x.crate ») ou simple nom. */
  path: string;
  file: File;
}

export interface ImportResult {
  dbBytes: Uint8Array | null;
  tracks: Track[];
  crates: Crates;
  imported: { subcrates: boolean; smartcrates: boolean };
  warnings: string[];
}

const isDatabase = (name: string) => /^database[ _]v2$/i.test(name) || /-database[ _]v2$/i.test(name);

export function classify(path: string): 'db' | 'crate' | 'smart' | null {
  const name = path.split('/').pop() ?? path;
  if (isDatabase(name)) return 'db';
  if (/\.scrate$/i.test(name)) return 'smart';
  if (/\.crate$/i.test(name)) return 'crate';
  return null;
}

export function parseTracks(dbBytes: Uint8Array): Track[] {
  return parseDatabase(dbBytes).tracks.map(toTrack);
}

export async function importFiles(files: ImportedFile[]): Promise<ImportResult> {
  const warnings: string[] = [];
  const crates: Crates = {};
  let dbBytes: Uint8Array | null = null;
  const imported = { subcrates: false, smartcrates: false };

  for (const { path, file } of files) {
    const kind = classify(path);
    if (!kind) continue;
    const bytes = new Uint8Array(await file.arrayBuffer());
    try {
      if (kind === 'db') {
        if (dbBytes) warnings.push(`Plusieurs « database V2 » : seule la première est utilisée.`);
        else dbBytes = bytes;
        continue;
      }
      const crate = parseCrate(bytes);
      const smart = kind === 'smart';
      if (smart) imported.smartcrates = true;
      else imported.subcrates = true;
      const name = path.split('/').pop()!;
      const node: CrateNode = {
        uid: newUid(),
        kind: smart ? 'smart' : 'crate',
        segments: crateFileToSegments(name),
        version: crate.version,
        header: crate.header,
        tracks: crate.tracks,
        smart: crate.smart,
        originFile: `${smart ? 'SmartCrates' : 'Subcrates'}/${name}`,
        dirty: false,
      };
      crates[node.uid] = node;
    } catch (e) {
      warnings.push(`${path} : ${(e as Error).message}`);
    }
  }

  const tracks = dbBytes ? parseTracks(dbBytes) : [];
  if (!dbBytes) warnings.push('« database V2 » introuvable : seules les caisses sont chargées.');
  return { dbBytes, tracks, crates, imported, warnings };
}

/** Fichiers choisis via <input type=file webkitdirectory> ou multiple. */
export function fromFileList(list: FileList | File[]): ImportedFile[] {
  return Array.from(list)
    .map((file) => ({ path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name, file }))
    .filter((f) => classify(f.path) !== null && !/\/\._/.test('/' + f.path));
}

/** Dossiers de _Serato_ à parcourir (on évite Recording, History, Stems…). */
const WANTED_DIRS = /^(_serato_|subcrates|smartcrates)$/i;

/** Glisser-déposer d'un dossier (_Serato_) ou de fichiers. */
export async function fromDataTransfer(dt: DataTransfer): Promise<ImportedFile[]> {
  const entries = Array.from(dt.items)
    .map((i) => (typeof i.webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null))
    .filter((e): e is FileSystemEntry => e !== null);
  if (entries.length === 0) return fromFileList(dt.files);

  const out: ImportedFile[] = [];
  const walk = async (entry: FileSystemEntry, prefix: string, depth: number): Promise<void> => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isFile) {
      if (classify(path) && !entry.name.startsWith('._')) {
        const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
        out.push({ path, file });
      }
      return;
    }
    if (depth > 0 && !WANTED_DIRS.test(entry.name)) return;
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (batch.length === 0) break;
      for (const child of batch) await walk(child, path, depth + 1);
    }
  };
  for (const e of entries) await walk(e, '', 0);
  return out;
}
