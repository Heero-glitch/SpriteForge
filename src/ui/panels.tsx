/** Painéis: cores/paleta, camadas e propriedades. */
import { useEffect, useRef, useState } from 'react';
import { parseHex, toHex } from '../core/color';
import { duplicatePiece } from '../character/rules';
import { PROTAGONIST_PALETTE } from '../character/spec';
import { activeLayer, addLayer, deleteLayer, duplicateLayer, moveLayer, newId, updateLayer } from '../core/project';
import { RURAL_PALETTE } from '../core/palettes';
import type { Palette, Project, Rect, RGBA, ToolId, ToolOptions } from '../core/types';
import * as db from '../storage/db';
import { safeName, saveFile } from '../platform/files';
import { ask } from './confirm';
import { Icon } from './Icon';

const Swatch = ({ hex, onClick, active }: { hex: string; onClick: () => void; active?: boolean }) => (
  <button className={'swatch' + (active ? ' active' : '')} onClick={onClick} aria-label={`Cor ${hex}`} title={hex}>
    <span style={{ background: hex }} />
  </button>
);

interface ColorProps {
  color: RGBA;
  setColor: (c: RGBA) => void;
  history: string[];
  palette: string[];
  setPalette: (colors: string[]) => void;
  notify: (m: string) => void;
}

