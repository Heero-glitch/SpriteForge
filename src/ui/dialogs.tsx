import { useEffect, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import { createCharacter } from '../character/create';
import { renderLayers } from '../character/render';
import { decodePNG, encodePNG, MAX_SIZE, type RawImage } from '../core/png';
import { activeLayer, createLayer, createProject, insertLayer } from '../core/project';
import { composite, placeImage } from '../core/raster';
import type { Project } from '../core/types';
import * as db from '../storage/db';
import { safeName, saveFile } from '../platform/files';
import { ask } from './confirm';
import { Icon } from './Icon';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <header><h2>{title}</h2><button aria-label="Fechar" onClick={onClose}><Icon name="close" /></button></header>
        {children}
      </div>
    </div>
  );
}

export function NewProjectDialog({ onCreate, onClose }: { onCreate: (p: Project) => void; onClose: () => void }) {
  const [name, setName] = useState('Novo sprite');
  const [w, setW] = useState('48');
  const [h, setH] = useState('64');
  const [demo, setDemo] = useState(true);
  const valid = (v: string) => Number.isInteger(+v) && +v >= 1 && +v <= MAX_SIZE;
  return (
    <Modal title="Novo projeto" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (valid(w) && valid(h)) onCreate(createProject(name, +w, +h)); }}>
        <label className="field">Nome<input value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do novo projeto" /></label>
        <div className="row">
          <label className="field grow">Largura<input type="number" inputMode="numeric" value={w} onChange={(e) => setW(e.target.value)} aria-label="Largura" /></label>
          <label className="field grow">Altura<input type="number" inputMode="numeric" value={h} onChange={(e) => setH(e.target.value)} aria-label="Altura" /></label>
        </div>
        <div className="row wrap">
          {[[48, 64], [16, 16], [32, 32], [64, 64], [128, 128]].map(([a, b]) => (
            <button type="button" key={`${a}x${b}`} onClick={() => { setW(String(a)); setH(String(b)); }}>{a}×{b}</button>
          ))}
        </div>
        {!(valid(w) && valid(h)) && <p className="error">Use números inteiros de 1 a {MAX_SIZE}.</p>}
        <button type="submit" className="primary" disabled={!(valid(w) && valid(h))}>Criar</button>
      </form>
      <h3>Personagem modular (48×64)</h3>
      <label className="check"><input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} /> Incluir peças de exemplo</label>
      <button onClick={() => onCreate(createCharacter(name === 'Novo sprite' ? 'Protagonista' : name, demo))}>Novo personagem do protagonista</button>
    </Modal>
  );
}

interface OpenProps {
  currentId: string;
  onOpen: (p: Project) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}

