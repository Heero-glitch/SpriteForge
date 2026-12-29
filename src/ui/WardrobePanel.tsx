/** Guarda-roupa: combinações, peças por categoria, estações e ferramentas de peça. */
import { useMemo, useRef, useState } from 'react';
import { exportPiece, importDirectionSheet, importPiece, spreadFrame } from '../character/piecefile';
import { renderLayers } from '../character/render';
import {
  addCategory, addPiece, applyOutfit, deleteOutfit, duplicatePiece, editMask, equip, equipped, saveOutfit, undoOutfit, unequip, wearSeason,
} from '../character/rules';
import { GUIDES, SEASONS, seasonsFor, type Season } from '../character/spec';
import { DIR_NAMES, DIRS } from '../core/anims';
import { decodePNG } from '../core/png';
import { MAX_SHEET } from '../core/spritesheet';
import { activeLayer, deleteLayer } from '../core/project';
import { composite } from '../core/raster';
import type { Dir, Project } from '../core/types';
import { safeName, saveFile } from '../platform/files';
import { ask } from './confirm';
import { Modal, Thumb } from './dialogs';
import { Icon } from './Icon';

interface Props {
  project: Project;
  change: (p: Project) => void;
  amend: (p: Project) => void;
  goClip: (anim: number, dir: Dir) => void;
  view: { guides: boolean; pivot: boolean };
  setView: (v: { guides: boolean; pivot: boolean }) => void;
  notify: (m: string) => void;
}

/** Mesmo quadro nas quatro direções. */
function lookAt(p: Project, dir: Dir): Project {
  if (dir === p.dir) return p;
  const clip = p.anims[p.anim].clips[dir];
  const cels = clip[Math.min(p.frame, clip.length - 1)]?.cels ?? {};
  const empty = new Uint8ClampedArray(p.width * p.height * 4);
  return { ...p, dir, layers: p.layers.map((l) => ({ ...l, data: cels[l.id] ?? empty })) };
}

