import { formatSize, formatTotalDuration, plural } from '../lib/format';
import type { Row } from '../state/rows';
import { summarize } from '../state/rows';
import { useLibrary } from '../state/store';

export function StatusBar({ rows }: { rows: Row[] }) {
  const sourceLabel = useLibrary((s) => s.sourceLabel);
  const selection = useLibrary((s) => s.selection);
  const dirty = useLibrary((s) => Object.values(s.crates).filter((c) => c.dirty).length);
  const { count, seconds, bytes } = summarize(rows);
  const selected = rows.filter((r) => selection.has(r.track.key)).length;

  return (
    <footer className="statusbar">
      <span className="mode-badge" title="Les données restent dans ce navigateur. Le mode cloud (Google Drive) arrive en phase 2.">
        Local
      </span>
      <span>
        {plural(count, 'chanson', 'chansons')}, {formatTotalDuration(seconds)}, {formatSize(bytes)}
        {selected > 1 && <span className="dim"> · {selected} sélectionnées</span>}
      </span>
      <span className="statusbar-right">
        {dirty > 0 ? (
          <span className="pending">● {plural(dirty, 'caisse modifiée', 'caisses modifiées')} — pense à exporter</span>
        ) : (
          <span className="dim">Enregistré dans ce navigateur</span>
        )}
        {sourceLabel && <span className="dim"> · {sourceLabel}</span>}
      </span>
    </footer>
  );
}
