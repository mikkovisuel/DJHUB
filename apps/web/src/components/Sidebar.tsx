import { useEffect, useMemo, useRef, useState } from 'react';
import { DND_CRATE, DND_TRACKS, hasType, setDragLabel } from '../lib/dnd';
import type { CrateNode } from '../lib/model';
import { isUnder } from '../lib/model';
import { ALL, crateName, useLibrary } from '../state/store';
import { type TreeNode, buildTree, flattenVisible } from '../state/tree';
import { type MenuItem, useContextMenu } from './ContextMenu';
import { AllIcon, Chevron, CrateIcon, FolderIcon, SearchIcon, SmartCrateIcon } from './Icons';

/** Caisse en cours de glisser (getData n'est pas lisible pendant dragover). */
let draggingCrate: CrateNode | null = null;
/** Pendant un glisser de morceaux depuis la table. */
export function readDraggedTracks(e: React.DragEvent): string[] {
  try {
    return JSON.parse(e.dataTransfer.getData(DND_TRACKS) || '[]');
  } catch {
    return [];
  }
}

function RenameInput({ crate }: { crate: CrateNode }) {
  const renameCrate = useLibrary((s) => s.renameCrate);
  const setEditing = useLibrary((s) => s.setEditing);
  const [value, setValue] = useState(crateName(crate));
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const commit = () => {
    if (done.current) return;
    done.current = true;
    if (!renameCrate(crate.uid, value)) {
      done.current = false;
      ref.current?.focus();
      return;
    }
    setEditing(null);
  };
  return (
    <input
      ref={ref}
      className="tree-rename"
      value={value}
      aria-label="Nom de la caisse"
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') {
          done.current = true;
          setEditing(null);
        }
      }}
      onBlur={commit}
    />
  );
}