export function WardrobePanel({ project: p, change, amend, goClip, view, setView, notify }: Props) {
  const c = p.character!;
  const active = activeLayer(p);
  const piece = active.piece ? active : p.layers.find((l) => l.id === active.maskFor);
  const [season, setSeason] = useState<Season>('winter');
  const [temp, setTemp] = useState('');
  const [outfit, setOutfit] = useState('');
  const [category, setCategory] = useState(false);
  const pieceFile = useRef<HTMLInputElement>(null);
  const sheetFile = useRef<HTMLInputElement>(null);
  const matching = temp.trim() && !Number.isNaN(+temp) ? seasonsFor(+temp) : null;
  const previews = useMemo(() => DIRS.map((dir) => {
    const q = lookAt(p, dir);
    // Camada única já composta, para a miniatura não reaplicar a ordem.
    return { dir, project: { ...p, character: undefined, layers: [{ ...p.layers[0], visible: true, opacity: 1, data: composite(renderLayers(q), p.width, p.height) }] } };
  }), [p]);

  const apply = (r: { project: Project; error?: string; removed: string[] }) => {
    if (r.error) notify(r.error);
    else if (r.removed.length) notify(`Trocado: ${r.removed.join(', ')} saiu.`);
    if (r.project !== p) change(r.project);
  };

  // Tocar: veste e seleciona; se vestida, seleciona; se já selecionada, tira.
  const tap = (id: string) => {
    const l = p.layers.find((x) => x.id === id)!;
    if (!l.visible) {
      const r = equip(p, id);
      apply({ ...r, project: r.error ? p : { ...r.project, activeLayerId: id } });
    } else if (p.activeLayerId !== id) amend({ ...p, activeLayerId: id });
    else change(unequip(p, id));
  };

  const readFile = async (file: File | undefined, job: (bytes: Uint8Array) => void) => {
    if (!file) return;
    try { job(new Uint8Array(await file.arrayBuffer())); } catch (e) { notify((e as Error).message); }
  };

  const spread = async (everyAnim: boolean) => {
    const where = everyAnim ? 'todas as animações' : 'esta animação';
    if (!(await ask(`Substituir "${active.name}" em todos os quadros de ${DIR_NAMES[p.dir]}, em ${where}, pelo quadro atual?`, 'Substituir'))) return;
    change(spreadFrame(p, active.id, everyAnim));
    notify('Quadro copiado.');
  };

  return (
    <div className="panel-body">
      <div className="looks">
        {previews.map((v) => (
          <button key={v.dir} className={v.dir === p.dir ? 'on' : ''} aria-label={`Ver ${DIR_NAMES[v.dir]}`} aria-pressed={v.dir === p.dir} onClick={() => goClip(p.anim, v.dir)}>
            <Thumb project={v.project} />{v.dir}
          </button>
        ))}
      </div>
      <div className="row wrap">
        <button disabled={!c.outfitLog.length} onClick={() => change(undoOutfit(p))}><Icon name="undo" /> Desfazer troca</button>
        <button disabled={!equipped(p).length} onClick={() => change(applyOutfit(p, []).project)}>Tirar tudo</button>
      </div>
      <p className="muted">Toque numa peça para vestir e editar. Toque de novo na peça selecionada para tirar.</p>

      {c.categories.map((cat) => {
        const list = p.layers.filter((l) => l.piece?.category === cat.id);
        return (
          <div key={cat.id} role="group" aria-label={cat.label}>
            <h3>{cat.label}{cat.z[p.dir] === null && ' · não aparece nesta direção'}</h3>
            <div className="row wrap">
              {list.map((l) => (
                <button key={l.id} className={'chip' + (l.visible ? ' on' : '') + (piece?.id === l.id ? ' picked' : '')} aria-pressed={l.visible} onClick={() => tap(l.id)}>
                  {l.name.replace(' (exemplo)', '')}{l.piece!.demo && <em>exemplo</em>}
                </button>
              ))}
              <button className="chip" aria-label={`Nova peça em ${cat.label}`} onClick={() => apply(addPiece(p, cat.id, ''))}><Icon name="plus" /></button>
            </div>
          </div>
        );
      })}
      <button onClick={() => setCategory(true)}>Nova categoria…</button>

      {piece && (
        <>
          <h3>Peça selecionada: {piece.name}</h3>
          {active.maskFor && <p className="muted">Editando a máscara: pinte (em magenta) onde o cabelo deve sumir sob o chapéu.</p>}
          <div className="row wrap">
            <button onClick={() => apply(duplicatePiece(p, piece.id))}><Icon name="copy" /> Duplicar peça</button>
            {piece.piece!.category === 'hats' && (active.maskFor
              ? <button onClick={() => amend({ ...p, activeLayerId: piece.id })}>Voltar ao chapéu</button>
              : <button onClick={() => change(editMask(p, piece.id))}>Máscara de cabelo</button>)}
            <button onClick={() => spread(false)}>Repetir quadro nesta animação</button>
            <button onClick={() => spread(true)}>Repetir em todas</button>
            <button onClick={async () => {
              try { await saveFile(`${safeName(piece.name)}_peca.zip`, exportPiece(p, piece.id), 'application/zip'); notify('Peça exportada.'); }
              catch (e) { if (!/cancel/i.test(String(e))) notify('Não foi possível exportar a peça.'); }
            }}>Exportar peça</button>
            <button onClick={() => sheetFile.current!.click()}>Importar folha N/S/L/O</button>
            <button disabled={p.layers.length === 1 || piece.locked} onClick={async () => {
              if (await ask(`Excluir a peça "${piece.name}" de todas as animações e direções?`)) change(deleteLayer(p, piece.id));
            }}><Icon name="clear" /> Excluir peça</button>
          </div>
        </>
      )}
      <button onClick={() => pieceFile.current!.click()}>Importar peça (.zip)…</button>
      <input ref={pieceFile} hidden type="file" accept=".zip,application/zip" data-testid="piece-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          readFile(f, (bytes) => {
            const r = importPiece(p, bytes);
            change(r.project);
            notify(r.error ?? 'Peça importada.');
          });
        }} />
      <input ref={sheetFile} hidden type="file" accept="image/png,.png" data-testid="piece-sheet"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          readFile(f, (bytes) => {
            if (active.locked) return notify('A camada está bloqueada.');
            change(importDirectionSheet(p, active.id, decodePNG(bytes, MAX_SHEET)));
            notify('Folha importada na peça.');
          });
        }} />

      <h3>Combinações salvas</h3>
      <div className="row">
        <input value={outfit} aria-label="Nome da combinação" placeholder="Nome (ex.: Inverno)" onChange={(e) => setOutfit(e.target.value)} />
        <button onClick={() => { change(saveOutfit(p, outfit)); setOutfit(''); notify('Combinação salva.'); }}>Salvar</button>
      </div>
      {c.outfits.map((o) => (
        <div className="row" key={o.id}>
          <button className="grow" onClick={() => apply(applyOutfit(p, o.pieces))}>{o.name}</button>
          <button aria-label={`Excluir combinação ${o.name}`} onClick={() => change(deleteOutfit(p, o.id))}><Icon name="clear" /></button>
        </div>
      ))}

      <h3>Estação</h3>
      <div className="row">
        <select aria-label="Estação" value={season} onChange={(e) => setSeason(e.target.value as Season)}>
          {Object.entries(SEASONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <button onClick={() => {
          const r = wearSeason(p, season);
          if (r.project !== p) change(r.project);
          notify(r.error ?? (r.missing.length ? `Faltam peças: ${r.missing.join(', ')}` : `Sugestão de ${SEASONS[season].toLowerCase()} vestida.`));
        }}>Vestir sugestão</button>
      </div>
      <label className="field">Temperatura (°C)<input type="number" inputMode="numeric" value={temp} aria-label="Temperatura" onChange={(e) => setTemp(e.target.value)} /></label>
      {matching && <p role="status" className="muted">{matching.length ? `Combina com: ${matching.map((s) => SEASONS[s]).join(', ')}.` : 'Nenhuma faixa do arquivo cobre essa temperatura.'}</p>}

      <h3>Visualização</h3>
      <label className="check"><input type="checkbox" checked={view.guides} onChange={(e) => setView({ ...view, guides: e.target.checked })} /> Guias anatômicas</label>
      {view.guides && <p className="muted">{GUIDES.map((g) => `${g.label}: ${g.from}–${g.to}`).join(' · ')}</p>}
      <label className="check"><input type="checkbox" checked={view.pivot} onChange={(e) => setView({ ...view, pivot: e.target.checked })} /> Pivot (24, 58)</label>
      <label className="check"><input type="checkbox" checked={c.showBackpackWithPoncho} onChange={(e) => amend({ ...p, character: { ...c, showBackpackWithPoncho: e.target.checked } })} /> Mostrar mochila mesmo com poncho</label>

      {category && <CategoryDialog onClose={() => setCategory(false)} onCreate={(label, z, multiple) => {
        const next = addCategory(p, label, z, multiple);
        if (next === p) return notify('Informe um nome que ainda não exista.');
        change(next);
        setCategory(false);
      }} />}
    </div>
  );
}

