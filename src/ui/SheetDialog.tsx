/** Importação de spritesheet com divisão em células e pré-visualização. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { appendFrames, MAX_FRAMES, MAX_PROJECT_BYTES, roomFor, selectFrame, newFrame } from '../core/frames';
import { decodePNG, MAX_SIZE, type RawImage } from '../core/png';
import { activeLayer, createProject } from '../core/project';
import { gridSize, MAX_SHEET, slice, suggestCell } from '../core/spritesheet';
import type { Project } from '../core/types';
import { Modal } from './dialogs';

interface Props {
  project: Project;
  openProject: (p: Project) => void;
  change: (p: Project) => void;
  notify: (m: string) => void;
  onClose: () => void;
}

export function SheetDialog({ project: p, openProject, change, notify, onClose }: Props) {
  const [sheet, setSheet] = useState<{ name: string; img: RawImage } | null>(null);
  const [f, setF] = useState({ w: '48', h: '64', margin: '0', spacing: '0' });
  const [skipEmpty, setSkipEmpty] = useState(true);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const int = (v: string) => (/^\d+$/.test(v) ? +v : -1);
  const options = { w: int(f.w), h: int(f.h), margin: int(f.margin), spacing: int(f.spacing), skipEmpty };
  const validCell = options.w >= 1 && options.h >= 1 && options.w <= MAX_SIZE && options.h <= MAX_SIZE && options.margin >= 0 && options.spacing >= 0;
  const grid = sheet && validCell ? gridSize(sheet.img, options) : null;
  const tooMany = !!grid && grid.cols * grid.rows > 4096;
  const cells = useMemo(() => (sheet && validCell && !tooMany ? slice(sheet.img, options) : []),
    [sheet, f.w, f.h, f.margin, f.spacing, skipEmpty, tooMany]);
  const fitsNew = cells.length >= 1 && cells.length <= MAX_FRAMES && cells.length * options.w * options.h * 4 <= MAX_PROJECT_BYTES;
  const sameSize = options.w === p.width && options.h === p.height;

  const read = async (file: File) => {
    setError('');
    try {
      const img = decodePNG(new Uint8Array(await file.arrayBuffer()), MAX_SHEET);
      const s = suggestCell(img, p.width, p.height);
      setSheet({ name: file.name.replace(/\.png$/i, ''), img });
      setF({ w: String(s.w), h: String(s.h), margin: '0', spacing: '0' });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Pré-visualização com as linhas de corte.
  useEffect(() => {
    if (!sheet || !canvas.current) return;
    const { img } = sheet;
    const cv = canvas.current;
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext('2d')!;
    ctx.putImageData(new ImageData(img.data.slice() as Uint8ClampedArray<ArrayBuffer>, img.width, img.height), 0, 0);
    if (!grid || tooMany) return;
    ctx.strokeStyle = '#ff2d95';
    ctx.lineWidth = Math.max(1, Math.round(img.width / 320));
    for (let r = 0; r < grid.rows; r++)
      for (let c = 0; c < grid.cols; c++)
        ctx.strokeRect(options.margin + c * (options.w + options.spacing), options.margin + r * (options.h + options.spacing), options.w, options.h);
  });

  const asProject = () => {
    const project = createProject(sheet!.name, options.w, options.h, p.palette);
    const layer = { ...project.layers[0], data: cells[0] };
    const frames = cells.map((data, i) => newFrame(i ? { [layer.id]: data } : {}));
    openProject(selectFrame({ ...project, layers: [layer], frames }, 0));
    notify(`${cells.length} quadro(s) importado(s).`);
  };

  const append = () => {
    if (activeLayer(p).locked) return setError('A camada ativa está bloqueada.');
    if (!roomFor(p, cells.length)) return setError('Os quadros ultrapassam o limite do projeto.');
    change(appendFrames(p, cells));
    notify(`${cells.length} quadro(s) adicionado(s).`);
    onClose();
  };

  const field = (key: keyof typeof f, label: string) => (
    <label className="field grow">{label}
      <input type="number" inputMode="numeric" min={0} value={f[key]} aria-label={label} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </label>
  );

  return (
    <Modal title="Importar spritesheet" onClose={onClose}>
      <button onClick={() => input.current!.click()}>Escolher PNG…</button>
      <input ref={input} hidden type="file" accept="image/png,.png" data-testid="sheet-file"
        onChange={(e) => { const file = e.target.files?.[0]; if (file) read(file); e.target.value = ''; }} />
      {sheet && (
        <>
          <p className="muted">{sheet.name}: {sheet.img.width}×{sheet.img.height} px. O tamanho da célula é um palpite: confira as linhas.</p>
          <canvas ref={canvas} className="sheet-preview" />
          <div className="row">{field('w', 'Célula L')}{field('h', 'Célula A')}</div>
          <div className="row">{field('margin', 'Margem')}{field('spacing', 'Espaço')}</div>
          <label className="check"><input type="checkbox" checked={skipEmpty} onChange={(e) => setSkipEmpty(e.target.checked)} /> Ignorar células vazias</label>
          <p role="status">{grid ? `${grid.cols} coluna(s) × ${grid.rows} linha(s) · ${cells.length} quadro(s)` : 'Valores inválidos.'}</p>
          {grid && !fitsNew && <p className="error">A divisão precisa resultar em 1 a {MAX_FRAMES} quadros.</p>}
          <button className="primary" disabled={!fitsNew} onClick={asProject}>Criar novo projeto</button>
          <button disabled={!fitsNew || !sameSize} onClick={append}>Adicionar ao projeto atual</button>
          {!sameSize && <p className="muted">Para adicionar ao atual, a célula precisa ser {p.width}×{p.height}.</p>}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </Modal>
  );
}
