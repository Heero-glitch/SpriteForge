import { useCallback, useEffect, useRef, useState } from 'react';
import { toHex } from './core/color';
import * as hist from './core/history';
import { selectClip } from './core/anims';
import { selectFrame } from './core/frames';
import { activeLayer, createProject, updateLayer } from './core/project';
import { createBuffer, type Buf } from './core/raster';
import type { Dir, Project, Rect, RGBA, ToolId, ToolOptions } from './core/types';
import { CanvasView, type CanvasHandle, type OnionSettings } from './editor/CanvasView';
import * as db from './storage/db';
import { AnimationsDialog, PreviewDialog } from './ui/AnimDialogs';
import { SheetDialog } from './ui/SheetDialog';
import { Timeline } from './ui/Timeline';
import { usePwa } from './platform/pwa';
import { AppMenu } from './ui/AppMenu';
import { FilesDialog, NewProjectDialog, OpenDialog } from './ui/dialogs';
import { Icon } from './ui/Icon';
import { ColorPanel, LayersPanel, PropertiesPanel } from './ui/panels';

const TOOLS: [ToolId, string][] = [
  ['pencil', 'Lápis'], ['eraser', 'Borracha'], ['fill', 'Balde'], ['picker', 'Conta-gotas'],
  ['line', 'Linha'], ['rect', 'Retângulo'], ['rectFill', 'Preenchido'], ['select', 'Seleção'],
  ['move', 'Mover'], ['pan', 'Mão'],
];
const KEYS: Record<string, ToolId> = { b: 'pencil', e: 'eraser', g: 'fill', i: 'picker', l: 'line', u: 'rect', f: 'rectFill', m: 'select', v: 'move', h: 'pan' };

type Panel = 'colors' | 'layers' | 'props' | 'anim';
type Dialog = 'new' | 'open' | 'files' | 'app' | 'sheet' | 'anims' | 'preview' | null;

