import { headerFromTemplate, pathKey, validateCrateName, CRATE_VERSION } from '@djhub/serato';
import { create } from 'zustand';
import { type ImportResult, parseTracks } from '../lib/importer';
import { type CrateNode, type Crates, type Track, isUnder, newUid, sameSegments } from '../lib/model';
import { clearAll, loadValue, saveValue } from '../lib/persist';

export type SortColumn =
  | 'pos' | 'key' | 'bpm' | 'title' | 'artist' | 'genre' | 'year' | 'album' | 'length' | 'plays' | 'added' | 'color' | 'locked';

export const ALL = 'all';

interface Session {
  crates: Crates;
  originFiles: string[];
  imported: { subcrates: boolean; smartcrates: boolean };
  sourceLabel: string;
}

export interface LibraryState {
  status: 'boot' | 'empty' | 'loading' | 'ready';
  error: string | null;
  warnings: string[];
  sourceLabel: string;
  tracks: Track[];
  byKey: Map<string, Track>;
  crates: Crates;
  originFiles: string[];
  imported: { subcrates: boolean; smartcrates: boolean };
  past: Crates[];
  future: Crates[];
  view: string;
  expanded: Record<string, boolean>;
  query: string;
  sort: { column: SortColumn; dir: 1 | -1 };
  selection: Set<string>;
  anchor: string | null;
  focused: string | null;
  editing: string | null;
  notice: { text: string; kind: 'info' | 'error' } | null;

  boot(): Promise<void>;
  load(result: ImportResult, sourceLabel: string): void;
  reset(): Promise<void>;
  setView(view: string): void;
  toggleExpanded(id: string, value?: boolean): void;
  setQuery(q: string): void;
  setSort(column: SortColumn): void;
  setSelection(keys: Set<string>, anchor?: string | null): void;
  setFocused(key: string | null): void;
  setEditing(uid: string | null): void;
  notify(text: string, kind?: 'info' | 'error'): void;

  undo(): void;
  redo(): void;
  createCrate(parent: string[] | null, name?: string): string;
  renameCrate(uid: string, name: string): boolean;
  moveCrate(uid: string, parent: string[] | null): boolean;
  deleteCrate(uid: string): void;
  duplicateCrate(uid: string): void;
  addTracks(uid: string, keys: string[]): void;
  removeTracks(uid: string, keys: Set<string>): void;
  reorderTracks(uid: string, keys: Set<string>, toIndex: number): void;
  markExported(): void;
}

const HISTORY_LIMIT = 100;

function indexTracks(tracks: Track[]): Map<string, Track> {
  const m = new Map<string, Track>();
  for (const t of tracks) if (!m.has(t.key)) m.set(t.key, t);
  return m;
}

/** Liste des caisses d'une même famille (même kind) sous un parent. */
function siblingNames(crates: Crates, parent: string[], kind: CrateNode['kind'], except?: string): Set<string> {
  const out = new Set<string>();
  for (const c of Object.values(crates)) {
    if (c.uid === except || c.kind !== kind) continue;
    if (c.segments.length === parent.length + 1 && parent.every((s, i) => s === c.segments[i])) {
      out.add(c.segments[c.segments.length - 1].toUpperCase());
    }
  }
  return out;
}

function uniqueName(taken: Set<string>, base: string): string {
  if (!taken.has(base.toUpperCase())) return base;
  for (let i = 2; ; i++) {
    const n = `${base} ${i}`;
    if (!taken.has(n.toUpperCase())) return n;
  }
}

/** Déplace/renomme une caisse et toute sa descendance. Retourne une erreur ou les nouvelles caisses. */
function relocate(crates: Crates, uid: string, target: string[]): Crates | string {
  const node = crates[uid];
  const old = node.segments;
  const inSubtree = (c: CrateNode) => c.uid === uid || isUnder(c.segments, old);
  const moved = Object.values(crates).filter(inSubtree);
  const others = Object.values(crates).filter((c) => !inSubtree(c));
  const next: Crates = { ...crates };
  for (const c of moved) {
    const segs = [...target, ...c.segments.slice(old.length)];
    if (others.some((o) => o.kind === c.kind && sameSegments(o.segments.map((s) => s.toUpperCase()), segs.map((s) => s.toUpperCase())))) {
      return `Une caisse « ${segs.join(' › ')} » existe déjà.`;
    }
    next[c.uid] = { ...c, segments: segs, dirty: true };
  }
  return next;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleSave(get: () => LibraryState) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const s = get();
    if (s.status !== 'ready') return;
    const session: Session = { crates: s.crates, originFiles: s.originFiles, imported: s.imported, sourceLabel: s.sourceLabel };
    void saveValue('session', session);
  }, 600);
}