export function Sidebar() {
  const crates = useLibrary((s) => s.crates);
  const expanded = useLibrary((s) => s.expanded);
  const view = useLibrary((s) => s.view);
  const editing = useLibrary((s) => s.editing);
  const trackCount = useLibrary((s) => s.tracks.length);
  const lib = useLibrary.getState;
  const showMenu = useContextMenu((s) => s.show);

  const [filter, setFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [dropId, setDropId] = useState<string | null>(null);

  const tree = useMemo(() => buildTree(crates), [crates]);
  const flat = useMemo(() => flattenVisible(tree, expanded, filter), [tree, expanded, filter]);

  // Ouvre automatiquement les parents de la caisse sélectionnée.
  useEffect(() => {
    const c = crates[view];
    if (!c || c.segments.length < 2) return;
    const exp = useLibrary.getState().expanded;
    const missing = c.segments.slice(0, -1).map((_, i) => c.segments.slice(0, i + 1).join('%%')).filter((p) => !exp[p]);
    if (missing.length) useLibrary.setState({ expanded: { ...exp, ...Object.fromEntries(missing.map((p) => [p, true])) } });
  }, [view, crates]);

  const newCrate = (parent: string[] | null) => {
    const uid = lib().createCrate(parent);
    lib().setView(uid);
    lib().setEditing(uid);
  };

  const confirmDelete = (c: CrateNode) => {
    const children = Object.values(lib().crates).filter((x) => isUnder(x.segments, c.segments)).length;
    const msg = children
      ? `Supprimer « ${crateName(c)} » et ses ${children} sous-caisse(s) ?\n(Les morceaux ne sont pas supprimés.)`
      : `Supprimer la caisse « ${crateName(c)} » ?\n(Les morceaux ne sont pas supprimés.)`;
    if (window.confirm(msg)) lib().deleteCrate(c.uid);
  };

  const menuFor = (node: TreeNode): MenuItem[] => {
    const c = node.crate;
    if (!c) return [{ label: 'Nouvelle sous-caisse', onSelect: () => newCrate(node.segments) }];
    const items: MenuItem[] = [];
    if (c.kind === 'crate') items.push({ label: 'Nouvelle sous-caisse', onSelect: () => newCrate(c.segments) });
    items.push(
      { label: 'Renommer', onSelect: () => lib().setEditing(c.uid) },
      { label: c.kind === 'smart' ? 'Copier en caisse classique' : 'Dupliquer', onSelect: () => lib().duplicateCrate(c.uid) },
    );
    if (c.segments.length > 1) items.push({ label: 'Remonter à la racine', onSelect: () => lib().moveCrate(c.uid, null) });
    items.push({ separator: true, label: '' }, { label: 'Supprimer…', danger: true, onSelect: () => confirmDelete(c) });
    return items;
  };

  /** Ce nœud peut-il recevoir ce qui est glissé ? */
  const accepts = (e: React.DragEvent, node: TreeNode | null): 'copy' | 'move' | null => {
    if (hasType(e, DND_TRACKS)) return node?.crate?.kind === 'crate' ? 'copy' : null;
    if (hasType(e, DND_CRATE) && draggingCrate) {
      if (!node) return draggingCrate.segments.length > 1 ? 'move' : null;
      if (node.crate?.kind === 'smart') return null;
      const target = node.segments;
      const src = draggingCrate.segments;
      if (node.crate?.uid === draggingCrate.uid || isUnder(target, src)) return null;
      return 'move';
    }
    return null;
  };

  const onDrop = (e: React.DragEvent, node: TreeNode | null) => {
    setDropId(null);
    const effect = accepts(e, node);
    if (!effect) return;
    e.preventDefault();
    if (effect === 'copy' && node?.crate) {
      lib().addTracks(node.crate.uid, readDraggedTracks(e));
    } else if (effect === 'move' && draggingCrate) {
      lib().moveCrate(draggingCrate.uid, node ? node.segments : null);
    }
    draggingCrate = null;
  };

  return (
    <aside className="sidebar" aria-label="Caisses">
      <div className="sidebar-actions">
        <button className="icon-btn" title="Nouvelle caisse" onClick={() => newCrate(null)}>
          <span className="plus">+</span>
          <CrateIcon />
        </button>
        <button
          className={`icon-btn${filterOpen ? ' active' : ''}`}
          title="Chercher une caisse"
          onClick={() => {
            setFilterOpen(!filterOpen);
            if (filterOpen) setFilter('');
          }}
        >
          <SearchIcon />
        </button>
      </div>
      {filterOpen && (
        <input
          autoFocus
          className="sidebar-filter"
          placeholder="Chercher une caisse…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && (setFilter(''), setFilterOpen(false))}
        />
      )}
      <div className="sidebar-sort">TRIER : ALPHABÉTIQUE</div>
      <div
        className="tree"
        role="tree"
        onContextMenu={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          showMenu(e.clientX, e.clientY, [{ label: 'Nouvelle caisse', onSelect: () => newCrate(null) }]);
        }}
        onDragOver={(e) => {
          if (e.target === e.currentTarget && accepts(e, null)) {
            e.preventDefault();
            setDropId('__root');
          }
        }}
        onDrop={(e) => e.target === e.currentTarget && onDrop(e, null)}
      >
        <div
          role="treeitem"
          aria-selected={view === ALL}
          className={`tree-row${view === ALL ? ' active' : ''}${dropId === '__root' ? ' drop' : ''}`}
          style={{ paddingLeft: 10 }}
          onClick={() => lib().setView(ALL)}
          onDragOver={(e) => {
            if (accepts(e, null)) {
              e.preventDefault();
              setDropId('__root');
            }
          }}
          onDragLeave={() => setDropId(null)}
          onDrop={(e) => onDrop(e, null)}
          title="Tous les morceaux — déposer une caisse ici la remonte à la racine"
        >
          <span className="tree-chevron" />
          <AllIcon className="tree-icon all" />
          <span className="tree-name">Tous</span>
          <span className="tree-count">{trackCount.toLocaleString('fr-FR')}</span>
        </div>

        {flat.map(({ node, depth }) => {
          const c = node.crate;
          const active = c && view === c.uid;
          const open = Boolean(filter) || expanded[node.path];
          return (
            <div
              key={node.id}
              role="treeitem"
              aria-selected={Boolean(active)}
              aria-expanded={node.children.length ? Boolean(open) : undefined}
              className={`tree-row${active ? ' active' : ''}${dropId === node.id ? ' drop' : ''}${c ? '' : ' virtual'}`}
              style={{ paddingLeft: 10 + depth * 16 }}
              draggable={Boolean(c) && editing !== c?.uid}
              onClick={() => (c ? lib().setView(c.uid) : lib().toggleExpanded(node.path))}
              onDoubleClick={() => c && lib().setEditing(c.uid)}
              onContextMenu={(e) => {
                e.preventDefault();
                showMenu(e.clientX, e.clientY, menuFor(node));
              }}
              onDragStart={(e) => {
                if (!c) return;
                draggingCrate = c;
                e.dataTransfer.setData(DND_CRATE, c.uid);
                e.dataTransfer.effectAllowed = 'move';
                setDragLabel(e, node.name);
              }}
              onDragEnd={() => {
                draggingCrate = null;
                setDropId(null);
              }}
              onDragOver={(e) => {
                const effect = accepts(e, node);
                if (!effect) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = effect;
                if (dropId !== node.id) setDropId(node.id);
              }}
              onDragLeave={() => setDropId((d) => (d === node.id ? null : d))}
              onDrop={(e) => onDrop(e, node)}
            >
              <span
                className="tree-chevron"
                onClick={(e) => {
                  if (!node.children.length) return;
                  e.stopPropagation();
                  lib().toggleExpanded(node.path);
                }}
              >
                {node.children.length > 0 && <Chevron open={Boolean(open)} />}
              </span>
              {c?.kind === 'smart' ? (
                <SmartCrateIcon className="tree-icon" />
              ) : c ? (
                <CrateIcon className="tree-icon" />
              ) : (
                <FolderIcon className="tree-icon folder" />
              )}
              {c && editing === c.uid ? <RenameInput crate={c} /> : <span className="tree-name">{node.name}</span>}
              {c?.dirty && <span className="dirty-dot" title="Modifiée — pas encore exportée vers Serato" />}
              {c && <span className="tree-count">{c.tracks.length.toLocaleString('fr-FR')}</span>}
            </div>
          );
        })}
        {flat.length === 0 && filter && <div className="tree-empty">Aucune caisse ne correspond.</div>}
      </div>
    </aside>
  );
}