export default function App() {
  const [history, setHistory] = useState<hist.History | null>(null);
  const [tool, setTool] = useState<ToolId>('pencil');
  const [options, setOptions] = useState<ToolOptions>({ size: 1, blend: true, contiguous: true, pickAll: true });
  const [color, setColor] = useState<RGBA>([30, 23, 18, 255]);
  const [recent, setRecent] = useState<string[]>([]);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [zoom, setZoom] = useState(100);
  const [status, setStatus] = useState('Salvo');
  const [toast, setToast] = useState('');
  const canvas = useRef<CanvasHandle>(null);
  const pwa = usePwa();
  const [playing, setPlaying] = useState<number | null>(null);
  const [onion, setOnion] = useState<OnionSettings>({ enabled: false, before: true, after: false, opacity: 0.4 });
  const stop = useCallback(() => setPlaying(null), []);

  // Botão Voltar do Android: fecha janela ou painel em vez de sair do app.
  const overlay = !!dialog || !!panel;
  useEffect(() => {
    if (overlay && !window.history.state?.overlay) window.history.pushState({ overlay: true }, '');
    else if (!overlay && window.history.state?.overlay) window.history.back();
  }, [overlay]);
  useEffect(() => {
    const close = () => { setDialog(null); setPanel(null); };
    window.addEventListener('popstate', close);
    return () => window.removeEventListener('popstate', close);
  }, []);
  const colorRef = useRef(color);
  colorRef.current = color;

  const project = history?.present;
  const toastTimer = useRef(0);
  const notify = useCallback((m: string) => {
    setToast(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  // ---------- Persistência ----------
  const latest = useRef<Project | null>(null);
  const saved = useRef<Project | null>(null);
  const queue = useRef(Promise.resolve());
  latest.current = project ?? null;

  /** Grava o estado atual, se mudou. As gravações são feitas em fila. */
  const flush = useCallback((force = false) => {
    const p = latest.current;
    if (!p || (!force && p === saved.current)) return queue.current;
    saved.current = p;
    queue.current = queue.current.then(async () => {
      try {
        await db.saveProject({ ...p, updatedAt: Date.now() });
        await db.setSetting('lastProject', p.id);
        if (latest.current === p) setStatus('Salvo');
      } catch {
        saved.current = null;
        setStatus('Erro ao salvar');
        notify('Falha ao salvar. Verifique o espaço livre e exporte seu PNG.');
      }
    });
    return queue.current;
  }, [notify]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      let p: Project | undefined;
      try {
        const id = await db.getSetting<string>('lastProject');
        p = (id ? await db.loadProject(id) : undefined) ?? (await db.listProjects())[0];
        saved.current = p ?? null;
        const savedOnion = await db.getSetting<OnionSettings>('onion');
        if (savedOnion) setOnion(savedOnion);
        setRecent((await db.getSetting<string[]>('recentColors')) ?? []);
        navigator.storage?.persist?.().catch(() => {});
      } catch {
        notify('Armazenamento local indisponível: o trabalho não será salvo.');
      }
      setHistory(hist.initHistory(p ?? createProject('Novo sprite')));
    })();
  }, [notify]);

  useEffect(() => {
    if (!project || project === saved.current) return;
    setStatus('Salvando…');
    const t = setTimeout(() => flush(), 400);
    return () => clearTimeout(t);
  }, [project, flush]);

  useEffect(() => {
    const now = () => { flush(); };
    const hidden = () => document.visibilityState === 'hidden' && now();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', now);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', now);
    };
  }, [flush]);

  // ---------- Reprodução ----------
  const fps = project?.fps ?? 8, loop = project?.loop ?? true, total = project?.frames.length ?? 1;
  const isPlaying = playing !== null;
  useEffect(() => {
    if (!isPlaying) return;
    const t = setInterval(() => setPlaying((i) => {
      if (i === null) return null;
      if (i + 1 < total) return i + 1;
      return loop ? 0 : null; // sem loop: para ao terminar
    }), 1000 / fps);
    return () => clearInterval(t);
  }, [isPlaying, fps, loop, total]);
  // Qualquer edição, troca de quadro ou projeto encerra a reprodução.
  useEffect(() => { setPlaying(null); }, [project?.id, project?.layers, project?.frame, project?.anim, project?.dir]);
  useEffect(() => { if (panel !== 'anim') setPlaying(null); }, [panel]);
  const changeOnion = (o: OnionSettings) => { setOnion(o); db.setSetting('onion', o).catch(() => {}); };
  const goFrame = useCallback((i: number) => {
    setPlaying(null);
    setSelection(null);
    setHistory((h) => h && hist.amend(h, selectFrame(h.present, i)));
  }, []);

  const goClip = useCallback((anim: number, dir: Dir) => {
    setPlaying(null);
    setSelection(null);
    setHistory((h) => h && hist.amend(h, selectClip(h.present, anim, dir)));
  }, []);

  // ---------- Edição ----------
  const change = useCallback((p: Project) => setHistory((h) => h && hist.commit(h, p)), []);
  const amend = useCallback((p: Project) => setHistory((h) => h && hist.amend(h, p)), []);
  const onCommit = useCallback((id: string, data: Buf) =>
    setHistory((h) => h && hist.commit(h, updateLayer(h.present, id, { data }))), []);

  const openProject = async (p: Project) => {
    await flush();
    setSelection(null);
    setHistory(hist.initHistory(p));
    setDialog(null);
  };

  const deleteProject = async (id: string) => {
    const isOpen = latest.current?.id === id;
    if (isOpen) saved.current = latest.current; // impede o autosave de recriá-lo
    await queue.current;
    await db.removeProject(id);
    if (isOpen) {
      const next = (await db.listProjects())[0] ?? createProject('Novo sprite');
      setSelection(null);
      setHistory(hist.initHistory(next));
    }
  };

  const onColorUsed = useCallback(() => {
    const hex = toHex(colorRef.current);
    setRecent((r) => {
      if (r[0] === hex) return r;
      const next = [hex, ...r.filter((c) => c !== hex)].slice(0, 16);
      db.setSetting('recentColors', next).catch(() => {});
      return next;
    });
  }, []);

  const eraseArea = (area: Rect | null) => {
    const p = latest.current!;
    const layer = activeLayer(p);
    if (layer.locked) return notify('A camada ativa está bloqueada.');
    let data = createBuffer(p.width, p.height);
    if (area) {
      data = layer.data.slice();
      for (let y = Math.max(0, area.y); y < Math.min(p.height, area.y + area.h); y++) {
        const a = Math.max(0, area.x), b = Math.min(p.width, area.x + area.w);
        if (b > a) data.fill(0, (y * p.width + a) * 4, (y * p.width + b) * 4);
      }
    }
    if (data.some((v, i) => v !== layer.data[i])) onCommit(layer.id, data);
  };

  const undo = useCallback(() => { setSelection(null); setHistory((h) => h && hist.undo(h)); }, []);
  const redo = useCallback(() => { setSelection(null); setHistory((h) => h && hist.redo(h)); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input:not([type=range]):not([type=checkbox]), select, textarea')) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
        else if (k === 'y') { e.preventDefault(); redo(); }
        else if (k === 's') { e.preventDefault(); flush(true); notify('Projeto salvo.'); }
      } else if (k === 'escape') { setSelection(null); setDialog(null); }
      else if (k === ',' || k === '.') {
        const p = latest.current!;
        goFrame((p.frame + (k === '.' ? 1 : p.frames.length - 1)) % p.frames.length);
      }
      else if (KEYS[k]) setTool(KEYS[k]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, flush, notify, goFrame]);

  if (!history || !project) return <div className="loading">Carregando…</div>;

  const clearLayer = () => eraseArea(null);
  const togglePanel = (p: Panel) => setPanel(panel === p ? null : p);
  const section = (id: Panel, title: string, body: React.ReactNode) => (
    <section className={`panel panel-${id}` + (panel === id ? ' open' : '')} aria-label={title}>
      <h2>{title}<button className="close" aria-label={`Fechar ${title}`} onClick={() => setPanel(null)}><Icon name="close" /></button></h2>
      {body}
    </section>
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="title">
          <input aria-label="Nome do projeto" value={project.name}
            onChange={(e) => amend({ ...project, name: e.target.value })}
            onBlur={() => !project.name.trim() && amend({ ...project, name: 'Sem nome' })} />
          <small role="status">{status}</small>
        </div>
        <button aria-label="Novo projeto" onClick={() => setDialog('new')}><Icon name="new" /><span>Novo</span></button>
        <button aria-label="Abrir projeto" onClick={async () => { await flush(); setDialog('open'); }}><Icon name="open" /><span>Abrir</span></button>
        <button aria-label="Salvar" onClick={async () => { await flush(true); notify('Projeto salvo.'); }}><Icon name="save" /><span>Salvar</span></button>
        <button aria-label="Importar ou exportar" onClick={() => setDialog('files')}><Icon name="file" /><span>PNG</span></button>
        <button aria-label="Mais opções" className={pwa.updateReady ? 'on' : ''} onClick={() => setDialog('app')}><Icon name="more" /><span>{pwa.updateReady ? 'Atualizar' : 'Mais'}</span></button>
      </header>

      <div className="viewbar">
        <button aria-label="Desfazer" disabled={!history.past.length} onClick={undo}><Icon name="undo" /></button>
        <button aria-label="Refazer" disabled={!history.future.length} onClick={redo}><Icon name="redo" /></button>
        <button aria-label="Limpar camada" onClick={clearLayer}><Icon name="clear" /></button>
        <span className="grow" />
        <button aria-label="Diminuir zoom" onClick={() => canvas.current!.zoomBy(0.75)}><Icon name="zoomOut" /></button>
        <output aria-label="Zoom">{zoom}%</output>
        <button aria-label="Aumentar zoom" onClick={() => canvas.current!.zoomBy(1.33)}><Icon name="zoomIn" /></button>
        <button aria-label="Ajustar à tela" onClick={() => canvas.current!.fit()}><Icon name="fit" /></button>
        <button aria-label="Mostrar ou esconder grade" aria-pressed={project.grid.visible} className={project.grid.visible ? 'on' : ''}
          onClick={() => amend({ ...project, grid: { ...project.grid, visible: !project.grid.visible } })}><Icon name="grid" /></button>
      </div>

      <nav className="toolbar" aria-label="Ferramentas">
        {TOOLS.map(([id, label]) => (
          <button key={id} className={tool === id ? 'on' : ''} aria-pressed={tool === id} aria-label={label} onClick={() => setTool(id)}>
            <Icon name={id} /><span>{label}</span>
          </button>
        ))}
      </nav>

      <main>
        <CanvasView ref={canvas} project={project} tool={tool} options={options} color={color}
          selection={selection} playing={playing} onStop={stop} onion={onion} onSelection={setSelection} onCommit={onCommit}
          onPick={setColor} onColorUsed={onColorUsed} onNotice={notify} onZoom={setZoom} />
        {toast && <div className="toast" role="alert">{toast}</div>}
      </main>

      <aside className="panels">
        {section('anim', 'Animação', <Timeline project={project} change={(p) => { setSelection(null); change(p); }} amend={amend}
          goFrame={goFrame} goClip={goClip} onAnimations={() => setDialog('anims')} onPreview={() => { setPlaying(null); setDialog('preview'); }} playing={playing} setPlaying={(i) => { setSelection(null); setPlaying(i); }}
          onion={onion} setOnion={changeOnion} onSheet={() => setDialog('sheet')} notify={notify} />)}
        {section('colors', 'Cores', <ColorPanel color={color} setColor={setColor} history={recent} palette={project.palette}
          setPalette={(palette) => amend({ ...project, palette })} notify={notify} />)}
        {section('layers', 'Camadas', <LayersPanel project={project} change={change}
          select={(id) => { setSelection(null); amend({ ...project, activeLayerId: id }); }} />)}
        {section('props', 'Propriedades', <PropertiesPanel project={project} tool={tool} options={options} setOptions={setOptions}
          setProject={amend} selection={selection} clearSelection={() => setSelection(null)} eraseSelection={() => eraseArea(selection)}
          nudge={(x, y) => canvas.current!.nudge(x, y)} />)}
      </aside>

      <nav className="tabs" aria-label="Painéis">
        <button className={panel === 'anim' ? 'on' : ''} aria-expanded={panel === 'anim'} onClick={() => togglePanel('anim')}>Animação</button>
        <button className={panel === 'colors' ? 'on' : ''} aria-expanded={panel === 'colors'} onClick={() => togglePanel('colors')}>
          <span className="dot"><span style={{ background: toHex(color) }} /></span>Cores
        </button>
        <button className={panel === 'layers' ? 'on' : ''} aria-expanded={panel === 'layers'} onClick={() => togglePanel('layers')}>Camadas</button>
        <button className={panel === 'props' ? 'on' : ''} aria-expanded={panel === 'props'} onClick={() => togglePanel('props')}>Propriedades</button>
      </nav>

      {dialog === 'new' && <NewProjectDialog onCreate={openProject} onClose={() => setDialog(null)} />}
      {dialog === 'open' && <OpenDialog currentId={project.id} onOpen={openProject} onDeleted={deleteProject} onClose={() => setDialog(null)} />}
      {dialog === 'app' && <AppMenu project={project} openProject={openProject} beforeUpdate={async () => { await flush(true); }} notify={notify} onClose={() => setDialog(null)} />}
      {dialog === 'files' && <FilesDialog project={project} change={change} openProject={openProject} notify={notify} onClose={() => setDialog(null)} onSheet={() => setDialog('sheet')} />}
      {dialog === 'anims' && <AnimationsDialog project={project} change={(p) => { setSelection(null); change(p); }} goClip={goClip} notify={notify} onClose={() => setDialog(null)} />}
      {dialog === 'preview' && <PreviewDialog project={project} goClip={goClip} onClose={() => setDialog(null)} />}
      {dialog === 'sheet' && <SheetDialog project={project} openProject={openProject} change={change} notify={notify} onClose={() => setDialog(null)} />}
    </div>
  );
}
