/** Área de desenho: renderização, zoom/pan e gestos de ponteiro. */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { categoryOf, renderLayers, shownIn } from '../character/render';
import { GUIDES, PIVOT } from '../character/spec';
import { frameLayers } from '../core/frames';
import { activeLayer } from '../core/project';
import {
  clipRect, composite, drop, floodFill, getPixel, lift, linePoints, paint,
  rectFillPoints, rectFrom, rectOutlinePoints, type Buf, type Floating, type Point,
} from '../core/raster';
import type { Project, Rect, RGBA, ToolId, ToolOptions } from '../core/types';

export interface OnionSettings { enabled: boolean; before: boolean; after: boolean; opacity: number }

export interface CanvasHandle {
  zoomBy: (factor: number) => void;
  fit: () => void;
  nudge: (dx: number, dy: number) => void;
}

interface Props {
  project: Project;
  tool: ToolId;
  options: ToolOptions;
  color: RGBA;
  playing: number | null; // quadro exibido durante a reprodução
  onStop: () => void;
  onion: OnionSettings;
  guides: boolean;
  pivot: boolean;
  selection: Rect | null;
  onSelection: (r: Rect | null) => void;
  onCommit: (layerId: string, data: Buf) => void;
  onPick: (c: RGBA) => void;
  onColorUsed: () => void;
  onNotice: (msg: string) => void;
  onZoom: (percent: number) => void;
}

interface Gesture {
  kind: 'draw' | 'shape' | 'select' | 'move' | 'pan' | 'pick';
  pointerId: number;
  start: Point;
  last: Point;
  screen: Point;
  layerId: string;
  buf?: Buf;
  done?: Uint8Array;
  floating?: Floating;
  origin?: Rect;
  prevSelection: Rect | null;
  moved: boolean;
}

const MIN_SCALE = 1;
const MAX_SCALE = 128;

