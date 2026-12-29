import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createCharacter, specWarnings, toCharacter } from '../src/character/create';
import { exportPiece, importDirectionSheet, importPiece, spreadFrame } from '../src/character/piecefile';
import { renderLayers } from '../src/character/render';
import * as rules from '../src/character/rules';
import { CATEGORIES, PROTAGONIST_PALETTE, seasonsFor, SEASONS, seasonRule, type Season } from '../src/character/spec';
import * as an from '../src/core/anims';
import { exportProject, importProject } from '../src/core/backup';
import * as hist from '../src/core/history';
import * as proj from '../src/core/project';
import { composite } from '../src/core/raster';
import type { Dir, Project } from '../src/core/types';
import { pack, compress, unpack } from '../src/storage/pack';

const json = (f: string) => JSON.parse(readFileSync(new URL(`../spec/${f}`, import.meta.url), 'utf8'));
const hero = createCharacter('Teste');
const by = (p: Project, kind: string) => p.layers.find((l) => l.piece?.kind === kind)!;
const worn = (p: Project) => p.layers.filter((l) => l.piece && l.visible).map((l) => l.piece!.kind!);
const order = (p: Project, dir: Dir) => renderLayers(p, p.layers, dir).map((l) => l.piece?.kind ?? l.name);
const on = (p: Project, ...kinds: string[]) => kinds.reduce((q, k) => rules.equip(q, by(q, k).id).project, p);
const image = (p: Project) => composite(renderLayers(p), p.width, p.height).join();

describe('especificação', () => {
  it('o arquivo original está intacto e a versão derivada só acrescenta o documentado', () => {
    const bytes = readFileSync(new URL('../spec/layers_spec.json', import.meta.url));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('dff80cfa148ec75bb52da636bccf980afdc3084e3c0465335ed45068fafa543e');
    const a = json('layers_spec.json'), b = json('layers_spec.derived.json');
    delete b.spriteforge_adaptations;
    delete b.layers_z_index.aprons;
    b.compatibility_rules.headgear_slot_exclusive.pop();
    b.version = a.version;
    expect(b).toEqual(a);
  });
  it('categorias, paleta e modelos seguem o arquivo', () => {
    expect(CATEGORIES).toHaveLength(17);
    expect(PROTAGONIST_PALETTE.colors).toHaveLength(15);
    expect(hero.anims.map((a) => [a.type, a.fps, a.loop])).toEqual([['idle', 4, true], ['walk', 8, true], ['run', 12, true], ['tools', 10, false], ['interactions', 6, true], ['combat', 10, false]]);
    expect(hero.anims.map((a, i) => an.clipFrames(hero, i, 'N').length)).toEqual([4, 6, 6, 4, 3, 3]);
    expect([hero.width, hero.height]).toEqual([48, 64]);
  });
  it('faixas de temperatura, inclusive as sobrepostas', () => {
    expect([13, 14, 16, 24, 26].map(seasonsFor)).toEqual([['winter'], ['autumn'], ['autumn', 'spring'], ['spring', 'summer'], ['summer']]);
  });
  it('avisa quando FPS ou quadros saem da faixa', () => {
    expect(specWarnings(hero.anims[1], 9, { S: 6 })).toEqual([]);
    expect(specWarnings(hero.anims[1], 12, { S: 4 })).toHaveLength(2);
  });
});

describe('peças de exemplo', () => {
  it('cobrem os 23 itens do arquivo, marcadas como exemplo, com desenho nas 4 direções', () => {
    const ids = (Object.keys(SEASONS) as Season[]).flatMap((s) => seasonRule(s).recommended);
    for (const kind of [...ids, 'hat_gaucho', 'cap', 'scarf_gaucho', 'belt_simple', 'belt_guaiaca']) expect(by(hero, kind), kind).toBeTruthy();
    for (const l of hero.layers) {
      expect([l.piece!.demo, l.name.endsWith('(exemplo)')]).toEqual([true, true]);
      for (const dir of ['N', 'S', 'L', 'O'] as Dir[]) {
        const data = an.clipFrames(hero, 1, dir).map((f) => f.cels[l.id]);
        expect(data.every((d) => d?.some((v) => v)), `${l.name} ${dir}`).toBe(true);
      }
    }
  });
});