export function ColorPanel({ color, setColor, history, palette, setPalette, notify }: ColorProps) {
  const hex = toHex(color);
  const [text, setText] = useState(hex);
  const [library, setLibrary] = useState<Palette[]>([]);
  const [chosen, setChosen] = useState(RURAL_PALETTE.id);
  const [name, setName] = useState('');
  const [removing, setRemoving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => setText(hex), [hex]);
  const refresh = () => db.listPalettes().then(setLibrary).catch(() => notify('Não foi possível ler as paletas.'));
  useEffect(() => { refresh(); }, []);

  const all = [RURAL_PALETTE, PROTAGONIST_PALETTE, ...library];
  const current = all.find((p) => p.id === chosen) ?? RURAL_PALETTE;

  const applyText = () => {
    const c = parseHex(text);
    if (c) setColor(c);
    else { setText(hex); notify('Hexadecimal inválido. Use #RRGGBB ou #RRGGBBAA.'); }
  };

  const importFile = async (file: File) => {
    try {
      const json = JSON.parse(await file.text());
      const colors = (json.colors as unknown[]).map((c) => parseHex(String(c)));
      if (!colors.length || colors.some((c) => !c)) throw new Error();
      const pal = { id: newId(), name: String(json.name || file.name), colors: colors.map((c) => toHex(c!)) };
      await db.savePalette(pal);
      await refresh();
      setChosen(pal.id);
      setPalette(pal.colors);
      notify('Paleta importada.');
    } catch {
      notify('Arquivo de paleta inválido.');
    }
  };

  return (
    <div className="panel-body">
      <div className="row">
        <span className="current"><span style={{ background: hex }} /></span>
        <input type="color" aria-label="Seletor de cores" value={hex.slice(0, 7)}
          onChange={(e) => setColor([...parseHex(e.target.value)!.slice(0, 3), color[3] || 255] as RGBA)} />
        <input className="grow mono" aria-label="Hexadecimal" value={text} spellCheck={false}
          onChange={(e) => setText(e.target.value)} onBlur={applyText}
          onKeyDown={(e) => e.key === 'Enter' && applyText()} />
      </div>
      <label className="field">
        Alfa <output>{color[3]}</output>
        <input type="range" min={0} max={255} value={color[3]} aria-label="Transparência alfa"
          onChange={(e) => setColor([color[0], color[1], color[2], +e.target.value])} />
      </label>

      <h3>Recentes</h3>
      <div className="swatches">
        {history.length ? history.map((h) => <Swatch key={h} hex={h} onClick={() => setColor(parseHex(h)!)} />)
          : <p className="muted">As cores usadas aparecem aqui.</p>}
      </div>

      <h3>Paleta do projeto</h3>
      <div className="swatches">
        {palette.map((h, i) => (
          <Swatch key={h + i} hex={h} active={h === hex}
            onClick={() => (removing ? setPalette(palette.filter((_, j) => j !== i)) : setColor(parseHex(h)!))} />
        ))}
      </div>
      <div className="row wrap">
        <button onClick={() => (palette.includes(hex) ? notify('Essa cor já está na paleta.') : setPalette([...palette, hex]))}>Adicionar cor</button>
        <button className={removing ? 'on' : ''} aria-pressed={removing} onClick={() => setRemoving(!removing)}>
          {removing ? 'Concluir remoção' : 'Remover cores'}
        </button>
      </div>

      <h3>Paletas salvas</h3>
      <div className="row">
        <select className="grow" aria-label="Paletas salvas" value={current.id} onChange={(e) => setChosen(e.target.value)}>
          {all.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button onClick={() => { setPalette([...current.colors]); notify('Paleta carregada.'); }}>Carregar</button>
      </div>
      <div className="row">
        <input className="grow" placeholder="Nome da nova paleta" aria-label="Nome da nova paleta" value={name} onChange={(e) => setName(e.target.value)} />
        <button onClick={async () => {
          if (!name.trim()) return notify('Digite um nome para a paleta.');
          const pal = { id: newId(), name: name.trim(), colors: [...palette] };
          await db.savePalette(pal);
          await refresh();
          setChosen(pal.id);
          setName('');
          notify('Paleta salva.');
        }}>Salvar</button>
      </div>
      <div className="row wrap">
        <button disabled={current.id === RURAL_PALETTE.id} onClick={async () => {
          if (!(await ask(`Excluir a paleta "${current.name}"?`))) return;
          await db.removePalette(current.id);
          setChosen(RURAL_PALETTE.id);
          refresh();
        }}>Excluir salva</button>
        <button onClick={() => saveFile(`paleta_${safeName(current.name)}.json`,
          new TextEncoder().encode(JSON.stringify({ name: current.name, colors: current.colors }, null, 2)), 'application/json')}>Exportar JSON</button>
        <button onClick={() => fileInput.current!.click()}>Importar JSON</button>
        <input ref={fileInput} hidden type="file" accept=".json,application/json" data-testid="palette-file"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
      </div>
    </div>
  );
}

interface LayersProps {
  project: Project;
  change: (p: Project) => void; // entra no histórico
  select: (id: string) => void;
  toggle: (id: string) => void; // vestir ou tirar uma peça
  notify: (m: string) => void;
}

export function LayersPanel({ project: p, change, select, toggle, notify }: LayersProps) {
  const active = activeLayer(p);
  const index = p.layers.indexOf(active);
  const [opacity, setOpacity] = useState<number | null>(null);
  const [name, setName] = useState(active.name);
  useEffect(() => { setName(active.name); setOpacity(null); }, [active.id, active.name, active.opacity]);

  const commitOpacity = () => {
    if (opacity !== null && opacity / 100 !== active.opacity) change(updateLayer(p, active.id, { opacity: opacity / 100 }));
  };
  const commitName = () => {
    const n = name.trim();
    if (n && n !== active.name) change(updateLayer(p, active.id, { name: n }));
    else setName(active.name);
  };

  return (
    <div className="panel-body">
      <div className="row wrap">
        <button onClick={() => change(addLayer(p))}><Icon name="plus" /> Nova</button>
        <button onClick={() => {
          if (!active.piece) return change(duplicateLayer(p, active.id));
          const r = duplicatePiece(p, active.id);
          if (r.error) notify(r.error);
          change(r.project);
        }}><Icon name="copy" /> Duplicar</button>
        <button aria-label="Subir camada" disabled={index === p.layers.length - 1} onClick={() => change(moveLayer(p, active.id, 1))}><Icon name="up" /></button>
        <button aria-label="Descer camada" disabled={index === 0} onClick={() => change(moveLayer(p, active.id, -1))}><Icon name="down" /></button>
        <button aria-label="Excluir camada" disabled={p.layers.length === 1 || active.locked} onClick={() => change(deleteLayer(p, active.id))}><Icon name="clear" /></button>
      </div>
      <ul className="layers">
        {[...p.layers].reverse().map((l) => (
          <li key={l.id} className={l.id === active.id ? 'active' : ''}>
            <button aria-label={`${l.visible ? 'Ocultar' : 'Mostrar'} ${l.name}`} disabled={!!l.maskFor} onClick={() => (l.piece ? toggle(l.id) : change(updateLayer(p, l.id, { visible: !l.visible })))}>
              <Icon name={l.visible ? 'eye' : 'eyeOff'} />
            </button>
            <button className="layer-name" aria-current={l.id === active.id} onClick={() => select(l.id)}>
              {l.name}{l.opacity < 1 && <small>{Math.round(l.opacity * 100)}%</small>}
            </button>
            <button aria-label={`${l.locked ? 'Desbloquear' : 'Bloquear'} ${l.name}`} className={l.locked ? 'on' : ''}
              onClick={() => change(updateLayer(p, l.id, { locked: !l.locked }))}>
              <Icon name={l.locked ? 'lock' : 'unlock'} />
            </button>
          </li>
        ))}
      </ul>
      <label className="field">
        Nome da camada
        <input value={name} aria-label="Nome da camada" onChange={(e) => setName(e.target.value)} onBlur={commitName}
          onKeyDown={(e) => e.key === 'Enter' && commitName()} />
      </label>
      <label className="field">
        Opacidade <output>{opacity ?? Math.round(active.opacity * 100)}%</output>
        <input type="range" min={0} max={100} aria-label="Opacidade da camada" value={opacity ?? Math.round(active.opacity * 100)}
          onChange={(e) => setOpacity(+e.target.value)} onPointerUp={commitOpacity} onKeyUp={commitOpacity} onBlur={commitOpacity} />
      </label>
    </div>
  );
}

interface PropsPanelProps {
  project: Project;
  tool: ToolId;
  options: ToolOptions;
  setOptions: (o: ToolOptions) => void;
  setProject: (p: Project) => void; // sem histórico
  selection: Rect | null;
  clearSelection: () => void;
  eraseSelection: () => void;
  nudge: (dx: number, dy: number) => void;
  makeCharacter?: () => void;
}

export function PropertiesPanel({ project: p, tool, options, setOptions, setProject, selection, clearSelection, eraseSelection, nudge, makeCharacter }: PropsPanelProps) {
  const sized = ['pencil', 'eraser', 'line', 'rect'].includes(tool);
  const colored = ['pencil', 'line', 'rect', 'rectFill', 'fill'].includes(tool);
  const num = (v: string, max: number) => Math.max(1, Math.min(max, Math.round(+v) || 1));
  return (
    <div className="panel-body">
      <h3>Ferramenta</h3>
      {sized && (
        <label className="field">
          Tamanho <output>{options.size}px</output>
          <input type="range" min={1} max={16} value={options.size} aria-label="Tamanho do pincel" onChange={(e) => setOptions({ ...options, size: +e.target.value })} />
        </label>
      )}
      {colored && (
        <label className="check"><input type="checkbox" checked={options.blend} onChange={(e) => setOptions({ ...options, blend: e.target.checked })} /> Misturar transparência</label>
      )}
      {tool === 'fill' && (
        <label className="check"><input type="checkbox" checked={options.contiguous} onChange={(e) => setOptions({ ...options, contiguous: e.target.checked })} /> Somente área contígua</label>
      )}
      {tool === 'picker' && (
        <label className="check"><input type="checkbox" checked={options.pickAll} onChange={(e) => setOptions({ ...options, pickAll: e.target.checked })} /> Ler todas as camadas</label>
      )}
      {(tool === 'move' || tool === 'select') && (
        <>
          <p className="muted">{selection ? `Seleção ${selection.w}×${selection.h} em (${selection.x}, ${selection.y})` : 'Sem seleção: Mover desloca a camada inteira.'}</p>
          <div className="row wrap">
            {([['left', -1, 0], ['up', 0, -1], ['down', 0, 1], ['right', 1, 0]] as const).map(([icon, x, y]) => (
              <button key={icon} aria-label={`Mover 1px ${icon}`} onClick={() => nudge(x, y)}><Icon name={icon} /></button>
            ))}
          </div>
        </>
      )}
      {selection && (
        <div className="row wrap">
          <button onClick={clearSelection}>Desfazer seleção</button>
          <button onClick={eraseSelection}>Apagar seleção</button>
        </div>
      )}
      {tool === 'pan' && <p className="muted">Arraste para mover a tela. Com dois dedos, move e amplia em qualquer ferramenta.</p>}

      <h3>Grade</h3>
      <label className="check"><input type="checkbox" checked={p.grid.visible} onChange={(e) => setProject({ ...p, grid: { ...p.grid, visible: e.target.checked } })} /> Mostrar grade</label>
      <div className="row">
        <label className="field grow">Célula L<input type="number" inputMode="numeric" min={1} max={256} value={p.grid.w} aria-label="Largura da célula" onChange={(e) => setProject({ ...p, grid: { ...p.grid, w: num(e.target.value, 256) } })} /></label>
        <label className="field grow">Célula A<input type="number" inputMode="numeric" min={1} max={256} value={p.grid.h} aria-label="Altura da célula" onChange={(e) => setProject({ ...p, grid: { ...p.grid, h: num(e.target.value, 256) } })} /></label>
        <label className="field">Cor<input type="color" value={p.grid.color} aria-label="Cor da grade" onChange={(e) => setProject({ ...p, grid: { ...p.grid, color: e.target.value } })} /></label>
      </div>

      <h3>Projeto</h3>
      <p className="muted">{p.width} × {p.height} px · {p.layers.length} camada(s) · fundo transparente</p>
      {makeCharacter && <button onClick={makeCharacter}>Usar como personagem (roupas)</button>}
    </div>
  );
}
