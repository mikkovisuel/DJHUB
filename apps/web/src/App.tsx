import { useDeferredValue, useEffect, useMemo } from 'react';
import { ContextMenu } from './components/ContextMenu';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { Toolbar } from './components/Toolbar';
import { TopBar } from './components/TopBar';
import { TrackTable } from './components/TrackTable';
import { Welcome, useImportPickers, useImporter } from './components/Welcome';
import { countPending } from './lib/exporter';
import { buildRows, filterRows, sortRows } from './state/rows';
import { useLibrary } from './state/store';

function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable));
}

function Library() {
  const tracks = useLibrary((s) => s.tracks);
  const byKey = useLibrary((s) => s.byKey);
  const crate = useLibrary((s) => s.crates[s.view]);
  const query = useDeferredValue(useLibrary((s) => s.query));
  const sort = useLibrary((s) => s.sort);
  const warnings = useLibrary((s) => s.warnings);
  const notify = useLibrary((s) => s.notify);

  const base = useMemo(() => buildRows(tracks, byKey, crate ?? null), [tracks, byKey, crate]);
  const filtered = useMemo(() => filterRows(base, query), [base, query]);
  const rows = useMemo(
    () => (sort.column === 'pos' && sort.dir === 1 ? filtered : sortRows(filtered, sort.column, sort.dir)),
    [filtered, sort],
  );

  const { run, error } = useImporter();
  const pickers = useImportPickers(run);

  useEffect(() => {
    if (warnings.length) notify(warnings.slice(0, 3).join(' · '), 'error');
  }, [warnings, notify]);
  useEffect(() => {
    if (error) notify(error, 'error');
  }, [error, notify]);

  const onImport = () => {
    const s = useLibrary.getState();
    const pending = countPending(s.crates, s.originFiles);
    if (pending && !window.confirm(`${pending} changement(s) non exporté(s) seront perdus. Importer une autre bibliothèque ?`)) return;
    pickers.pickFolder();
  };

  return (
    <div className="app">
      {pickers.inputs}
      <TopBar onImport={onImport} />
      <div className="main">
        <Sidebar />
        <section className="content">
          <Toolbar />
          <TrackTable rows={rows} />
        </section>
      </div>
      <StatusBar rows={rows} />
    </div>
  );
}

function Notice() {
  const notice = useLibrary((s) => s.notice);
  if (!notice) return null;
  return (
    <div className={`notice ${notice.kind}`} role="status" onClick={() => useLibrary.setState({ notice: null })}>
      {notice.text}
    </div>
  );
}

export function App() {
  const status = useLibrary((s) => s.status);

  useEffect(() => {
    void useLibrary.getState().boot();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      e.preventDefault();
      if (e.shiftKey) useLibrary.getState().redo();
      else useLibrary.getState().undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      {status === 'ready' ? <Library /> : status === 'empty' ? <Welcome /> : <div className="splash">Chargement de la bibliothèque…</div>}
      <ContextMenu />
      <Notice />
    </>
  );
}
