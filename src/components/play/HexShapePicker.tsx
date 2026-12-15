'use client';
/**
 * Seletor interativo de formato sub-hexagonal (spec 045 FR-004; DEC-108).
 * Permite montar qualquer uma das 63 combinações de 6 setores (piso) ou 6 faces (parede),
 * com presets rápidos (Inteiro, Metade, 1 Face, Canto, Corredor) e rotação de 60°.
 */
import { RotateCw } from 'lucide-react';
import { FULL_MASK, popcount6, rotateMask, SHAPE_PRESETS, type ModularKind, type ShapeQuote } from '@/lib/game-client/build-view';

const VERTS: readonly [number, number][] = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i;
  return [50 + 38 * Math.cos(a), 50 + 38 * Math.sin(a)];
});

const EDGE_NAMES = ['SE', 'S', 'SO', 'NO', 'N', 'NE'] as const;

const PRESETS: readonly { label: string; mask: number }[] = [
  { label: 'Inteiro', mask: SHAPE_PRESETS.FULL },
  { label: 'Metade', mask: SHAPE_PRESETS.HALF },
  { label: '1 Face', mask: SHAPE_PRESETS.SINGLE },
  { label: 'Canto', mask: SHAPE_PRESETS.CORNER },
  { label: 'Corredor', mask: SHAPE_PRESETS.CORRIDOR },
];

export interface HexShapePickerProps {
  kind: ModularKind;
  mask: number;
  currentMask: number;
  onChange(mask: number): void;
  onConfirm(mask: number): void;
  /** Desmontar a parte já construída que está no formato escolhido (spec 049 FR-002); sem ele, o botão não aparece. */
  onDismantle?(mask: number): void;
  /** Custo, tempo e motivo de bloqueio do formato escolhido (spec 050 FR-003); sem ele, só a contagem. */
  quote?(mask: number): ShapeQuote;
}

function ShapeSvg({ kind, mask, currentMask, onToggle }: { kind: ModularKind; mask: number; currentMask: number; onToggle(i: number): void }) {
  return (
    <svg viewBox="0 0 100 100" className="h-20 w-20 shrink-0 select-none" aria-label="Formato no hexágono">
      <polygon points={VERTS.map((v) => v.join(',')).join(' ')} fill="#231e19" stroke="#574a3a" strokeWidth={1.5} />
      {VERTS.map((v1, i) => {
        const v2 = VERTS[(i + 1) % 6]!;
        const bit = 1 << i;
        const active = (mask & bit) !== 0;
        const built = (currentMask & bit) !== 0;
        if (kind === 'floor') {
          return (
            <polygon
              key={i}
              role="button"
              aria-label={`Setor ${EDGE_NAMES[i]}`}
              aria-pressed={active}
              points={`50,50 ${v1[0]},${v1[1]} ${v2[0]},${v2[1]}`}
              fill={built ? '#926c3b' : active ? '#d97706' : '#2e2720'}
              fillOpacity={built ? 0.65 : active ? 0.85 : 0.4}
              stroke="#574a3a"
              strokeWidth={1}
              className="cursor-pointer hover:fill-amber-400"
              onClick={() => onToggle(i)}
            />
          );
        }
        return (
          <line
            key={i}
            role="button"
            aria-label={`Face ${EDGE_NAMES[i]}`}
            aria-pressed={active}
            x1={v1[0]}
            y1={v1[1]}
            x2={v2[0]}
            y2={v2[1]}
            stroke={kind === 'gate' ? (built ? '#4d7a8c' : active ? '#38bdf8' : '#4a3f33') : built ? '#926c3b' : active ? '#f59e0b' : '#4a3f33'}
            strokeDasharray={kind === 'gate' && (active || built) ? '10 5' : undefined}
            strokeWidth={active || built ? 7 : 4}
            strokeLinecap="round"
            className="cursor-pointer hover:stroke-amber-300"
            onClick={() => onToggle(i)}
          />
        );
      })}
    </svg>
  );
}

function ShapePresets({ mask, onChange }: { mask: number; onChange(mask: number): void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {PRESETS.map((p) => (
        <button
          key={p.label}
          type="button"
          onClick={() => onChange(p.mask)}
          className={`rounded px-1.5 py-0.5 text-[10px] ${mask === p.mask ? 'bg-amber-500 font-semibold text-stone-950' : 'bg-stone-800 text-amber-100/80 hover:bg-stone-700'}`}
        >
          {p.label}
        </button>
      ))}
      <button
        type="button"
        aria-label="Girar formato"
        onClick={() => onChange(rotateMask(mask, 1))}
        className="inline-flex items-center gap-0.5 rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-amber-100/80 hover:bg-stone-700"
      >
        <RotateCw className="h-2.5 w-2.5" aria-hidden="true" /> 60°
      </button>
    </div>
  );
}

function DismantleButton({ kind, removable, onDismantle }: { kind: ModularKind; removable: number; onDismantle(mask: number): void }) {
  const n = popcount6(removable);
  const unit = kind === 'floor' ? (n === 1 ? 'setor' : 'setores') : n === 1 ? 'face' : 'faces';
  return (
    <button
      type="button"
      disabled={n === 0}
      onClick={() => onDismantle(removable)}
      className="rounded border border-amber-500/40 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/10 disabled:opacity-40"
    >
      {n === 0 ? 'Desmontar' : `Desmontar ${n} ${unit}`}
    </button>
  );
}

export function HexShapePicker(props: HexShapePickerProps) {
  const { kind, mask, currentMask, onChange, onConfirm, onDismantle, quote } = props;
  const toggleBit = (i: number) => {
    const next = mask ^ (1 << i);
    if (next > 0) onChange(next);
  };
  const added = popcount6(mask & ~currentMask);
  const total = popcount6(mask);
  const cost = added > 0 ? quote?.(mask & FULL_MASK) : undefined;

  return (
    <div data-testid="hex-shape-picker" className="my-1 rounded-lg border border-amber-500/30 bg-black/30 p-2 text-xs">
      <div className="flex items-center gap-2">
        <ShapeSvg kind={kind} mask={mask} currentMask={currentMask} onToggle={toggleBit} />
        <div className="flex flex-1 flex-col gap-1">
          <ShapePresets mask={mask} onChange={onChange} />
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-amber-200/70">
              {total}/6 {kind === 'floor' ? 'setores' : 'faces'} {added < total ? `(+${added} novos)` : ''}
            </span>
            {onDismantle ? <DismantleButton kind={kind} removable={mask & currentMask & FULL_MASK} onDismantle={onDismantle} /> : null}
            <button
              type="button"
              disabled={added === 0 || Boolean(cost?.hint)}
              onClick={() => onConfirm(mask & FULL_MASK)}
              className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-stone-950 hover:bg-amber-400 disabled:opacity-40"
            >
              Construir
            </button>
          </div>
          {cost ? <ShapeCost cost={cost} /> : null}
        </div>
      </div>
    </div>
  );
}

function ShapeCost({ cost }: { cost: ShapeQuote }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
      <span className="text-amber-100/80">{`${cost.materials} · ${cost.time}`}</span>
      {cost.hint ? <span role="status" className="text-rose-300">{cost.hint}</span> : null}
    </div>
  );
}
