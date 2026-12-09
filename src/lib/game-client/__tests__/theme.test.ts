import { readFileSync } from 'fs';
import { join } from 'path';
import { contrastRatio } from '../biomes';
import { MANIFESTO_PALETTE, hslToHex } from '../theme';

/** Lê os tokens HSL do bloco `.dark` do globals.css (o tema ativo: `<html class="dark">`). */
function darkTokens(): Record<string, string> {
  const css = readFileSync(join(process.cwd(), 'src', 'app', 'globals.css'), 'utf8');
  const block = /\.dark\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const tokens: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) tokens[m[1] as string] = hslToHex((m[2] as string).replace(/\/\*.*\*\//, '').trim());
  return tokens;
}

describe('hslToHex', () => {
  it('converte o formato dos tokens ("H S% L%") para #rrggbb', () => {
    expect(hslToHex('0 0% 0%')).toBe('#000000');
    expect(hslToHex('0 0% 100%')).toBe('#ffffff');
    expect(hslToHex('0 100% 50%')).toBe('#ff0000');
    expect(hslToHex('120 100% 25%')).toBe('#008000');
    // os seis setores do círculo de matiz
    expect(hslToHex('60 100% 50%')).toBe('#ffff00');
    expect(hslToHex('180 100% 50%')).toBe('#00ffff');
    expect(hslToHex('240 100% 50%')).toBe('#0000ff');
    expect(hslToHex('300 100% 50%')).toBe('#ff00ff');
    expect(hslToHex('34.3 100% 62.9%')).toBe('#ffae42');
    expect(hslToHex('')).toBe('#000000');
  });
});

describe('tema do Cap. III 1.2 (DEC-52)', () => {
  const t = darkTokens();

  it('os tokens do tema escuro são exatamente a paleta do Manifesto', () => {
    expect(t.background).toBe(MANIFESTO_PALETTE.background);
    expect(t.card).toBe(MANIFESTO_PALETTE.panel);
    expect(t.popover).toBe(MANIFESTO_PALETTE.panel);
    expect(t.foreground).toBe(MANIFESTO_PALETTE.text);
    expect(t['muted-foreground']).toBe(MANIFESTO_PALETTE.textSecondary);
    expect(t.accent).toBe(MANIFESTO_PALETTE.accent);
    expect(t.primary).toBe(MANIFESTO_PALETTE.accent);
    expect(t.ring).toBe(MANIFESTO_PALETTE.accent);
  });

  it('texto passa 4,5:1 sobre o fundo e sobre o painel (WCAG 1.4.3)', () => {
    for (const fg of [t.foreground, t['muted-foreground']]) {
      for (const bg of [t.background, t.card]) expect(contrastRatio(fg as string, bg as string)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('texto do botão primário passa 4,5:1 sobre o âmbar', () => {
    expect(contrastRatio(t['primary-foreground'] as string, t.primary as string)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t['accent-foreground'] as string, t.accent as string)).toBeGreaterThanOrEqual(4.5);
  });

  it('o destaque passa 3:1 sobre o fundo e o painel (WCAG 1.4.11)', () => {
    for (const bg of [t.background, t.card]) expect(contrastRatio(t.accent as string, bg as string)).toBeGreaterThanOrEqual(3);
  });
});