describe('ordem de sobreposição', () => {
  it('segue o Z do arquivo em cada direção', () => {
    const p = on(hero, 'backpack', 'glasses', 'gloves_winter', 'hoe', 'coat_wool');
    const z = json('layers_spec.derived.json').layers_z_index;
    for (const [dir, name] of [['S', 'south'], ['N', 'north'], ['L', 'east'], ['O', 'west']] as const) {
      const got = renderLayers(p, p.layers, dir).map((l) => z[l.piece!.category][name]);
      expect(got).toEqual([...got].sort((a, b) => a - b));
      expect(got).not.toContain(null);
    }
    const before = (dir: Dir, a: string, b: string) => order(p, dir).indexOf(a) < order(p, dir).indexOf(b);
    expect(before('S', 'shirt_light', 'scarf_gaucho') && before('S', 'hair_short', 'scarf_gaucho')).toBe(true);
    expect(before('N', 'scarf_gaucho', 'hair_short')).toBe(true);
    expect(before('N', 'hoe', 'boots_camp') && before('L', 'backpack', 'shirt_light')).toBe(true);
    expect([order(p, 'N').includes('face'), order(p, 'N').includes('glasses'), order(p, 'S').includes('backpack')]).toEqual([false, false, false]);
  });
  it('máscara esconde o cabelo só com o chapéu vestido', () => {
    let p = rules.editMask(hero, by(hero, 'hat_gaucho').id);
    const data = p.layers.find((l) => l.id === p.activeLayerId)!.data.slice().fill(255);
    p = proj.updateLayer(p, p.activeLayerId, { data });
    const hairPixels = (q: Project) => renderLayers(q).find((l) => l.piece?.kind === 'hair_short')!.data.some((v, i) => i % 4 === 3 && v > 0);
    expect(hairPixels(p)).toBe(false);
    expect(renderLayers(p).some((l) => l.maskFor)).toBe(false);
    expect(hairPixels(rules.unequip(p, by(p, 'hat_gaucho').id))).toBe(true);
    expect(by(p, 'hair_short').data.some((v) => v)).toBe(true);
    expect(proj.deleteLayer(p, by(p, 'hat_gaucho').id).layers.some((l) => l.maskFor)).toBe(false);
  });
});

describe('compatibilidade', () => {
  it('chapéus, lenços e cintos são exclusivos, inclusive hat_spring', () => {
    let p = hero;
    for (const [cat, kinds] of [['hats', ['hat_straw', 'cap', 'beanie_wool', 'hat_spring', 'hat_gaucho']], ['scarves', ['scarf_winter', 'scarf_gaucho']], ['belts', ['belt_guaiaca', 'belt_simple']]] as const) {
      for (const kind of kinds) {
        p = on(p, kind);
        expect(p.layers.filter((l) => l.visible && l.piece?.category === cat).map((l) => l.piece!.kind)).toEqual([kind]);
      }
    }
  });
  it('poncho esconde a mochila, salvo se o autor pedir', () => {
    let p = on(hero, 'backpack', 'poncho_gaucho');
    expect(order(p, 'N')).not.toContain('backpack');
    p = { ...p, character: { ...p.character!, showBackpackWithPoncho: true } };
    expect(order(p, 'N')).toContain('backpack');
  });
  it('poncho e avental se bloqueiam; com avental só o colete de trabalho', () => {
    const poncho = on(hero, 'poncho_gaucho');
    expect(rules.equip(poncho, by(poncho, 'apron_work').id).error).toContain('Poncho');
    const apron = on(hero, 'apron_work');
    for (const kind of ['poncho_gaucho', 'coat_wool', 'vest_spring', 'jacket_light']) expect(rules.equip(apron, by(apron, kind).id).error, kind).toBeTruthy();
    expect(worn(on(apron, 'vest_work'))).toEqual(expect.arrayContaining(['apron_work', 'vest_work']));
    expect(rules.equip(on(hero, 'coat_wool'), by(hero, 'apron_work').id).error).toBeTruthy();
  });
  it('a sugestão de verão tira os agasalhos de inverno e mantém o resto', () => {
    const summer = worn(rules.wearSeason(rules.wearSeason(hero, 'winter').project, 'summer').project);
    for (const kind of ['poncho_gaucho', 'gloves_winter', 'scarf_winter', 'beanie_wool', 'boots_winter']) expect(summer).not.toContain(kind);
    expect(summer).toEqual(expect.arrayContaining(['hat_straw', 'bombacha_light', 'footwear_light', 'body', 'hair_short']));
  });
  it('o cinto aparece sob a camisa de exemplo, sem mudar o Z', () => {
    const belt = (p: Project) => image(p) !== image(rules.unequip(p, by(p, 'belt_simple').id));
    expect(belt(hero)).toBe(true);
  });
  it('cada estação veste uma peça por categoria sem conflito', () => {
    for (const season of Object.keys(SEASONS) as Season[]) {
      const r = rules.wearSeason(on(hero, 'apron_work'), season);
      expect([r.error, r.missing], season).toEqual([undefined, []]);
      const cats = r.project.layers.filter((l) => l.visible).map((l) => l.piece!.category);
      expect(new Set(cats).size).toBe(cats.length);
    }
    expect(worn(rules.wearSeason(hero, 'winter').project)).toEqual(expect.arrayContaining(['poncho_gaucho', 'gloves_winter', 'scarf_winter', 'beanie_wool', 'boots_winter']));
  });
});