export const useLibrary = create<LibraryState>((set, get) => {
  /** Applique une modification des caisses avec historique (annuler/rétablir). */
  const commit = (crates: Crates, extra: Partial<LibraryState> = {}) => {
    const { crates: prev, past } = get();
    set({ crates, past: [...past.slice(-HISTORY_LIMIT + 1), prev], future: [], ...extra });
    scheduleSave(get);
  };

  return {
    status: 'boot',
    error: null,
    warnings: [],
    sourceLabel: '',
    tracks: [],
    byKey: new Map(),
    crates: {},
    originFiles: [],
    imported: { subcrates: false, smartcrates: false },
    past: [],
    future: [],
    view: ALL,
    expanded: {},
    query: '',
    sort: { column: 'pos', dir: 1 },
    selection: new Set(),
    anchor: null,
    focused: null,
    editing: null,
    notice: null,

    async boot() {
      const session = await loadValue<Session>('session');
      const db = await loadValue<Uint8Array>('database');
      if (!session) {
        set({ status: 'empty' });
        return;
      }
      set({ status: 'loading' });
      try {
        const tracks = db ? parseTracks(db) : [];
        set({
          status: 'ready',
          tracks,
          byKey: indexTracks(tracks),
          crates: session.crates,
          originFiles: session.originFiles,
          imported: session.imported,
          sourceLabel: session.sourceLabel,
        });
      } catch (e) {
        set({ status: 'empty', error: `Impossible de relire la bibliothèque enregistrée : ${(e as Error).message}` });
      }
    },

    load(result, sourceLabel) {
      const crates = result.crates;
      const expanded: Record<string, boolean> = {};
      set({
        status: 'ready',
        error: null,
        warnings: result.warnings,
        sourceLabel,
        tracks: result.tracks,
        byKey: indexTracks(result.tracks),
        crates,
        originFiles: Object.values(crates).map((c) => c.originFile!).filter(Boolean),
        imported: result.imported,
        past: [],
        future: [],
        view: ALL,
        expanded,
        query: '',
        sort: { column: 'pos', dir: 1 },
        selection: new Set(),
        anchor: null,
        focused: null,
      });
      if (result.dbBytes) void saveValue('database', result.dbBytes);
      scheduleSave(get);
    },

    async reset() {
      await clearAll();
      set({
        status: 'empty', tracks: [], byKey: new Map(), crates: {}, originFiles: [], past: [], future: [],
        view: ALL, selection: new Set(), focused: null, warnings: [], error: null,
      });
    },

    setView(view) {
      const crate = get().crates[view];
      set({
        view,
        selection: new Set(),
        anchor: null,
        sort: crate || view === ALL ? { column: 'pos', dir: 1 } : get().sort,
      });
    },
    toggleExpanded(id, value) {
      const expanded = { ...get().expanded };
      expanded[id] = value ?? !expanded[id];
      set({ expanded });
    },
    setQuery(query) {
      set({ query });
    },
    setSort(column) {
      const { sort } = get();
      set({ sort: sort.column === column ? { column, dir: sort.dir === 1 ? -1 : 1 } : { column, dir: 1 } });
    },
    setSelection(selection, anchor) {
      set(anchor === undefined ? { selection } : { selection, anchor });
    },
    setFocused(focused) {
      set({ focused });
    },
    setEditing(editing) {
      set({ editing });
    },
    notify(text, kind = 'info') {
      set({ notice: { text, kind } });
      const current = get().notice;
      setTimeout(() => {
        if (get().notice === current) set({ notice: null });
      }, 4000);
    },

    undo() {
      const { past, future, crates } = get();
      if (!past.length) return;
      set({ crates: past[past.length - 1], past: past.slice(0, -1), future: [crates, ...future] });
      scheduleSave(get);
    },
    redo() {
      const { past, future, crates } = get();
      if (!future.length) return;
      set({ crates: future[0], future: future.slice(1), past: [...past, crates] });
      scheduleSave(get);
    },

    createCrate(parent, name = 'Nouvelle caisse') {
      const { crates, expanded } = get();
      const parentSegs = parent ?? [];
      const finalName = uniqueName(siblingNames(crates, parentSegs, 'crate'), name);
      const template = Object.values(crates).find((c) => c.kind === 'crate');
      const uid = newUid();
      const node: CrateNode = {
        uid,
        kind: 'crate',
        segments: [...parentSegs, finalName],
        version: CRATE_VERSION,
        header: headerFromTemplate(template ? { version: template.version, header: template.header, tracks: [], smart: null } : null),
        tracks: [],
        smart: null,
        originFile: null,
        dirty: true,
      };
      const nextExpanded = { ...expanded };
      if (parent) nextExpanded[parent.join('%%')] = true;
      commit({ ...crates, [uid]: node }, { expanded: nextExpanded });
      return uid;
    },

    renameCrate(uid, name) {
      const { crates, notify } = get();
      const node = crates[uid];
      if (!node) return false;
      const trimmed = name.trim();
      const err = validateCrateName(trimmed);
      if (err) {
        notify(err, 'error');
        return false;
      }
      if (trimmed === node.segments[node.segments.length - 1]) return true;
      const next = relocate(crates, uid, [...node.segments.slice(0, -1), trimmed]);
      if (typeof next === 'string') {
        notify(next, 'error');
        return false;
      }
      commit(next);
      return true;
    },

    moveCrate(uid, parent) {
      const { crates, notify, expanded } = get();
      const node = crates[uid];
      if (!node) return false;
      const target = parent ?? [];
      if (sameSegments(target, node.segments) || isUnder(target, node.segments)) {
        notify('Impossible de déplacer une caisse dans elle-même.', 'error');
        return false;
      }
      if (sameSegments(node.segments.slice(0, -1), target)) return true;
      const next = relocate(crates, uid, [...target, node.segments[node.segments.length - 1]]);
      if (typeof next === 'string') {
        notify(next, 'error');
        return false;
      }
      commit(next, parent ? { expanded: { ...expanded, [parent.join('%%')]: true } } : {});
      return true;
    },

    deleteCrate(uid) {
      const { crates, view } = get();
      const node = crates[uid];
      if (!node) return;
      const next: Crates = {};
      for (const c of Object.values(crates)) {
        if (c.uid === uid || isUnder(c.segments, node.segments)) continue;
        next[c.uid] = c;
      }
      commit(next, next[view] || view === ALL ? {} : { view: ALL, selection: new Set() });
    },

    duplicateCrate(uid) {
      const { crates } = get();
      const node = crates[uid];
      if (!node) return;
      const parent = node.segments.slice(0, -1);
      const name = uniqueName(siblingNames(crates, parent, 'crate'), `${node.segments[node.segments.length - 1]} copie`);
      const header = node.kind === 'smart'
        ? headerFromTemplate({ version: node.version, header: node.header, tracks: [], smart: null })
        : node.header;
      const copy: CrateNode = {
        ...node,
        uid: newUid(),
        kind: 'crate',
        version: CRATE_VERSION,
        header,
        smart: null,
        segments: [...parent, name],
        tracks: [...node.tracks],
        originFile: null,
        dirty: true,
      };
      commit({ ...crates, [copy.uid]: copy }, { view: copy.uid });
    },

    addTracks(uid, keys) {
      const { crates, byKey, notify } = get();
      const node = crates[uid];
      if (!node || node.kind !== 'crate') return;
      const present = new Set(node.tracks.map(pathKey));
      const added: string[] = [];
      for (const k of keys) {
        if (present.has(k)) continue;
        const t = byKey.get(k);
        if (!t) continue;
        present.add(k);
        added.push(t.path);
      }
      const name = node.segments[node.segments.length - 1];
      if (!added.length) {
        notify(`Déjà dans « ${name} ».`);
        return;
      }
      commit({ ...crates, [uid]: { ...node, tracks: [...node.tracks, ...added], dirty: true } });
      notify(`${added.length} morceau${added.length > 1 ? 'x' : ''} ajouté${added.length > 1 ? 's' : ''} à « ${name} ».`);
    },

    removeTracks(uid, keys) {
      const { crates } = get();
      const node = crates[uid];
      if (!node || node.kind !== 'crate' || keys.size === 0) return;
      const tracks = node.tracks.filter((p) => !keys.has(pathKey(p)));
      if (tracks.length === node.tracks.length) return;
      commit({ ...crates, [uid]: { ...node, tracks, dirty: true } }, { selection: new Set() });
    },

    reorderTracks(uid, keys, toIndex) {
      const { crates } = get();
      const node = crates[uid];
      if (!node || node.kind !== 'crate') return;
      const moving: string[] = [];
      const rest: string[] = [];
      let insertAt = 0;
      node.tracks.forEach((p, i) => {
        if (keys.has(pathKey(p))) moving.push(p);
        else {
          if (i < toIndex) insertAt++;
          rest.push(p);
        }
      });
      if (!moving.length) return;
      const tracks = [...rest.slice(0, insertAt), ...moving, ...rest.slice(insertAt)];
      if (tracks.every((p, i) => p === node.tracks[i])) return;
      commit({ ...crates, [uid]: { ...node, tracks, dirty: true } });
    },

    markExported() {
      // Les fichiers exportés deviennent la nouvelle référence.
      const { crates } = get();
      const next: Crates = {};
      for (const c of Object.values(crates)) {
        const file = `${c.kind === 'smart' ? 'SmartCrates' : 'Subcrates'}/${c.segments.join('%%')}.${c.kind === 'smart' ? 'scrate' : 'crate'}`;
        next[c.uid] = { ...c, dirty: false, originFile: file };
      }
      set({ crates: next, originFiles: Object.values(next).map((c) => c.originFile!) });
      scheduleSave(get);
    },
  };
});

export const crateName = (c: CrateNode) => c.segments[c.segments.length - 1];
