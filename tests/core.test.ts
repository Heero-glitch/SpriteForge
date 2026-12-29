import { describe, expect, it } from 'vitest';
import * as an from '../src/core/anims';
import * as fr from '../src/core/frames';
import { slice, suggestCell } from '../src/core/spritesheet';
import { strToU8, zipSync } from 'fflate';
import { exportProject, importProject } from '../src/core/backup';
import { parseHex, toHex } from '../src/core/color';
import * as hist from '../src/core/history';
import { decodePNG, encodePNG } from '../src/core/png';
import * as proj from '../src/core/project';
import * as r from '../src/core/raster';
import type { RGBA } from '../src/core/types';

const RED: RGBA = [255, 0, 0, 255];
const opaque = (b: r.Buf) => b.filter((v, i) => i % 4 === 3 && v > 0).length;

describe('pixels', () => {
  it('linha Bresenham inclui as pontas, sem buracos', () => {
    const pts = r.linePoints({ x: 0, y: 0 }, { x: 7, y: 3 });
    expect(pts).toHaveLength(8);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[7]).toEqual({ x: 7, y: 3 });
  });
  it('contorno e preenchido têm a contagem exata', () => {
    expect(r.rectOutlinePoints({ x: 1, y: 1 }, { x: 4, y: 3 })).toHaveLength(10);
    expect(r.rectFillPoints({ x: 4, y: 3 }, { x: 1, y: 1 }, 8, 8)).toHaveLength(12);
  });
  it('pincel respeita bordas e seleção', () => {
    const b = r.createBuffer(4, 4);
    r.paint(b, 4, 4, [{ x: 0, y: 0 }], 3, RED, true, null, new Uint8Array(16));
    expect(opaque(b)).toBe(4);
    const c = r.createBuffer(4, 4);
    r.paint(c, 4, 4, r.linePoints({ x: 0, y: 1 }, { x: 3, y: 1 }), 1, RED, true, { x: 1, y: 0, w: 2, h: 4 }, new Uint8Array(16));
    expect(opaque(c)).toBe(2);
  });
  it('alfa não acumula no mesmo traço', () => {
    const b = r.createBuffer(2, 1);
    const done = new Uint8Array(2);
    for (let i = 0; i < 3; i++) r.paint(b, 2, 1, [{ x: 0, y: 0 }], 1, [0, 0, 0, 100], true, null, done);
    expect(b[3]).toBe(100);
  });
  it('borracha zera o pixel', () => {
    const b = new Uint8ClampedArray([1, 2, 3, 255]);
    r.paint(b, 1, 1, [{ x: 0, y: 0 }], 1, null, true, null, new Uint8Array(1));
    expect([...b]).toEqual([0, 0, 0, 0]);
  });
  it('balde não vaza pela diagonal e tem modo global', () => {
    const b = r.createBuffer(3, 3);
    r.paint(b, 3, 3, [{ x: 1, y: 0 }, { x: 0, y: 1 }], 1, RED, false, null, new Uint8Array(9));
    expect(opaque(r.floodFill(b, 3, 3, 0, 0, RED, false, true, null))).toBe(3);
    expect(opaque(r.floodFill(b, 3, 3, 0, 0, RED, false, false, null))).toBe(9);
  });
  it('mover não destrói o fundo enquanto flutua', () => {
    const b = r.createBuffer(4, 1);
    b.set(RED, 0);
    b.set([0, 255, 0, 255], 8);
    const f = r.lift(b, 4, 1, { x: 0, y: 0, w: 1, h: 1 });
    const over = r.drop({ ...f, rect: { ...f.rect, x: 2 } }, 4, 1);
    expect([...over.slice(8, 12)]).toEqual(RED);
    const away = r.drop({ ...f, rect: { ...f.rect, x: 3 } }, 4, 1);
    expect([...away.slice(8, 12)]).toEqual([0, 255, 0, 255]);
  });
  it('composta aplica opacidade e visibilidade', () => {
    const top = proj.createLayer('a', 1, 1, new Uint8ClampedArray(RED));
    expect(r.composite([{ ...top, opacity: 0.5 }], 1, 1)[3]).toBe(128);
    expect(r.composite([{ ...top, visible: false }], 1, 1)[3]).toBe(0);
  });
});

