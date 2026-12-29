/** Organização das animações e pré-visualização das quatro direções. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { addAnim, clipFrames, copyDirection, deleteAnim, DIR_NAMES, DIRS, duplicateAnim, hasArt, moveAnim, renameAnim } from '../core/anims';
import { renderLayers } from '../character/render';
import { specWarnings } from '../character/create';
import { ANIM_TYPES } from '../character/spec';
import { frameAt } from '../core/anims';
import { composite, type Buf } from '../core/raster';
import type { Dir, Project } from '../core/types';
import { ask } from './confirm';
import { Modal } from './dialogs';
import { Icon } from './Icon';

interface ManageProps {
  project: Project;
  change: (p: Project) => void;
  goClip: (anim: number, dir: Dir) => void;
  notify: (m: string) => void;
  onClose: () => void;
}

export function AnimationsDialog({ project: p, change, goClip, notify, onClose }: ManageProps) {
  const others = DIRS.filter((d) => d !== p.dir && hasArt(p, p.anim, d));
  const opposite: Record<Dir, Dir> = { N: 'S', S: 'N', L: 'O', O: 'L' };
  const [from, setFrom] = useState<Dir | ''>('');
  const source = from && others.includes(from) ? from : others.includes(opposite[p.dir]) ? opposite[p.dir] : others[0];
  const [flip, setFlip] = useState<boolean | null>(null);
  const mirrored = flip ?? (!!source && source === opposite[p.dir] && (p.dir === 'L' || p.dir === 'O'));

  const apply = (next: Project, fail: string) => (next === p ? notify(fail) : change(next));

  return (
    <Modal title="Animações" onClose={onClose}>
      <ul className="anim-list">
        {p.anims.map((a, i) => (
          <li key={a.id} className={i === p.anim ? 'active' : ''}>
            <div className="row">
              <input key={a.name} defaultValue={a.name} aria-label={`Nome da animação ${i + 1}`} maxLength={40}
                onBlur={(e) => { const next = renameAnim(p, i, e.target.value); if (next !== p) change(next); else e.target.value = a.name; }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
              <button onClick={() => { goClip(i, p.dir); onClose(); }}>Editar</button>
            </div>
            {p.character && <AnimRules project={p} index={i} change={change} />}
            <div className="row">
              <span className="muted grow">{DIRS.filter((d) => hasArt(p, i, d)).join(' ') || 'sem desenho'}</span>
              <button aria-label={`Subir ${a.name}`} disabled={i === 0} onClick={() => change(moveAnim(p, i, -1))}>↑</button>
              <button aria-label={`Descer ${a.name}`} disabled={i === p.anims.length - 1} onClick={() => change(moveAnim(p, i, 1))}>↓</button>
              <button aria-label={`Duplicar ${a.name}`} onClick={() => apply(duplicateAnim(p, i), 'Limite de animações ou quadros atingido.')}><Icon name="copy" /></button>
              <button aria-label={`Excluir ${a.name}`} disabled={p.anims.length === 1} onClick={async () => {
                if (await ask(`Excluir a animação "${a.name}" e suas quatro direções?`)) change(deleteAnim(p, i));
              }}><Icon name="clear" /></button>
            </div>
          </li>
        ))}
      </ul>
      <button className="primary" onClick={() => apply(addAnim(p), 'Limite de animações ou quadros atingido.')}>Nova animação</button>

      <h3>Aproveitar outra direção em {DIR_NAMES[p.dir]}</h3>
      {!source ? <p className="muted">Desenhe outra direção desta animação para poder copiá-la.</p> : (
        <>
          <label className="field">Copiar de
            <select aria-label="Copiar de" value={source} onChange={(e) => { setFrom(e.target.value as Dir); setFlip(null); }}>
              {others.map((d) => <option key={d} value={d}>{DIR_NAMES[d]}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={mirrored} onChange={(e) => setFlip(e.target.checked)} /> Espelhar na horizontal</label>
          <button onClick={async () => {
            if (hasArt(p, p.anim, p.dir) && !(await ask(`Substituir os quadros de ${DIR_NAMES[p.dir]}?`, 'Substituir'))) return;
            apply(copyDirection(p, source, mirrored), 'Não há espaço para esses quadros.');
            onClose();
          }}>Copiar quadros</button>
        </>
      )}
    </Modal>
  );
}

interface PreviewProps {
  project: Project;
  goClip: (anim: number, dir: Dir) => void;
  onClose: () => void;
}

function Tile({ width, height, image, label }: { width: number; height: number; image: Buf; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    ref.current!.getContext('2d')!.putImageData(new ImageData(image as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  }, [image, width, height]);
  return <canvas ref={ref} width={width} height={height} aria-label={label} />;
}

export function PreviewDialog({ project: p, goClip, onClose }: PreviewProps) {
  const [anim, setAnim] = useState(p.anim);
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const fps = anim === p.anim ? p.fps : p.anims[anim].fps;
  const loop = anim === p.anim ? p.loop : p.anims[anim].loop;

  const clips = useMemo(() => DIRS.map((dir) => ({
    dir,
    drawn: hasArt(p, anim, dir),
    images: (clipFrames(p, anim, dir).length ? clipFrames(p, anim, dir) : [{ id: '', cels: {} as Record<string, Buf> }]).map((f) =>
      composite(renderLayers(p, p.layers.map((l) => ({ ...l, data: f.cels[l.id] ?? new Uint8ClampedArray(p.width * p.height * 4) })), dir), p.width, p.height)),
  })), [p, anim]);
  const longest = Math.max(...clips.map((c) => c.images.length));
  const ended = !loop && tick >= longest - 1;

  useEffect(() => {
    if (!running || ended) return;
    const t = setInterval(() => setTick((v) => v + 1), 1000 / fps);
    return () => clearInterval(t);
  }, [running, ended, fps]);

  return (
    <Modal title="Quatro direções" onClose={onClose}>
      <div className="row">
        <select aria-label="Animação da prévia" value={anim} onChange={(e) => { setAnim(+e.target.value); setTick(0); }}>
          {p.anims.map((a, i) => <option key={a.id} value={i}>{a.name}</option>)}
        </select>
        <button aria-label={running && !ended ? 'Pausar prévia' : 'Reproduzir prévia'}
          onClick={() => { if (ended) { setTick(0); setRunning(true); } else setRunning(!running); }}>
          <Icon name={running && !ended ? 'pause' : 'play'} />
        </button>
      </div>
      <div className="previews">
        {clips.map(({ dir, drawn, images }) => {
          const i = frameAt(tick, images.length, loop, p.anims[anim].loopRange);
          return (
            <button key={dir} data-frame={i} aria-label={`Editar ${DIR_NAMES[dir]}`} onClick={() => { goClip(anim, dir); onClose(); }}>
              <Tile width={p.width} height={p.height} image={images[i]} label={`Prévia ${dir}`} />
              <span>{DIR_NAMES[dir]}</span>
              <small>{drawn ? `${images.length} quadro(s)` : 'sem desenho'}</small>
            </button>
          );
        })}
      </div>
      <p className="muted">{fps} FPS · {loop ? 'em loop' : 'toca uma vez'}. Toque em uma direção para editá-la.</p>
    </Modal>
  );
}

/** Tipo da animação na especificação, avisos de faixa e loop parcial. */
function AnimRules({ project: p, index, change }: { project: Project; index: number; change: (p: Project) => void }) {
  const a = p.anims[index];
  const counts = Object.fromEntries(DIRS.map((d) => [d, hasArt(p, index, d) ? clipFrames(p, index, d).length : 0]));
  const fps = index === p.anim ? p.fps : a.fps;
  const loop = index === p.anim ? p.loop : a.loop;
  const longest = Math.max(1, ...DIRS.map((d) => clipFrames(p, index, d).length));
  const set = (patch: Partial<Project['anims'][number]>) => change({ ...p, anims: p.anims.map((x, i) => (i === index ? { ...x, ...patch } : x)) });
  const [from, to] = a.loopRange ?? [0, longest - 1];
  const pick = (value: number, label: string, apply: (v: number) => [number, number]) => (
    <label className="field grow">{label}
      <select aria-label={`${label} (${a.name})`} value={Math.min(value, longest - 1)} onChange={(e) => set({ loopRange: apply(+e.target.value) })}>
        {Array.from({ length: longest }, (_, i) => <option key={i} value={i}>quadro {i + 1}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <select aria-label={`Tipo de ${a.name}`} value={a.type ?? ''} onChange={(e) => set({ type: e.target.value || undefined })}>
        <option value="">Sem tipo (livre)</option>
        {Object.entries(ANIM_TYPES).map(([id, label]) => <option key={id} value={id}>{label} ({id})</option>)}
      </select>
      {loop && longest > 1 && (
        <>
          <label className="check"><input type="checkbox" checked={!!a.loopRange} onChange={(e) => set({ loopRange: e.target.checked ? [0, longest - 1] : undefined })} /> Loop parcial (repetir só um trecho)</label>
          {a.loopRange && <div className="row">{pick(from, 'Repetir de', (v) => [v, Math.max(v, to)])}{pick(to, 'até', (v) => [Math.min(from, v), v])}</div>}
        </>
      )}
      {specWarnings(a, fps, counts).map((w) => <p key={w} className="error">{w}</p>)}
    </>
  );
}