describe('trocar, salvar e duplicar', () => {
  it('desfazer a troca não desfaz desenhos', () => {
    let p = on(hero, 'cap');
    const shirt = by(p, 'shirt_light');
    const data = shirt.data.slice(); data.set([1, 2, 3, 255], 0);
    p = proj.updateLayer(p, shirt.id, { data });
    p = rules.undoOutfit(p);
    expect(worn(p)).toContain('hat_gaucho');
    expect(worn(p)).not.toContain('cap');
    expect(by(p, 'shirt_light').data[0]).toBe(1);
  });
  it('combinações salvas voltam iguais e o desfazer geral também funciona', () => {
    let p = rules.saveOutfit(rules.wearSeason(hero, 'winter').project, 'Inverno');
    const winter = worn(p);
    p = rules.wearSeason(p, 'summer').project;
    expect(worn(rules.applyOutfit(p, p.character!.outfits[0].pieces).project)).toEqual(winter);
    let h = hist.commit(hist.initHistory(hero), on(hero, 'cap'));
    h = hist.undo(h);
    expect(worn(h.present)).toEqual(worn(hero));
  });
  it('peça duplicada é independente em todos os quadros', () => {
    const r = rules.duplicatePiece(hero, by(hero, 'hat_gaucho').id);
    let p = r.project;
    const copy = p.layers.find((l) => l.id === p.activeLayerId)!;
    expect([copy.visible, by(p, 'hat_gaucho').visible]).toEqual([true, false]);
    const data = copy.data.slice(); data.set([9, 9, 9, 255], 0);
    p = proj.updateLayer(p, copy.id, { data });
    expect(by(p, 'hat_gaucho').data[0]).toBe(0);
    for (let a = 0; a < p.anims.length; a++) for (const d of ['N', 'S', 'L', 'O'] as Dir[]) expect(an.clipFrames(p, a, d)[0].cels[copy.id]?.some((v) => v)).toBe(true);
  });
  it('categoria nova entra na ordem escolhida', () => {
    let p = rules.addCategory(hero, 'Capas', { N: 99, S: 5, L: null, O: 76 }, false);
    const cat = p.character!.categories.at(-1)!;
    p = rules.addPiece(p, cat.id, 'Capa').project;
    expect([order(p, 'N').at(-1), order(p, 'S').indexOf('Capa'), order(p, 'L').includes('Capa')]).toEqual(['Capa', 1, false]);
    expect(rules.addCategory(p, 'capas', cat.z, false)).toBe(p);
  });
  it('exporta e importa uma peça para outro personagem', () => {
    const src = rules.editMask(hero, by(hero, 'hat_straw').id);
    const painted = proj.updateLayer(src, src.activeLayerId, { data: by(src, 'hat_straw').data });
    const bytes = exportPiece(painted, by(painted, 'hat_straw').id);
    const r = importPiece(createCharacter('Outro', false), bytes);
    const piece = r.project.layers.find((l) => l.piece?.kind === 'hat_straw')!;
    expect([r.error, piece.visible, r.project.layers.some((l) => l.maskFor === piece.id)]).toEqual([undefined, true, true]);
    for (const d of ['N', 'S', 'L', 'O'] as Dir[]) expect(an.clipFrames(r.project, 1, d)[5].cels[piece.id].join()).toBe(an.clipFrames(hero, 1, d)[5].cels[by(hero, 'hat_straw').id].join());
  });
  it('folha N/S/L/O e repetição de quadro', () => {
    let p = createCharacter('Vazio', false);
    const id = p.layers[0].id;
    const data = new Uint8ClampedArray(96 * 256 * 4);
    [0, 1, 2, 3].forEach((row) => [0, 1].forEach((col) => data.set([row * 10 + col + 1, 0, 0, 255], (row * 64 * 96 + col * 48) * 4)));
    p = importDirectionSheet(p, id, { width: 96, height: 256, data });
    expect((['N', 'S', 'L', 'O'] as Dir[]).map((d) => an.clipFrames(p, 0, d)[1].cels[id][0])).toEqual([2, 12, 22, 32]);
    p = spreadFrame(p, id, true);
    expect([an.clipFrames(p, 0, 'S')[3].cels[id][0], an.clipFrames(p, 5, 'S')[2].cels[id][0], an.clipFrames(p, 0, 'N')[1].cels[id][0]]).toEqual([11, 11, 2]);
    expect(() => importDirectionSheet(p, id, { width: 48, height: 64, data: new Uint8ClampedArray(48 * 64 * 4) })).toThrow('4 linhas');
  });
});

