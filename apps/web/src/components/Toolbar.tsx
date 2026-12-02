import { describeRule } from '@djhub/serato';
import { useEffect, useRef } from 'react';
import { ALL, useLibrary } from '../state/store';
import { SearchIcon } from './Icons';

export function Toolbar() {
  const crate = useLibrary((s) => s.crates[s.view]);
  const view = useLibrary((s) => s.view);
  const query = useLibrary((s) => s.query);
  const setQuery = useLibrary((s) => s.setQuery);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const crumbs = view === ALL || !crate ? ['Tous'] : crate.segments;
  const rules = crate?.smart?.rules ?? [];

  return (
    <div className="toolbar">
      <div className="toolbar-left">
        <div className="crumbs" title={crumbs.join(' › ')}>
          {crumbs.map((c, i) => (
            <span key={i} className={i === crumbs.length - 1 ? 'crumb last' : 'crumb'}>
              {c}
            </span>
          ))}
        </div>
        {crate?.kind === 'smart' && (
          <div className="rules" title="Caisse intelligente : règles définies dans Serato (lecture seule)">
            <span className="rules-label">{crate.smart?.matchAll ? 'Toutes les règles' : 'Au moins une règle'}</span>
            {rules.map((r, i) => (
              <span key={i} className="rule-chip">{describeRule(r)}</span>
            ))}
          </div>
        )}
      </div>
      <div className="search">
        <span className="search-scope">TOUT</span>
        <SearchIcon className="search-icon" />
        <input
          ref={input}
          type="search"
          placeholder="Rechercher titre, artiste, genre, clé…"
          aria-label="Rechercher"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
        />
        {query && (
          <button className="search-clear" title="Effacer" onClick={() => setQuery('')}>
            ×
          </button>
        )}
      </div>
    </div>
  );
}
