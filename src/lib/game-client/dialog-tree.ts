/**
 * A árvore do diálogo para o editor (spec 082): as falas na ordem em que a conversa as alcança, com a profundidade
 * (o recuo na tela) e quem leva até cada uma. Cada fala aparece uma vez; uma resposta que volta a uma fala já
 * mostrada vira um atalho "volta para". As que nenhuma resposta alcança ficam no fim, soltas.
 */
import type { DialogDefData, DialogNodeData } from './protocol';

export interface TreeRow {
  readonly node: DialogNodeData;
  readonly depth: number;
  /** Fora da árvore: nenhuma resposta leva até ela. */
  readonly loose: boolean;
}

export function treeOrder(def: Pick<DialogDefData, 'root' | 'nodes'>): TreeRow[] {
  const byId = new Map(def.nodes.map((n) => [n.id, n]));
  const rows: TreeRow[] = [];
  const seen = new Set<string>();
  const visit = (id: string, depth: number) => {
    const node = byId.get(id);
    if (!node || seen.has(id)) return;
    seen.add(id);
    rows.push({ node, depth, loose: false });
    for (const o of node.options) for (const next of [o.next, o.failNext]) if (next !== undefined) visit(next, depth + 1);
  };
  visit(def.root, 0);
  for (const node of def.nodes) if (!seen.has(node.id)) rows.push({ node, depth: 0, loose: true });
  return rows;
}

/** Um id de fala novo, que ainda não existe. */
export function freshNodeId(nodes: readonly DialogNodeData[]): string {
  for (let i = nodes.length + 1; ; i++) if (!nodes.some((n) => n.id === `fala-${i}`)) return `fala-${i}`;
}

/** O diálogo novo: uma fala, uma resposta que encerra. */
export const EMPTY_DIALOG: DialogDefData = { id: '', merchantId: '', title: '', active: true, root: 'inicio', nodes: [{ id: 'inicio', text: '', options: [{ text: 'Até logo.' }] }] };
