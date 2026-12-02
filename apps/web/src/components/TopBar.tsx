import { CAMELOT_COLORS } from '@djhub/serato';
import { useMemo } from 'react';
import { buildZip, countPending, download, planExport } from '../lib/exporter';
import { formatBpm, formatLength } from '../lib/format';
import { useLibrary } from '../state/store';
import { Logo, RedoIcon, UndoIcon } from './Icons';

/** En-tête façon « platine » : affiche le morceau sélectionné. */
function Deck() {
  const focused = useLibrary((s) => (s.focused ? s.byKey.get(s.focused) : undefined));
  if (!focused) {
    return (
      <div className="deck empty">
        <div className="deck-title">Aucun morceau sélectionné</div>
        <div className="deck-artist">Clique un morceau pour voir ses infos</div>
      </div>
    );
  }
  const k = focused.camelot;
  return (
    <div className="deck">
      <div className="deck-main">
        <div className="deck-title" title={focused.title}>{focused.title}</div>
        <div className="deck-artist" title={focused.artist}>{focused.artist || '—'}</div>
      </div>
      <div className="deck-meta">
        <div className="deck-key" style={{ color: k ? CAMELOT_COLORS[k.number] : undefined }}>{k?.code ?? focused.keyRaw}</div>
        <div className="deck-label">{focused.genre || ' '}</div>
      </div>
      <div className="deck-meta right">
        <div className="deck-bpm">{formatBpm(focused.bpm)}</div>
        <div className="deck-label">{formatLength(focused.length)}</div>
      </div>
    </div>
  );
}

export function TopBar({ onImport }: { onImport: () => void }) {
  const crates = useLibrary((s) => s.crates);
  const originFiles = useLibrary((s) => s.originFiles);
  const imported = useLibrary((s) => s.imported);
  const canUndo = useLibrary((s) => s.past.length > 0);
  const canRedo = useLibrary((s) => s.future.length > 0);
  const lib = useLibrary.getState;

  const pending = useMemo(() => countPending(crates, originFiles), [crates, originFiles]);

  const doExport = () => {
    const plan = planExport(crates, originFiles, imported);
    const { bytes, name } = buildZip(plan);
    download(bytes, name);
    lib().markExported();
    lib().notify(`Export prêt : ${name}. Suis les étapes du fichier LISEZMOI.txt (Serato fermé).`);
  };

  return (
    <header className="topbar">
      <Deck />
      <div className="topbar-center">
        <Logo />
      </div>
      <div className="topbar-actions">
        <button className="icon-btn" title="Annuler (⌘Z)" disabled={!canUndo} onClick={() => lib().undo()}>
          <UndoIcon />
        </button>
        <button className="icon-btn" title="Rétablir (⇧⌘Z)" disabled={!canRedo} onClick={() => lib().redo()}>
          <RedoIcon />
        </button>
        <button className="btn" onClick={onImport} title="Recharger une bibliothèque Serato">
          Importer
        </button>
        <button
          className="btn primary"
          onClick={doExport}
          title={pending ? `${pending} changement(s) à appliquer dans Serato` : 'Exporter les caisses'}
        >
          Exporter vers Serato
          {pending > 0 && <span className="badge">{pending}</span>}
        </button>
      </div>
    </header>
  );
}