function CategoryDialog({ onCreate, onClose }: { onCreate: (label: string, z: Record<Dir, number | null>, multiple: boolean) => void; onClose: () => void }) {
  const [label, setLabel] = useState('');
  const [z, setZ] = useState<Record<Dir, string>>({ N: '76', S: '76', L: '76', O: '76' });
  const [multiple, setMultiple] = useState(false);
  const value = (v: string) => (v.trim() === '' || Number.isNaN(+v) ? null : +v);
  return (
    <Modal title="Nova categoria" onClose={onClose}>
      <label className="field">Nome<input value={label} aria-label="Nome da categoria" onChange={(e) => setLabel(e.target.value)} /></label>
      <p className="muted">Ordem de desenho (Z) em cada direção: maior fica por cima. Corpo é 10, camisas 40, chapéus 90. Vazio = não aparece.</p>
      <div className="row">
        {DIRS.map((d) => (
          <label className="field grow" key={d}>{d}<input type="number" inputMode="numeric" value={z[d]} aria-label={`Z ${d}`} onChange={(e) => setZ({ ...z, [d]: e.target.value })} /></label>
        ))}
      </div>
      <label className="check"><input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} /> Permitir várias peças ao mesmo tempo</label>
      <button className="primary" onClick={() => onCreate(label, { N: value(z.N), S: value(z.S), L: value(z.L), O: value(z.O) }, multiple)}>Criar categoria</button>
    </Modal>
  );
}
