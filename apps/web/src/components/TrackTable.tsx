import { CAMELOT_COLORS } from '@djhub/serato';
import { useVirtualizer } from '@tanstack/react-virtual';
import { type ReactNode, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DND_TRACKS, hasType, setDragLabel } from '../lib/dnd';
import { formatBpm, formatLength } from '../lib/format';
import type { Track } from '../lib/model';
import type { Row } from '../state/rows';
import { type SortColumn, crateName, useLibrary } from '../state/store';
import { useContextMenu } from './ContextMenu';
import { InfoIcon, LockIcon, PaletteIcon } from './Icons';
import { readDraggedTracks } from './Sidebar';

const ROW_H = 28;

interface Col {
  id: SortColumn;
  label: ReactNode;
  title?: string;
  width: string;
  /** Colonne masquée sous cette largeur de tableau (px). */
  hideBelow?: number;
  className?: string;
  render: (r: Row) => ReactNode;
}

function KeyCell({ t }: { t: Track }) {
  if (t.camelot) {
    return (
      <span style={{ color: CAMELOT_COLORS[t.camelot.number] }} title={t.keyRaw}>
        {t.camelot.code}
      </span>
    );
  }
  return <span className="dim">{t.keyRaw}</span>;
}

const COLUMNS: Col[] = [
  { id: 'pos', label: '#', title: 'Position dans la caisse', width: '50px', className: 'num dim', render: (r) => r.pos },
  { id: 'locked', label: <InfoIcon />, title: 'Grille verrouillée', width: '24px', className: 'center', render: (r) => (r.track.locked ? <LockIcon className="lock" /> : null) },
  {
    id: 'color',
    label: <PaletteIcon />,
    title: 'Couleur',
    width: '26px',
    className: 'center',
    render: (r) => (r.track.color ? <span className="swatch" style={{ background: r.track.color }} /> : null),
  },
  { id: 'key', label: 'CLÉ', width: '54px', render: (r) => <KeyCell t={r.track} /> },
  { id: 'bpm', label: 'BPM', width: '56px', render: (r) => formatBpm(r.track.bpm) },
  { id: 'title', label: 'MORCEAU', width: 'minmax(160px, 2.3fr)', className: 'strong', render: (r) => r.track.title },
  { id: 'artist', label: 'ARTISTE', width: 'minmax(120px, 1.6fr)', render: (r) => r.track.artist },
  { id: 'genre', label: 'GENRE', width: 'minmax(90px, 1fr)', hideBelow: 640, render: (r) => r.track.genre },
  { id: 'year', label: 'ANNÉE', width: '62px', hideBelow: 820, render: (r) => r.track.year },
  { id: 'album', label: 'ALBUM', width: 'minmax(80px, .8fr)', hideBelow: 1000, render: (r) => r.track.album },
  { id: 'length', label: 'DURÉE', width: '62px', hideBelow: 760, render: (r) => formatLength(r.track.length) },
  { id: 'plays', label: 'LECTURES', width: '80px', hideBelow: 900, className: 'num', render: (r) => r.track.playCount || '' },
];

interface RowProps {
  row: Row;
  index: number;
  top: number;
  selected: boolean;
  template: string;
  cols: Col[];
  draggable: boolean;
  onMouseDown: (e: React.MouseEvent, row: Row, index: number) => void;
  onDragStart: (e: React.DragEvent, row: Row) => void;
  onContextMenu: (e: React.MouseEvent, row: Row, index: number) => void;
}

const TrackRow = memo(function TrackRow({ row, index, top, selected, template, cols, draggable, onMouseDown, onDragStart, onContextMenu }: RowProps) {
  const t = row.track;
  const cls = ['track-row', index % 2 ? 'odd' : 'even', selected && 'selected', t.missing && 'missing'].filter(Boolean).join(' ');
  return (
    <div
      className={cls}
      role="row"
      aria-selected={selected}
      style={{ transform: `translateY(${top}px)`, gridTemplateColumns: template }}
      draggable={draggable}
      onMouseDown={(e) => onMouseDown(e, row, index)}
      onDragStart={(e) => onDragStart(e, row)}
      onContextMenu={(e) => onContextMenu(e, row, index)}
      title={t.unknown ? `Absent de la base Serato : ${t.path}` : t.missing ? `Fichier introuvable : ${t.path}` : undefined}
    >
      {cols.map((c) => (
        <div key={c.id} role="gridcell" className={`cell ${c.className ?? ''}`}>
          {c.render(row)}
        </div>
      ))}
    </div>
  );
});

