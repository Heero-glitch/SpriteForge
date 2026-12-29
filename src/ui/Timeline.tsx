/** Timeline: quadros, reprodução, FPS, loop e onion skin. */
import { memo, useEffect, useRef } from 'react';
import { specWarnings } from '../character/create';
import { DIR_NAMES, DIRS, hasArt } from '../core/anims';
import { addFrame, deleteFrame, duplicateFrame, frameLayers, moveFrame, roomFor } from '../core/frames';
import type { Dir, Layer, Project } from '../core/types';
import type { OnionSettings } from '../editor/CanvasView';
import { Thumb } from './dialogs';
import { Icon } from './Icon';

/** Só redesenha a miniatura quando os pixels daquele quadro mudam. */
const FrameThumb = memo(
  ({ project, layers }: { project: Project; layers: Layer[] }) => <Thumb project={{ ...project, layers }} />,
  (a, b) => a.project.dir === b.project.dir && a.project.character === b.project.character && a.project.width === b.project.width && a.project.height === b.project.height && a.layers.length === b.layers.length &&
    a.layers.every((l, i) => l.data === b.layers[i].data && l.piece === b.layers[i].piece && l.visible === b.layers[i].visible && l.opacity === b.layers[i].opacity),
);

interface Props {
  project: Project;
  change: (p: Project) => void; // entra no histórico
  amend: (p: Project) => void;
  goFrame: (i: number) => void;
  goClip: (anim: number, dir: Dir) => void;
  onAnimations: () => void;
  onPreview: () => void;
  playing: number | null;
  setPlaying: (i: number | null) => void;
  onion: OnionSettings;
  setOnion: (o: OnionSettings) => void;
  onSheet: () => void;
  notify: (m: string) => void;
}

const FPS = [1, 2, 4, 6, 8, 10, 12, 15, 24, 30, 60];

export function Timeline({ project: p, change, amend, goFrame, goClip, onAnimations, onPreview, playing, setPlaying, onion, setOnion, onSheet, notify }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const shown = playing ?? p.frame;
  const n = p.frames.length;
  // Mantém o quadro atual visível na fita.
  useEffect(() => {
    const el = strip.current?.children[shown] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [shown, n]);

  const grow = (op: (p: Project) => Project) => (roomFor(p, 1) ? change(op(p)) : notify('Limite de quadros atingido.'));

  return (
    <div className="panel-body">
      <div className="anim-head">
      <div className="anim-row clip-row">
        <select aria-label="Animação" value={p.anim} onChange={(e) => goClip(+e.target.value, p.dir)}>
          {p.anims.map((a, i) => <option key={a.id} value={i}>{a.name}</option>)}
        </select>
        {DIRS.map((d) => (
          <button key={d} aria-label={`Direção ${DIR_NAMES[d]}`} aria-pressed={p.dir === d}
            className={(p.dir === d ? 'on' : '') + (hasArt(p, p.anim, d) ? ' drawn' : '')} onClick={() => goClip(p.anim, d)}>{d}</button>
        ))}
      </div>
      <div className="anim-row">
        <button aria-label={playing === null ? 'Reproduzir' : 'Pausar'} className={playing !== null ? 'on' : ''} disabled={n < 2}
          onClick={() => setPlaying(playing === null ? (!p.loop && p.frame === n - 1 ? 0 : p.frame) : null)}>
          <Icon name={playing === null ? 'play' : 'pause'} />
        </button>
        <button aria-label="Quadro anterior" disabled={n < 2} onClick={() => goFrame((p.frame + n - 1) % n)}><Icon name="left" /></button>
        <output aria-label="Quadro atual">{shown + 1}/{n}</output>
        <button aria-label="Próximo quadro" disabled={n < 2} onClick={() => goFrame((p.frame + 1) % n)}><Icon name="right" /></button>
        <select aria-label="Quadros por segundo" value={p.fps} onChange={(e) => amend({ ...p, fps: +e.target.value })}>
          {(FPS.includes(p.fps) ? FPS : [...FPS, p.fps].sort((a, b) => a - b)).map((f) => <option key={f} value={f}>{f} FPS</option>)}
        </select>
        <button aria-label="Repetir em loop" aria-pressed={p.loop} className={p.loop ? 'on' : ''} onClick={() => amend({ ...p, loop: !p.loop })}><Icon name="loop" /></button>
      </div>
      </div>
      <div className="strip" ref={strip}>
        {p.frames.map((f, i) => (
          <button key={f.id} className={i === shown ? 'on' : ''} aria-label={`Quadro ${i + 1}`} aria-current={i === p.frame} onClick={() => goFrame(i)}>
            <FrameThumb project={p} layers={frameLayers(p, i)} />
            {i + 1}
          </button>
        ))}
      </div>
      <div className="anim-row">
        <button aria-label="Novo quadro" onClick={() => grow(addFrame)}><Icon name="plus" /></button>
        <button aria-label="Duplicar quadro" onClick={() => grow(duplicateFrame)}><Icon name="copy" /></button>
        <button aria-label="Mover quadro para antes" disabled={p.frame === 0} onClick={() => change(moveFrame(p, -1))}><Icon name="moveBack" /></button>
        <button aria-label="Mover quadro para depois" disabled={p.frame === n - 1} onClick={() => change(moveFrame(p, 1))}><Icon name="moveForward" /></button>
        <button aria-label="Excluir quadro" disabled={n < 2} onClick={() => change(deleteFrame(p))}><Icon name="clear" /></button>
        <button aria-label="Onion skin" aria-pressed={onion.enabled} className={onion.enabled ? 'on' : ''}
          onClick={() => setOnion({ ...onion, enabled: !onion.enabled })}><Icon name="onion" /></button>
      </div>
      <div className="anim-row">
        <button onClick={onAnimations}>Organizar animações</button>
        <button onClick={onPreview}>Ver 4 direções</button>
      </div>
      {specWarnings(p.anims[p.anim], p.fps, { [p.dir]: p.character ? n : 0 }).map((w) => <p key={w} className="muted">{w}</p>)}
      {onion.enabled && (
        <>
          <label className="check"><input type="checkbox" checked={onion.before} onChange={(e) => setOnion({ ...onion, before: e.target.checked })} /> Quadro anterior (vermelho)</label>
          <label className="check"><input type="checkbox" checked={onion.after} onChange={(e) => setOnion({ ...onion, after: e.target.checked })} /> Próximo quadro (azul)</label>
          <label className="field">
            Intensidade <output>{Math.round(onion.opacity * 100)}%</output>
            <input type="range" min={10} max={80} aria-label="Intensidade do onion skin" value={Math.round(onion.opacity * 100)}
              onChange={(e) => setOnion({ ...onion, opacity: +e.target.value / 100 })} />
          </label>
        </>
      )}
      <button onClick={onSheet}>Importar spritesheet…</button>
    </div>
  );
}
