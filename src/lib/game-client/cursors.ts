/**
 * Cursores que dizem o que o clique faz (spec 074 FR-001): pezinhos no chão livre, espada na criatura, barco no barco.
 * Os traços são do Lucide (ISC), a mesma família dos ícones da tela, com contorno escuro para ler em qualquer bioma.
 */
export type CursorKind = 'walk' | 'run' | 'sail' | 'board' | 'attack' | 'chop' | 'mine' | 'harvest' | 'fish' | 'open' | 'craft' | 'trade' | 'explore' | 'climb' | 'enter' | 'talk' | 'wait' | 'blocked';

const p = (...d: string[]) => d.map((x) => `<path d="${x}"/>`).join('');

const GLYPH: Readonly<Record<CursorKind, string>> = {
  walk: p('M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z', 'M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z', 'M16 17h4', 'M4 13h4'),
  run: p('M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z'),
  sail: p('M22 18H2a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4Z', 'M21 14 10 2 3 14h18Z', 'M10 2v16'),
  board: p('M12 22V8', 'M5 12H2a10 10 0 0 0 20 0h-3') + '<circle cx="12" cy="5" r="3"/>',
  attack: p('M14.5 17.5 3 6V3h3l11.5 11.5', 'M13 19l6-6', 'M16 16l4 4', 'M19 21l2-2'),
  chop: p('m14 12-8.5 8.5a2.12 2.12 0 1 1-3-3L11 9', 'M15 13 9 7l4-4 6 6h3a8 8 0 0 1-7 7z'),
  mine: p('M14.531 12.469 6.619 20.38a1 1 0 1 1-3-3l7.912-7.912', 'M15.686 4.314A12.5 12.5 0 0 0 5.461 2.958 1 1 0 0 0 5.58 4.71a22 22 0 0 1 6.318 3.393', 'M17.7 3.7a1 1 0 0 0-1.4 0l-4.6 4.6a1 1 0 0 0 0 1.4l2.6 2.6a1 1 0 0 0 1.4 0l4.6-4.6a1 1 0 0 0 0-1.4z', 'M19.686 8.314a12.501 12.501 0 0 1 1.356 10.225 1 1 0 0 1-1.751-.119 22 22 0 0 0-3.393-6.319'),
  harvest: p('M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2', 'M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2', 'M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8', 'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'),
  fish: p('M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z', 'M18 12v.5', 'M16 17.93a9.77 9.77 0 0 1 0-11.86', 'M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33'),
  open: p('M12 22v-9', 'M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.655 1.655 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z', 'M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13', 'M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.636 1.636 0 0 0 1.63 0z'),
  craft: p('m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9', 'm18 15 4-4', 'm21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5'),
  trade: '<circle cx="8" cy="8" r="6"/>' + p('M18.09 10.37A6 6 0 1 1 10.34 18', 'M7 6h1v4', 'm16.71 13.88.7.71-2.82 2.82'),
  explore: p('M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z', 'M20 3v4', 'M22 5h-4'),
  climb: p('m3 16 4 4 4-4', 'M7 20V4', 'm21 8-4-4-4 4', 'M17 4v16'),
  enter: p('M13 4h3a2 2 0 0 1 2 2v14', 'M2 20h3', 'M13 20h9', 'M10 12v.01', 'M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z'),
  talk: p('M7.9 20A9 9 0 1 0 4 16.1L2 22Z'),
  wait: p('M5 22h14', 'M5 2h14', 'M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22', 'M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2'),
  blocked: '<circle cx="12" cy="12" r="10"/>' + p('m4.9 4.9 14.2 14.2'),
};

const COLOR: Readonly<Partial<Record<CursorKind, string>>> = { attack: '#ff8a7a', run: '#6ee7b7', sail: '#a5d8ff', board: '#a5d8ff', fish: '#a5d8ff', trade: '#ffd76b', explore: '#b7e9ff', blocked: '#ff8a7a', wait: '#cbbfa8' };

/** Só o desenho, para quem não usa CSS (o rótulo ao lado do ponteiro). */
export function cursorSvg(kind: CursorKind, size = 30): string {
  const glyph = GLYPH[kind];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-1.5 -1.5 27 27" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#14100c" stroke-width="5">${glyph}</g><g stroke="${COLOR[kind] ?? '#fff6dc'}" stroke-width="2">${glyph}</g></svg>`;
}

const cache = new Map<CursorKind, string>();

/** O valor de `cursor` do CSS: o ponto ativo é o centro do desenho. */
export function cursorCss(kind: CursorKind): string {
  let css = cache.get(kind);
  if (!css) {
    const fallback = kind === 'blocked' ? 'not-allowed' : kind === 'wait' ? 'wait' : 'pointer';
    css = `url("data:image/svg+xml,${encodeURIComponent(cursorSvg(kind))}") 15 15, ${fallback}`;
    cache.set(kind, css);
  }
  return css;
}