export function TrackTable({ rows }: { rows: Row[] }) {
  const view = useLibrary((s) => s.view);
  const crate = useLibrary((s) => s.crates[s.view]);
  const sort = useLibrary((s) => s.sort);
  const selection = useLibrary((s) => s.selection);
  const query = useLibrary((s) => s.query);
  const lib = useLibrary.getState;
  const showMenu = useContextMenu((s) => s.show);

  const bodyRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  const [dropLine, setDropLine] = useState<{ index: number; y: number } | null>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const inCrate = Boolean(crate);
  const cols = useMemo(
    () => COLUMNS.filter((c) => (!c.hideBelow || width >= c.hideBelow) && (c.id !== 'pos' || inCrate)),
    [width, inCrate],
  );
  const template = useMemo(() => cols.map((c) => c.width).join(' '), [cols]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => bodyRef.current,
    estimateSize: () => ROW_H,
    overscan: 24,
  });

  // Revenir en haut quand on change de vue ou de recherche.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [view, query]);

  const canReorder = crate?.kind === 'crate' && sort.column === 'pos' && sort.dir === 1;

  const indexOfKey = useCallback((key: string | null) => (key ? rows.findIndex((r) => r.track.key === key) : -1), [rows]);

  const select = useCallback(
    (e: React.MouseEvent | React.KeyboardEvent, row: Row, index: number) => {
      const { selection: sel, anchor } = lib();
      const key = row.track.key;
      if (e.shiftKey && anchor) {
        const a = indexOfKey(anchor);
        const [from, to] = a < 0 ? [index, index] : a < index ? [a, index] : [index, a];
        const next = new Set(e.metaKey || e.ctrlKey ? sel : []);
        for (let i = from; i <= to; i++) next.add(rows[i].track.key);
        lib().setSelection(next);
      } else if (e.metaKey || e.ctrlKey) {
        const next = new Set(sel);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        lib().setSelection(next, key);
      } else {
        lib().setSelection(new Set([key]), key);
      }
      lib().setFocused(key);
    },
    [rows, indexOfKey, lib],
  );

  const onMouseDown = useCallback(
    (e: React.MouseEvent, row: Row, index: number) => {
      if (e.button !== 0) return;
      bodyRef.current?.focus({ preventScroll: true });
      // Clic simple sur une ligne déjà sélectionnée : on garde la sélection pour pouvoir la glisser.
      if (!e.shiftKey && !e.metaKey && !e.ctrlKey && lib().selection.has(row.track.key)) {
        lib().setFocused(row.track.key);
        const cleanup = () => {
          window.removeEventListener('mouseup', up);
          window.removeEventListener('dragstart', cleanup);
        };
        const up = () => {
          cleanup();
          lib().setSelection(new Set([row.track.key]), row.track.key);
        };
        window.addEventListener('mouseup', up);
        window.addEventListener('dragstart', cleanup);
        return;
      }
      select(e, row, index);
    },
    [select, lib],
  );

  const onDragStart = useCallback(
    (e: React.DragEvent, row: Row) => {
      let sel = lib().selection;
      if (!sel.has(row.track.key)) {
        sel = new Set([row.track.key]);
        lib().setSelection(sel, row.track.key);
      }
      const keys = rows.filter((r) => sel.has(r.track.key)).map((r) => r.track.key);
      e.dataTransfer.setData(DND_TRACKS, JSON.stringify(keys));
      e.dataTransfer.setData('text/plain', rows.filter((r) => sel.has(r.track.key)).map((r) => r.track.path).join('\n'));
      e.dataTransfer.effectAllowed = 'copyMove';
      setDragLabel(e, keys.length === 1 ? `${row.track.artist ? `${row.track.artist} – ` : ''}${row.track.title}` : `${keys.length} morceaux`);
    },
    [rows, lib],
  );

  const removeSelected = useCallback(() => {
    const { selection: sel } = lib();
    if (crate?.kind === 'crate' && sel.size) lib().removeTracks(crate.uid, sel);
  }, [crate, lib]);

  const onContextMenu = useCallback(
    (e: React.MouseEvent, row: Row, index: number) => {
      e.preventDefault();
      if (!lib().selection.has(row.track.key)) select(e, row, index);
      const n = lib().selection.size;
      const items = [];
      if (crate?.kind === 'crate') {
        items.push({ label: `Retirer de « ${crateName(crate)} »${n > 1 ? ` (${n})` : ''}`, shortcut: '⌫', onSelect: removeSelected });
      }
      items.push(
        { label: 'Copier le chemin du fichier', onSelect: () => void navigator.clipboard?.writeText(row.track.path) },
        { label: 'Tout sélectionner', shortcut: '⌘A', onSelect: () => lib().setSelection(new Set(rows.map((r) => r.track.key))) },
      );
      showMenu(e.clientX, e.clientY, items);
    },
    [crate, rows, select, removeSelected, showMenu, lib],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key === 'Backspace' || e.key === 'Delete') && crate?.kind === 'crate') {
      e.preventDefault();
      removeSelected();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      lib().setSelection(new Set(rows.map((r) => r.track.key)));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      const cur = indexOfKey(lib().focused);
      const next = Math.max(0, Math.min(rows.length - 1, cur < 0 ? 0 : cur + (e.key === 'ArrowDown' ? 1 : -1)));
      select(e, rows[next], next);
      virtualizer.scrollToIndex(next, { align: 'auto' });
    }
  };

  // Réordonner les morceaux d'une caisse par glisser-déposer.
  const onDragOver = (e: React.DragEvent) => {
    if (!canReorder || !hasType(e, DND_TRACKS) || !bodyRef.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = bodyRef.current.getBoundingClientRect();
    const y = e.clientY - rect.top + bodyRef.current.scrollTop;
    const vi = Math.max(0, Math.min(rows.length, Math.round(y / ROW_H)));
    const index = vi >= rows.length ? (rows[rows.length - 1]?.pos ?? 0) : rows[vi].pos - 1;
    if (!dropLine || dropLine.index !== index || dropLine.y !== vi * ROW_H) setDropLine({ index, y: vi * ROW_H });
  };
  const onDrop = (e: React.DragEvent) => {
    const line = dropLine;
    setDropLine(null);
    if (!canReorder || !line || !crate) return;
    e.preventDefault();
    const keys = new Set(readDraggedTracks(e));
    lib().reorderTracks(crate.uid, keys, line.index);
  };

  const empty = rows.length === 0;
  const emptyText = query
    ? 'Aucun morceau ne correspond à la recherche.'
    : crate?.kind === 'crate'
      ? 'Caisse vide — glisse des morceaux depuis « Tous » ou une autre caisse.'
      : 'Aucun morceau.';

  return (
    <div className="table" role="grid" aria-rowcount={rows.length}>
      <div className="table-head" role="row" style={{ gridTemplateColumns: template }}>
        {cols.map((c) => {
          const active = sort.column === c.id;
          return (
            <button
              key={c.id}
              role="columnheader"
              aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
              className={`head-cell ${c.className ?? ''}${active ? ' active' : ''}`}
              title={c.title ?? (typeof c.label === 'string' ? `Trier par ${c.label.toLowerCase()}` : undefined)}
              onClick={() => lib().setSort(c.id)}
            >
              <span>{c.label}</span>
              {active && typeof c.label === 'string' && <span className="sort-arrow">{sort.dir === 1 ? '▲' : '▼'}</span>}
            </button>
          );
        })}
      </div>
      <div
        ref={bodyRef}
        className="table-body"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onDragOver={onDragOver}
        onDragLeave={(e) => {
          if (!bodyRef.current?.contains(e.relatedTarget as Node)) setDropLine(null);
        }}
        onDrop={onDrop}
        onDragEnd={() => setDropLine(null)}
      >
        {empty ? (
          <div className="table-empty">{emptyText}</div>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((v) => {
              const row = rows[v.index];
              return (
                <TrackRow
                  key={`${row.track.key}#${row.pos}`}
                  row={row}
                  index={v.index}
                  top={v.start}
                  selected={selection.has(row.track.key)}
                  template={template}
                  cols={cols}
                  draggable
                  onMouseDown={onMouseDown}
                  onDragStart={onDragStart}
                  onContextMenu={onContextMenu}
                />
              );
            })}
            {dropLine && <div className="drop-line" style={{ transform: `translateY(${dropLine.y - 1}px)` }} />}
          </div>
        )}
      </div>
    </div>
  );
}
