import { useRef, useState } from 'react';
import { type ImportedFile, fromDataTransfer, fromFileList, importFiles } from '../lib/importer';
import { useLibrary } from '../state/store';
import { CrateIcon, Logo, SmartCrateIcon } from './Icons';

export function useImporter() {
  const load = useLibrary((s) => s.load);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (files: ImportedFile[], label: string) => {
    if (!files.length) {
      setError('Aucun fichier Serato trouvé. Choisis le dossier _Serato_ (il contient « database V2 », Subcrates et SmartCrates).');
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await importFiles(files);
      if (!result.tracks.length && !Object.keys(result.crates).length) {
        setError(result.warnings.join('\n') || 'Rien à importer.');
        return false;
      }
      load(result, label);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

/** Sélecteurs de fichiers cachés (dossier _Serato_ ou fichiers isolés). */
export function useImportPickers(run: ReturnType<typeof useImporter>['run']) {
  const folder = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const inputs = (
    <>
      <input
        ref={folder}
        type="file"
        hidden
        // @ts-expect-error attribut non standard mais supporté par Chrome, Safari et Firefox
        webkitdirectory=""
        onChange={(e) => {
          if (e.target.files) void run(fromFileList(e.target.files), 'Dossier _Serato_');
          e.target.value = '';
        }}
      />
      <input
        ref={files}
        type="file"
        hidden
        multiple
        onChange={(e) => {
          if (e.target.files) void run(fromFileList(e.target.files), 'Fichiers importés');
          e.target.value = '';
        }}
      />
    </>
  );
  return { pickFolder: () => folder.current?.click(), pickFiles: () => files.current?.click(), inputs };
}

export function Welcome() {
  const { busy, error, run } = useImporter();
  const [over, setOver] = useState(false);
  const bootError = useLibrary((s) => s.error);
  const pickers = useImportPickers(run);

  return (
    <div
      className={`welcome${over ? ' over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setOver(false);
        void run(await fromDataTransfer(e.dataTransfer), 'Glisser-déposer');
      }}
    >
      {pickers.inputs}
      <div className="welcome-card">
        <Logo />
        <h1>Ta bibliothèque Serato, partout.</h1>
        <p className="lead">
          Importe ton dossier <code>_Serato_</code> pour parcourir tous tes morceaux, créer des caisses et les réorganiser. Les
          modifications s’exportent en fichiers Serato prêts à l’emploi.
        </p>
        <div className="welcome-actions">
          <button className="btn primary big" disabled={busy} onClick={pickers.pickFolder}>
            {busy ? 'Lecture en cours…' : 'Choisir le dossier _Serato_'}
          </button>
          <button className="btn big" disabled={busy} onClick={pickers.pickFiles}>
            Choisir des fichiers
          </button>
        </div>
        <div className="dropzone">ou glisse le dossier <code>_Serato_</code> ici</div>
        {(error || bootError) && <pre className="welcome-error">{error || bootError}</pre>}
        <ul className="welcome-help">
          <li>
            <strong>Où le trouver ?</strong> Sur Mac : dans le Finder, <kbd>⌘</kbd>
            <kbd>⇧</kbd>
            <kbd>G</kbd> puis <code>~/Music/_Serato_</code>.
          </li>
          <li>
            <CrateIcon /> <code>Subcrates</code> = tes caisses · <SmartCrateIcon /> <code>SmartCrates</code> = caisses intelligentes ·{' '}
            <code>database V2</code> = les morceaux.
          </li>
          <li>
            <strong>Confidentialité :</strong> en mode local, rien n’est envoyé sur Internet — la lecture se fait dans ton navigateur.
          </li>
        </ul>
      </div>
    </div>
  );
}
