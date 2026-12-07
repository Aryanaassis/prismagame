import type { ReactNode } from 'react';

/** Nonce de CSP muda a cada requisição: a página não pode ser pré-gerada (senão o nonce do HTML não bate). */
export const dynamic = 'force-dynamic';

export default function PlayLayout({ children }: { children: ReactNode }) {
  return children;
}