export const CanvasView = forwardRef<CanvasHandle, Props>(function CanvasView(props, ref) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sprite = useRef(document.createElement('canvas'));
  const tinted = useRef(document.createElement('canvas'));
  // escala = pixels físicos da tela por pixel do sprite (inteira = nítida)
  const view = useRef({ scale: 8, x: 0, y: 0 });
  // Enquanto a pessoa não mexer no zoom ou na posição, o desenho segue o espaço disponível.
  const autoFit = useRef(true);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ dist: number; mid: Point; scale: number } | null>(null);
  const preview = useRef<{ layerId: string; data: Buf } | null>(null);
  const previewSel = useRef<Rect | null | undefined>(undefined);
  // Mantém o conteúdo movido separado do fundo enquanto a seleção existir.
  const floating = useRef<{ f: Floating; layerId: string; result: Buf } | null>(null);
  const spaceDown = useRef(false);
  const frame = useRef(0);
  const latest = useRef(props);
  latest.current = props;
  const [, setSize] = useState(0);

  const draw = useCallback(() => {
    frame.current = 0;
    const cv = canvas.current!;
    const ctx = cv.getContext('2d')!;
    const { project: p, selection } = latest.current;
    const { scale, x, y } = view.current;
    const dpr = window.devicePixelRatio || 1;

    const { playing, onion } = latest.current;
    const layers = playing !== null && playing < p.frames.length ? frameLayers(p, playing)
      : preview.current
      ? p.layers.map((l) => (l.id === preview.current!.layerId ? { ...l, data: preview.current!.data } : l))
      : p.layers;
    const s = sprite.current;
    if (s.width !== p.width || s.height !== p.height) { s.width = p.width; s.height = p.height; }
    s.getContext('2d')!.putImageData(new ImageData(composite(renderLayers(p, layers), p.width, p.height) as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = false;
    const ox = Math.round(x), oy = Math.round(y);
    const w = p.width * scale, h = p.height * scale;

    // Xadrez de transparência, desenhado apenas na área visível.
    const cell = Math.round(8 * dpr);
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, w, h);
    ctx.clip();
    ctx.fillStyle = '#d8d8d8';
    ctx.fillRect(ox, oy, w, h);
    ctx.fillStyle = '#b4b4b4';
    for (let cy = Math.max(0, Math.floor(-oy / cell)); cy * cell < Math.min(h, cv.height - oy); cy++)
      for (let cx = Math.max(0, Math.floor(-ox / cell)); cx * cell < Math.min(w, cv.width - ox); cx++)
        if ((cx + cy) % 2) ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
    ctx.restore();

    // Onion skin: quadros vizinhos tingidos (vermelho = anterior, azul = próximo).
    if (onion.enabled && playing === null && p.frames.length > 1) {
      const t = tinted.current;
      if (t.width !== p.width || t.height !== p.height) { t.width = p.width; t.height = p.height; }
      const n = p.frames.length;
      for (const [show, step, tint] of [[onion.before, -1, [230, 40, 40]], [onion.after, 1, [30, 90, 240]]] as const) {
        let i = p.frame + step;
        if (p.loop) i = (i + n) % n;
        if (!show || i < 0 || i >= n || i === p.frame) continue;
        const data = composite(renderLayers(p, frameLayers(p, i)), p.width, p.height);
        for (let k = 0; k < data.length; k += 4) for (let c = 0; c < 3; c++) data[k + c] = data[k + c] * 0.35 + tint[c] * 0.65;
        t.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0);
        ctx.globalAlpha = onion.opacity;
        ctx.drawImage(t, ox, oy, w, h);
        ctx.globalAlpha = 1;
      }
    }
    ctx.drawImage(s, ox, oy, w, h);

    // A máscara de cabelo não faz parte do desenho: aparece em magenta só enquanto é editada.
    const mask = layers.find((l) => l.id === p.activeLayerId && l.maskFor);
    if (mask && playing === null) {
      ctx.fillStyle = '#ff2fd080';
      for (let k = 3; k < mask.data.length; k += 4) if (mask.data[k]) {
        const i = (k - 3) / 4;
        ctx.fillRect(ox + (i % p.width) * scale, oy + Math.floor(i / p.width) * scale, scale, scale);
      }
    }

    const g = p.grid;
    if (g.visible && scale * Math.min(g.w, g.h) >= 4) {
      ctx.fillStyle = g.color;
      ctx.globalAlpha = 0.6;
      for (let i = g.w; i < p.width; i += g.w) ctx.fillRect(ox + i * scale, oy, 1, h);
      for (let j = g.h; j < p.height; j += g.h) ctx.fillRect(ox, oy + j * scale, w, 1);
      ctx.globalAlpha = 1;
    }
    // Guias anatômicas e pivot da especificação (só na tela).
    if (p.character && latest.current.guides) {
      ctx.fillStyle = '#0088aacc';
      for (const g of GUIDES) if (g.from > 0) ctx.fillRect(ox, oy + g.from * scale, w, Math.max(1, Math.round(dpr)));
    }
    if (p.character && latest.current.pivot) {
      const px = ox + PIVOT.x * scale, py = oy + PIVOT.y * scale, r = 8 * dpr, t = Math.max(2, Math.round(2 * dpr));
      ctx.fillStyle = '#e0007a';
      ctx.fillRect(px - r, py - t / 2, r * 2, t);
      ctx.fillRect(px - t / 2, py - r, t, r * 2);
    }
    cv.dataset.guides = String(!!p.character && latest.current.guides);
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox - 0.5, oy - 0.5, w + 1, h + 1);

    const sel = playing !== null ? null : previewSel.current !== undefined ? previewSel.current : selection;
    if (sel) {
      const r = [ox + sel.x * scale + 0.5, oy + sel.y * scale + 0.5, sel.w * scale - 1, sel.h * scale - 1] as const;
      ctx.lineWidth = Math.max(1, Math.round(dpr));
      ctx.strokeStyle = '#000';
      ctx.strokeRect(...r);
      ctx.setLineDash([4 * dpr, 4 * dpr]);
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(...r);
      ctx.setLineDash([]);
    }
    // Usado pelos testes automatizados e para depuração.
    cv.dataset.frame = String(playing ?? p.frame);
    cv.dataset.view = JSON.stringify({ scale: scale / dpr, x: ox / dpr, y: oy / dpr });
  }, []);

  const redraw = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  const reportZoom = () => latest.current.onZoom(Math.round((view.current.scale / (window.devicePixelRatio || 1)) * 100));

  const fit = useCallback(() => {
    const cv = canvas.current!;
    const { width, height } = latest.current.project;
    const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.floor(Math.min(cv.width / width, cv.height / height) * 0.92)));
    view.current = { scale: s, x: (cv.width - width * s) / 2, y: (cv.height - height * s) / 2 };
    autoFit.current = true;
    reportZoom();
    redraw();
  }, [redraw]);

  /** Zoom mantendo fixo o ponto `c` (pixels físicos do canvas). */
  const zoomAt = useCallback((scale: number, c: Point) => {
    autoFit.current = false;
    const v = view.current;
    const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(scale)));
    v.x = c.x - ((c.x - v.x) / v.scale) * s;
    v.y = c.y - ((c.y - v.y) / v.scale) * s;
    v.scale = s;
    reportZoom();
    redraw();
  }, [redraw]);

  /** Move a seleção (ou a camada inteira) e devolve o novo estado. */
  const startFloating = (): Floating | null => {
    const { project: p, selection } = latest.current;
    const layer = activeLayer(p);
    const cached = floating.current;
    if (cached && cached.layerId === layer.id && cached.result === layer.data && selection &&
        selection.x === cached.f.rect.x && selection.y === cached.f.rect.y &&
        selection.w === cached.f.rect.w && selection.h === cached.f.rect.h) return cached.f;
    return lift(layer.data, p.width, p.height, selection ?? { x: 0, y: 0, w: p.width, h: p.height });
  };

  const finishMove = (f: Floating, dx: number, dy: number, layerId: string, hadSelection: boolean) => {
    const { project: p, onCommit, onSelection } = latest.current;
    const moved: Floating = { ...f, rect: { ...f.rect, x: f.rect.x + dx, y: f.rect.y + dy } };
    const result = drop(moved, p.width, p.height);
    onCommit(layerId, result);
    if (hadSelection) {
      floating.current = { f: moved, layerId, result };
      onSelection(moved.rect);
    }
  };

  const editable = () => {
    const p = latest.current.project;
    const l = activeLayer(p);
    const shown = shownIn(p, l, p.dir);
    if (l.locked) latest.current.onNotice('A camada ativa está bloqueada.');
    else if (!l.visible) latest.current.onNotice(l.piece ? `Vista a peça "${l.name}" para editá-la.` : 'A camada ativa está oculta.');
    else if (!shown) latest.current.onNotice(`${categoryOf(p, l)?.label} não aparecem nesta direção (definido na especificação).`);
    return !l.locked && l.visible && shown;
  };

  useImperativeHandle(ref, () => ({
    fit,
    zoomBy: (factor) => {
      const cv = canvas.current!;
      const s = view.current.scale;
      const next = factor > 1 ? Math.max(s + 1, Math.round(s * factor)) : Math.min(s - 1, Math.round(s * factor));
      zoomAt(next, { x: cv.width / 2, y: cv.height / 2 });
    },
    nudge: (dx, dy) => {
      if (!editable()) return;
      const f = startFloating();
      if (f) finishMove(f, dx, dy, activeLayer(latest.current.project).id, !!latest.current.selection);
    },
  }), [fit, zoomAt]);

  // Ajusta o canvas físico ao contêiner.
  useEffect(() => {
    const el = wrap.current!;
    let first = true;
    const ro = new ResizeObserver(() => {
      const cv = canvas.current!;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
      const dw = w - cv.width, dh = h - cv.height;
      cv.width = w;
      cv.height = h;
      if (first || autoFit.current) { first = false; fit(); draw(); }
      else { view.current.x += dw / 2; view.current.y += dh / 2; draw(); }
      setSize(w + h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw, fit]);

  useLayoutEffect(() => { floating.current = null; fit(); }, [props.project.id, fit]);
  useEffect(redraw, [props.project, props.selection, props.playing, props.onion, props.guides, props.pivot, redraw]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDown.current = e.type === 'keydown';
    };
    const el = canvas.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const s = view.current.scale;
      zoomAt(e.deltaY < 0 ? Math.max(s + 1, s * 1.2) : Math.min(s - 1, s / 1.2),
        { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr });
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      el.removeEventListener('wheel', wheel);
    };
  }, [zoomAt]);

  const screenPoint = (e: React.PointerEvent): Point => {
    const r = canvas.current!.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr };
  };
  const pixelAt = (s: Point): Point => ({
    x: Math.floor((s.x - Math.round(view.current.x)) / view.current.scale),
    y: Math.floor((s.y - Math.round(view.current.y)) / view.current.scale),
  });

  const pick = (pt: Point) => {
    const { project: p, options, onPick } = latest.current;
    if (pt.x < 0 || pt.y < 0 || pt.x >= p.width || pt.y >= p.height) return;
    const buf = options.pickAll ? composite(renderLayers(p), p.width, p.height) : activeLayer(p).data;
    const c = getPixel(buf, p.width, pt.x, pt.y);
    if (c[3] > 0) onPick(c);
  };

  /** Atualiza a pré-visualização do gesto em andamento. */
  const update = (g: Gesture, pt: Point) => {
    const { project: p, tool, options, color, selection } = latest.current;
    if (g.kind === 'draw') {
      paint(g.buf!, p.width, p.height, linePoints(g.last, pt), options.size,
        tool === 'eraser' ? null : color, options.blend, selection, g.done!);
    } else if (g.kind === 'shape') {
      const base = p.layers.find((l) => l.id === g.layerId)!.data;
      g.buf = base.slice();
      const pts = tool === 'line' ? linePoints(g.start, pt)
        : tool === 'rect' ? rectOutlinePoints(g.start, pt)
        : rectFillPoints(g.start, pt, p.width, p.height);
      paint(g.buf, p.width, p.height, pts, tool === 'rectFill' ? 1 : options.size,
        color, options.blend, selection, new Uint8Array(p.width * p.height));
      preview.current = { layerId: g.layerId, data: g.buf };
    } else if (g.kind === 'select') {
      previewSel.current = clipRect(rectFrom(g.start, pt), p.width, p.height);
    } else if (g.kind === 'move') {
      const f = g.floating!;
      const r = { ...f.rect, x: f.rect.x + pt.x - g.start.x, y: f.rect.y + pt.y - g.start.y };
      preview.current = { layerId: g.layerId, data: drop({ ...f, rect: r }, p.width, p.height) };
      if (selection) previewSel.current = r;
    }
  };

  const reset = () => {
    gesture.current = null;
    preview.current = null;
    previewSel.current = undefined;
    redraw();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    // Tocar na imagem durante a reprodução só pausa.
    if (latest.current.playing !== null) return latest.current.onStop();
    try { canvas.current!.setPointerCapture(e.pointerId); } catch { /* ponteiro já encerrado */ }
    const s = screenPoint(e);
    pointers.current.set(e.pointerId, s);
    if (pointers.current.size === 2) {
      // Segundo dedo: cancela o traço e passa a fazer pinça (zoom + pan).
      reset();
      const [a, b] = [...pointers.current.values()];
      pinch.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        scale: view.current.scale,
      };
      return;
    }
    if (pointers.current.size > 1 || pinch.current) return;

    const { project: p, tool, options, color, selection } = latest.current;
    const pt = pixelAt(s);
    const layer = activeLayer(p);
    const base = { pointerId: e.pointerId, start: pt, last: pt, screen: s, layerId: layer.id, prevSelection: selection, moved: false };

    if (tool === 'pan' || e.button === 1 || e.button === 2 || spaceDown.current) {
      gesture.current = { ...base, kind: 'pan' };
    } else if (tool === 'picker') {
      gesture.current = { ...base, kind: 'pick' };
      pick(pt);
    } else if (tool === 'select') {
      gesture.current = { ...base, kind: 'select' };
      update(gesture.current, pt);
    } else if (editable()) {
      if (tool === 'fill') {
        if (pt.x < 0 || pt.y < 0 || pt.x >= p.width || pt.y >= p.height) return;
        // O preenchimento é aplicado ao soltar, para a pinça poder cancelá-lo.
        gesture.current = { ...base, kind: 'shape', buf: floodFill(layer.data, p.width, p.height, pt.x, pt.y, color, options.blend, options.contiguous, selection) };
        preview.current = { layerId: layer.id, data: gesture.current.buf! };
      } else if (tool === 'move') {
        const f = startFloating();
        if (f) gesture.current = { ...base, kind: 'move', floating: f };
      } else if (tool === 'pencil' || tool === 'eraser') {
        const buf = layer.data.slice();
        gesture.current = { ...base, kind: 'draw', buf, done: new Uint8Array(p.width * p.height) };
        preview.current = { layerId: layer.id, data: buf };
        update(gesture.current, pt);
      } else {
        gesture.current = { ...base, kind: 'shape' };
        update(gesture.current, pt);
      }
    }
    redraw();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const s = screenPoint(e);
    pointers.current.set(e.pointerId, s);
    if (pinch.current) {
      if (pointers.current.size < 2) return;
      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      autoFit.current = false;
      view.current.x += mid.x - pinch.current.mid.x;
      view.current.y += mid.y - pinch.current.mid.y;
      pinch.current.mid = mid;
      zoomAt(pinch.current.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist), mid);
      return;
    }
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (g.kind === 'pan') {
      autoFit.current = false;
      view.current.x += s.x - g.screen.x;
      view.current.y += s.y - g.screen.y;
      g.screen = s;
    } else {
      const pt = pixelAt(s);
      if (pt.x === g.last.x && pt.y === g.last.y) return;
      g.moved = true;
      if (g.kind === 'pick') pick(pt);
      else if (latest.current.tool !== 'fill') update(g, pt);
      g.last = pt;
    }
    redraw();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pinch.current) {
      if (pointers.current.size === 0) pinch.current = null;
      return;
    }
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const { project: p, tool, onCommit, onSelection, onColorUsed } = latest.current;
    if (e.type !== 'pointercancel') {
      if (g.kind === 'draw' || g.kind === 'shape') {
        const original = p.layers.find((l) => l.id === g.layerId)!.data;
        if (g.buf!.some((v, i) => v !== original[i])) {
          onCommit(g.layerId, g.buf!);
          if (tool !== 'eraser') onColorUsed();
        }
      } else if (g.kind === 'select') {
        // Um toque sem arrastar desfaz a seleção.
        floating.current = null;
        onSelection(g.moved ? previewSel.current ?? null : null);
      } else if (g.kind === 'move') {
        const dx = g.last.x - g.start.x, dy = g.last.y - g.start.y;
        if (dx || dy) finishMove(g.floating!, dx, dy, g.layerId, !!g.prevSelection);
      }
    }
    reset();
  };

  return (
    <div className="canvas-wrap" ref={wrap}>
      <canvas
        ref={canvas}
        aria-label="Área de desenho"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
});