describe('PNG', () => {
  it('ida e volta preserva todos os bytes, inclusive alfa baixo', () => {
    const data = new Uint8ClampedArray(48 * 64 * 4);
    for (let i = 0; i < data.length; i++) data[i] = (i * 37 + (i >> 5)) & 255;
    const back = decodePNG(encodePNG({ width: 48, height: 64, data }));
    expect([back.width, back.height]).toEqual([48, 64]);
    expect(Buffer.from(back.data).equals(Buffer.from(data))).toBe(true);
  });
  it('recusa arquivo que não é PNG', () => {
    expect(() => decodePNG(new Uint8Array([1, 2, 3]))).toThrow();
  });
});

describe('camadas e histórico', () => {
  it('criar, duplicar, reordenar, excluir', () => {
    let p = proj.createProject('t');
    expect([p.width, p.height]).toEqual([48, 64]);
    p = proj.addLayer(p);
    p = proj.duplicateLayer(p, p.activeLayerId);
    expect(p.layers).toHaveLength(3);
    expect(p.layers[2].data).not.toBe(p.layers[1].data);
    const id = p.activeLayerId;
    p = proj.moveLayer(p, id, -1);
    expect(p.layers[1].id).toBe(id);
    expect(proj.deleteLayer(proj.updateLayer(p, id, { locked: true }), id).layers).toHaveLength(3);
    expect(proj.deleteLayer(p, id).layers).toHaveLength(2);
  });
  it('desfaz e refaz mantendo preferências', () => {
    const p = proj.createProject('t');
    let h = hist.commit(hist.initHistory(p), proj.addLayer(p));
    h = hist.amend(h, { ...h.present, name: 'novo' });
    h = hist.undo(h);
    expect(h.present.layers).toHaveLength(1);
    expect(h.present.name).toBe('novo');
    expect(hist.redo(h).present.layers).toHaveLength(2);
  });
  it('limita o número de passos', () => {
    let h = hist.initHistory(proj.createProject('t', 4, 4));
    for (let i = 0; i < 130; i++) h = hist.commit(h, { ...h.present });
    expect(h.past).toHaveLength(hist.MAX_STEPS);
  });
});

it('hexadecimal com alfa', () => {
  expect(parseHex('#ff000080')).toEqual([255, 0, 0, 128]);
  expect(toHex([255, 0, 0, 255])).toBe('#FF0000');
  expect(parseHex('xyz')).toBeNull();
});

describe('cópia de projeto', () => {
  it('ida e volta mantém camadas e pixels', () => {
    let p = proj.addLayer(proj.createProject('Peão', 5, 7));
    p.layers[1].data.set([10, 20, 30, 40], 0);
    p = proj.updateLayer(p, p.layers[1].id, { opacity: 0.5, locked: true });
    const q = importProject(exportProject(p));
    expect([q.name, q.width, q.height, q.layers.length]).toEqual(['Peão', 5, 7, 2]);
    expect([...q.layers[1].data.slice(0, 4)]).toEqual([10, 20, 30, 40]);
    expect([q.layers[1].opacity, q.layers[1].locked]).toEqual([0.5, true]);
    expect(q.id).not.toBe(p.id);
  });
  it('recusa zip qualquer', () => {
    expect(() => importProject(new Uint8Array([1, 2, 3]))).toThrow(/cópia/);
  });
});