describe('gravação e cópias', () => {
  const rich = () => {
    let p = rules.editMask(rules.saveOutfit(rules.wearSeason(hero, 'winter').project, 'Inverno'), by(hero, 'beanie_wool').id);
    p = { ...p, anims: p.anims.map((a, i) => (i === 4 ? { ...a, loopRange: [1, 2] as [number, number] } : a)) };
    return an.selectClip(p, 1, 'L');
  };
  const check = (p: Project, q: Project) => {
    expect([q.anim, q.dir, q.anims[4].loopRange, q.anims[1].type, image(q) === image(p)]).toEqual([1, 'L', [1, 2], 'walk', true]);
    expect(q.character!.outfits[0].pieces.map((id) => q.layers.find((l) => l.id === id)!.name))
      .toEqual(p.character!.outfits[0].pieces.map((id) => p.layers.find((l) => l.id === id)!.name));
    expect(q.layers.filter((l) => l.maskFor).map((l) => q.layers.find((x) => x.id === l.maskFor)!.piece!.kind)).toEqual(['beanie_wool']);
  };
  it('cópia de segurança recupera tudo', () => { const p = rich(); check(p, importProject(exportProject(p))); });
  it('formato de gravação recupera tudo e não repete imagens', () => {
    const p = rich();
    const { record, cels } = pack(p);
    expect(cels.size).toBeLessThanOrEqual(34 * 4);
    const stored = new Map([...cels].map(([k, v]) => [k, compress(v)]));
    expect([...stored.values()].reduce((n, b) => n + b.length, 0)).toBeLessThan(40_000);
    const q = unpack(record, stored);
    check(p, q);
    expect(pack(q).cels.size).toBe(cels.size);
    expect([...pack(q).cels.keys()].sort()).toEqual([...cels.keys()].sort());
  });
  it('loop parcial', () => {
    let i: number | null = 0;
    const seen = [i];
    for (let k = 0; k < 6; k++) seen.push((i = an.nextFrame(i!, 5, true, [1, 3])));
    expect(seen).toEqual([0, 1, 2, 3, 1, 2, 3]);
    expect([0, 1, 2, 3, 4, 5, 6].map((t) => an.frameAt(t, 5, true, [1, 3]))).toEqual(seen);
  });
  it('sprite comum vira personagem só em 48x64', () => {
    expect(toCharacter(proj.createProject('a', 48, 64)).character).toBeTruthy();
    const small = proj.createProject('a', 16, 16);
    expect(toCharacter(small)).toBe(small);
    expect(renderLayers(small)).toBe(small.layers);
  });
});
