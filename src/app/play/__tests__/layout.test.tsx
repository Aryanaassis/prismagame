import { render, screen } from '@testing-library/react';
import PlayLayout, { dynamic } from '../layout';

it('layout do /play é dinâmico (nonce de CSP por requisição) e só repassa o conteúdo', () => {
  expect(dynamic).toBe('force-dynamic');
  render(<PlayLayout><p>conteúdo</p></PlayLayout>);
  expect(screen.getByText('conteúdo')).toBeInTheDocument();
});