describe('quadros', () => {
  const paint = (p: ReturnType<typeof proj.createProject>, v: number) => {
    const data = p.layers[0].data.slice();
    data.set([v, 0, 0, 255], 0);
    return proj.updateLayer(p, p.layers[0].id, { data });
  };
  const reds = (p: ReturnType<typeof proj.createProject>) => p.frames.map((_, i) => fr.frameLayers(p, i)[0].data[0]);

  it('cada quadro tem os próprios pixels', () => {
    let p = paint(proj.createProject('a', 4, 4), 1);
    p = paint(fr.addFrame(p), 2);
    p = paint(fr.duplicateFrame(p), 3);
    expect(reds(p)).toEqual([1, 2, 3]);
    p = fr.moveFrame(p, -1);
    expect([reds(p), p.frame]).toEqual([[1, 3, 2], 1]);
    expect(reds(fr.selectFrame(p, 2))).toEqual([1, 3, 2]);
    expect(reds(fr.deleteFrame(p))).toEqual([1, 2]);
  });
  it('duplicar camada copia todos os quadros', () => {
    let p = paint(proj.createProject('a', 4, 4), 1);
    p = paint(fr.addFrame(p), 2);
    p = proj.duplicateLayer(p, p.layers[0].id);
    expect(fr.frameLayers(p, 0)[1].data[0]).toBe(1);
    expect(p.layers[1].data[0]).toBe(2);
  });
  it('desfazer e refazer entre quadros', () => {
    const start = proj.createProject('a', 4, 4);
    let h = hist.commit(hist.initHistory(start), paint(start, 1));
    h = hist.commit(h, fr.addFrame(h.present));
    h = hist.commit(h, paint(h.present, 2));
    h = hist.amend(h, fr.selectFrame(h.present, 0));
    h = hist.undo(h);
    expect([h.present.frame, reds(h.present)]).toEqual([1, [1, 0]]);
    h = hist.redo(h);
    expect([h.present.frame, reds(h.present)]).toEqual([1, [1, 2]]);
  });
  it('migra projeto da Fase 1', () => {
    const { frames, frame, fps, loop, anims, anim, dir, ...old } = paint(proj.createProject('v1', 4, 4), 9);
    const p = fr.migrate({ ...old, version: 1 } as never);
    expect([p.version, p.frames.length, p.frame, p.fps, p.layers[0].data[0]]).toEqual([3, 1, 0, 8, 9]);
  });
  it('cópia do projeto guarda a animação', () => {
    let p = paint(proj.createProject('a', 4, 4), 1);
    p = { ...paint(fr.addFrame(p), 2), fps: 12, loop: false };
    const q = importProject(exportProject(p));
    expect([reds(q), q.frame, q.fps, q.loop]).toEqual([[1, 2], 1, 12, false]);
  });
  it('abre cópia da Fase 1', () => {
    const png = encodePNG({ width: 2, height: 2, data: new Uint8ClampedArray(16).fill(7) });
    const meta = { format: 'spriteforge', version: 1, name: 'velho', width: 2, height: 2, layers: [{ file: 'camadas/01.png', name: 'c' }] };
    const q = importProject(zipSync({ 'projeto.json': strToU8(JSON.stringify(meta)), 'camadas/01.png': png }));
    expect([q.frames.length, q.layers[0].data[0]]).toEqual([1, 7]);
  });
});

describe('spritesheet', () => {
  // 3 células 8x8 em linha; a do meio vazia
  const data = new Uint8ClampedArray(24 * 8 * 4);
  data.set([1, 0, 0, 255], (3 * 24 + 3) * 4);
  data.set([3, 0, 0, 255], (3 * 24 + 19) * 4);
  const img = { width: 24, height: 8, data };
  it('corta em ordem e ignora vazias', () => {
    const all = slice(img, { w: 8, h: 8, margin: 0, spacing: 0, skipEmpty: false });
    expect(all).toHaveLength(3);
    expect(all[0][(3 * 8 + 3) * 4]).toBe(1);
    expect(slice(img, { w: 8, h: 8, margin: 0, spacing: 0, skipEmpty: true })).toHaveLength(2);
  });
  it('respeita margem e espaçamento', () => {
    expect(slice({ width: 20, height: 11, data: new Uint8ClampedArray(880) }, { w: 8, h: 9, margin: 1, spacing: 2, skipEmpty: false })).toHaveLength(2);
  });
  it('sugere a célula', () => {
    expect(suggestCell(img, 8, 8)).toEqual({ w: 8, h: 8 });
  });
});

