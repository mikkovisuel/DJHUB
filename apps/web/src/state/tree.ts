import { type CrateNode, type Crates, compareNames } from '../lib/model';

export interface TreeNode {
  /** Identifiant d'affichage (chemin + type). */
  id: string;
  /** Clé d'expansion (chemin seul). */
  path: string;
  segments: string[];
  name: string;
  /** null = dossier virtuel (parent sans fichier .crate). */
  crate: CrateNode | null;
  children: TreeNode[];
}

const join = (s: readonly string[]) => s.join('%%');

export function buildTree(crates: Crates): TreeNode[] {
  const roots: TreeNode[] = [];
  const regular = new Map<string, TreeNode>();
  const smart = new Map<string, TreeNode>();
  const virtual = new Map<string, TreeNode>();

  for (const c of Object.values(crates)) {
    const path = join(c.segments);
    const node: TreeNode = {
      id: c.kind === 'smart' ? `${path}\u0000smart` : path,
      path,
      segments: c.segments,
      name: c.segments[c.segments.length - 1],
      crate: c,
      children: [],
    };
    (c.kind === 'smart' ? smart : regular).set(path, node);
  }

  const parentOf = (segments: string[]): TreeNode[] => {
    if (segments.length <= 1) return roots;
    const ps = segments.slice(0, -1);
    const p = join(ps);
    const existing = regular.get(p) ?? smart.get(p) ?? virtual.get(p);
    if (existing) return existing.children;
    const v: TreeNode = { id: `${p}\u0000virtual`, path: p, segments: ps, name: ps[ps.length - 1], crate: null, children: [] };
    virtual.set(p, v);
    parentOf(ps).push(v);
    return v.children;
  };

  for (const n of [...regular.values(), ...smart.values()]) parentOf(n.segments).push(n);

  const rank = (n: TreeNode) => (n.crate?.kind === 'smart' ? 1 : 0);
  const sortRec = (list: TreeNode[]) => {
    list.sort((a, b) => rank(a) - rank(b) || compareNames(a.name, b.name));
    for (const n of list) sortRec(n.children);
  };
  sortRec(roots);
  return roots;
}

/** Liste aplatie des nœuds visibles (pour le rendu et la navigation clavier). */
export function flattenVisible(roots: TreeNode[], expanded: Record<string, boolean>, filter = ''): Array<{ node: TreeNode; depth: number }> {
  const out: Array<{ node: TreeNode; depth: number }> = [];
  const f = filter.trim().toUpperCase();
  const matches = (n: TreeNode): boolean => n.name.toUpperCase().includes(f) || n.children.some(matches);
  const walk = (list: TreeNode[], depth: number) => {
    for (const n of list) {
      if (f && !matches(n)) continue;
      out.push({ node: n, depth });
      if (n.children.length && (f || expanded[n.path])) walk(n.children, depth + 1);
    }
  };
  walk(roots, 0);
  return out;
}