export function OpenDialog({ currentId, onOpen, onDeleted, onClose }: OpenProps) {
  const [list, setList] = useState<Project[] | null>(null);
  useEffect(() => { db.listProjects().then(setList).catch(() => setList([])); }, []);
  return (
    <Modal title="Abrir projeto" onClose={onClose}>
      {!list ? <p>Carregando…</p> : !list.length ? <p>Nenhum projeto salvo.</p> : (
        <ul className="projects">
          {list.map((p) => (
            <li key={p.id}>
              <button className="project" onClick={() => onOpen(p)}>
                <Thumb project={p} />
                <span>
                  <b>{p.name}</b>{p.id === currentId && ' (aberto)'}
                  <small>{p.width}×{p.height} · {p.anims.length} animação(ões) · {p.layers.length} camada(s) · {new Date(p.updatedAt).toLocaleString('pt-BR')}</small>
                </span>
              </button>
              <button aria-label={`Excluir ${p.name}`} onClick={async () => {
                if (!(await ask(`Excluir o projeto "${p.name}"? Não é possível desfazer.`))) return;
                setList(list.filter((q) => q.id !== p.id));
                onDeleted(p.id);
              }}><Icon name="clear" /></button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export function Thumb({ project: p }: { project: Project }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    ref.current!.getContext('2d')!.putImageData(
      new ImageData(composite(renderLayers(p), p.width, p.height) as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0);
  }, [p]);
  return <canvas ref={ref} width={p.width} height={p.height} className="thumb" />;
}

interface FilesProps {
  project: Project;
  change: (p: Project) => void;
  openProject: (p: Project) => void;
  notify: (m: string) => void;
  onClose: () => void;
  onSheet: () => void;
}

export function FilesDialog({ project: p, change, openProject, notify, onClose, onSheet }: FilesProps) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; img: RawImage } | null>(null);
  const [error, setError] = useState('');
  // Com mais de uma animação ou direção, o nome do arquivo diz de onde veio.
  const several = p.anims.length > 1 || p.anims.some((a) => Object.values(a.clips).some((c) => c.length));
  const base = safeName(p.name) + (several ? `_${safeName(p.anims[p.anim].name)}_${p.dir}` : '');
  const png = (data: Uint8ClampedArray) => encodePNG({ width: p.width, height: p.height, data });

  const run = async (job: () => Promise<void>, ok: string) => {
    try { await job(); notify(ok); onClose(); }
    catch (e) {
      // Cancelar o compartilhamento no Android não é um erro.
      if (!/cancel/i.test(String(e))) setError('Não foi possível exportar: ' + (e as Error).message);
    }
  };

  const read = async (file: File) => {
    setError('');
    try {
      setPending({ name: file.name.replace(/\.png$/i, ''), img: decodePNG(new Uint8Array(await file.arrayBuffer())) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal title="Importar / Exportar" onClose={onClose}>
      <h3>Importar spritesheet</h3>
      <button onClick={onSheet}>Dividir spritesheet em quadros…</button>
      <h3>Importar PNG</h3>
      <button onClick={() => input.current!.click()}>Escolher PNG…</button>
      <input ref={input} hidden type="file" accept="image/png,.png" data-testid="png-file"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
      {pending && (
        <div className="notice">
          <p><b>{pending.name}</b>: {pending.img.width}×{pending.img.height} px</p>
          {(pending.img.width > p.width || pending.img.height > p.height) && (
            <p className="error">Como camada neste projeto ({p.width}×{p.height}), a imagem será cortada. Para manter tudo, crie um projeto novo.</p>
          )}
          <div className="row wrap">
            <button className="primary" onClick={() => {
              const project = createProject(pending.name, pending.img.width, pending.img.height, p.palette);
              project.layers[0] = { ...project.layers[0], name: pending.name, data: pending.img.data };
              openProject(project);
              notify('PNG aberto como novo projeto.');
              onClose();
            }}>Novo projeto</button>
            <button onClick={() => {
              change(insertLayer(p, createLayer(pending.name, p.width, p.height, placeImage(pending.img, p.width, p.height))));
              notify('PNG importado como nova camada.');
              onClose();
            }}>Nova camada</button>
          </div>
        </div>
      )}
      <h3>Exportar PNG ({p.width}×{p.height}, sem redimensionar){several && ` — ${p.anims[p.anim].name} ${p.dir}`}{p.frames.length > 1 && ` — quadro ${p.frame + 1}`}</h3>
      <button onClick={() => run(() => saveFile(`${base}${p.frames.length > 1 ? `_q${p.frame + 1}` : ''}.png`, png(composite(renderLayers(p), p.width, p.height)), 'image/png'), 'Imagem composta exportada.')}>Imagem composta</button>
      <button onClick={() => run(() => saveFile(`${base}_${safeName(activeLayer(p).name)}.png`, png(activeLayer(p).data), 'image/png'), 'Camada exportada.')}>Camada ativa</button>
      <button onClick={() => run(async () => {
        const files: Record<string, Uint8Array> = {};
        p.layers.forEach((l, i) => { files[`${String(i + 1).padStart(2, '0')}_${safeName(l.name)}.png`] = png(l.data); });
        await saveFile(`${base}_camadas.zip`, zipSync(files, { level: 0 }), 'application/zip');
      }, 'Camadas exportadas.')}>Todas as camadas (.zip)</button>
      <p className="muted">A imagem composta usa as camadas visíveis e suas opacidades. A exportação por camada preserva os pixels originais de cada uma.</p>
      {error && <p className="error" role="alert">{error}</p>}
    </Modal>
  );
}