describe('animações e direções', () => {
  const paint = (p: ReturnType<typeof proj.createProject>, v: number, x = 0) => {
    const data = p.layers[0].data.slice();
    data.set([v, 0, 0, 255], x * 4);
    return proj.updateLayer(p, p.layers[0].id, { data });
  };
  const red = (p: ReturnType<typeof proj.createProject>, x = 0) => p.layers[0].data[x * 4];
  const base = () => paint(proj.createProject('a', 4, 4), 1);

  it('cada direção tem os próprios quadros', () => {
    let p = an.selectClip(base(), 0, 'N');
    expect([red(p), p.frames.length]).toEqual([0, 1]);
    p = fr.addFrame(paint(p, 2));
    p = an.selectClip(p, 0, 'S');
    expect([red(p), p.frames.length]).toEqual([1, 1]);
    p = an.selectClip(p, 0, 'N');
    expect([red(p), p.frames.length, an.hasArt(p, 0, 'S'), an.hasArt(p, 0, 'L')]).toEqual([2, 2, true, false]);
  });

  it('cada animação tem o próprio FPS e loop', () => {
    let p: ReturnType<typeof proj.createProject> = { ...base(), fps: 12, loop: false };
    p = an.addAnim(p);
    expect([p.anim, p.fps, p.loop, red(p)]).toEqual([1, 8, true, 0]);
    p = an.selectClip(p, 0, 'S');
    expect([p.fps, p.loop, red(p)]).toEqual([12, false, 1]);
  });

  it('duplica, reordena, renomeia e exclui animações', () => {
    let p = an.duplicateAnim(base(), 0);
    expect([p.anims.map((a) => a.name), p.anim, red(p)]).toEqual([['Animação 1', 'Animação 1 cópia'], 1, 1]);
    p = an.renameAnim(paint(p, 5), 1, ' andar ');
    p = an.moveAnim(p, 1, -1);
    expect([p.anims[0].name, p.anim, red(p)]).toEqual(['andar', 0, 5]);
    p = an.deleteAnim(p, 0);
    expect([p.anims.length, p.anim, red(p)]).toEqual([1, 0, 1]);
    expect(an.deleteAnim(p, 0)).toBe(p);
  });

  it('copia espelhado de outra direção sem alterar a origem', () => {
    let p = an.selectClip(base(), 0, 'L');
    p = an.selectClip(paint(p, 7, 0), 0, 'O');
    p = an.copyDirection(p, 'L', true);
    expect([red(p, 0), red(p, 3)]).toEqual([0, 7]);
    expect(red(an.selectClip(p, 0, 'L'), 0)).toBe(7);
    expect(an.copyDirection(p, 'N', false)).toBe(p);
  });

  it('duplicar camada alcança todas as direções', () => {
    let p = an.selectClip(base(), 0, 'N');
    p = proj.duplicateLayer(p, p.layers[0].id);
    p = an.selectClip(p, 0, 'S');
    expect(p.layers[1].data[0]).toBe(1);
  });

  it('desfazer e refazer mesmo depois de trocar de animação', () => {
    const start = base();
    let h = hist.commit(hist.initHistory(start), paint(start, 2));
    h = hist.commit(h, an.addAnim(h.present));
    h = hist.commit(h, paint(h.present, 9));
    h = hist.amend(h, an.selectClip(h.present, 0, 'S'));
    h = hist.amend(h, { ...h.present, fps: 24 });
    h = hist.undo(h);
    expect([h.present.anim, red(h.present), h.present.fps]).toEqual([1, 0, 8]);
    h = hist.redo(h);
    expect([h.present.anim, red(h.present)]).toEqual([1, 9]);
    expect(an.selectClip(h.present, 0, 'S').fps).toBe(24);
    h = hist.undo(hist.undo(h));
    expect([h.present.anims.length, red(h.present)]).toEqual([1, 2]);
  });

  it('migra projeto da Fase 2 para a direção Sul', () => {
    const { anims, anim, dir, ...old } = fr.addFrame(base());
    const p = fr.migrate({ ...old, version: 2, fps: 6 } as never);
    expect([p.version, p.dir, p.anims.length, p.frames.length, p.fps]).toEqual([3, 'S', 1, 2, 6]);
  });

  it('cópia do projeto guarda animações e direções', () => {
    let p = an.selectClip(base(), 0, 'L');
    p = an.addAnim(paint(p, 2));
    p = an.renameAnim(paint({ ...p, fps: 15 }, 3), 1, 'regar');
    const q = importProject(exportProject(p));
    expect([q.anim, q.dir, q.fps, q.anims[1].name, red(q)]).toEqual([1, 'L', 15, 'regar', 3]);
    expect([red(an.selectClip(q, 0, 'S')), red(an.selectClip(q, 0, 'L'))]).toEqual([1, 2]);
  });

  it('abre cópia da Fase 2', () => {
    const png = encodePNG({ width: 2, height: 2, data: new Uint8ClampedArray(16).fill(7) });
    const meta = { format: 'spriteforge', version: 2, name: 'v2', width: 2, height: 2, fps: 4, loop: false,
      layers: [{ name: 'c' }], frames: [['a.png'], ['a.png']], frame: 1 };
    const q = importProject(zipSync({ 'projeto.json': strToU8(JSON.stringify(meta)), 'a.png': png }));
    expect([q.dir, q.frames.length, q.frame, q.fps, q.loop, red(q)]).toEqual(['S', 2, 1, 4, false, 7]);
  });
});
