# Arquitetura

```
src/
  core/        lógica pura, sem React nem DOM
    types.ts       Project, Layer, ferramentas
    raster.ts      pixels: pincel, linha, balde, composição, mover
    png.ts         codificador/decodificador PNG sem perda
    project.ts     criação de projeto e operações de camada
    history.ts     desfazer/refazer
    frames.ts      quadros de animação e migração de projetos antigos
    anims.ts       animações por direção, espelhar, organizar
    spritesheet.ts divisão em células
    color.ts       hexadecimal
    palettes.ts    paleta rural inicial
  storage/db.ts      IndexedDB (projetos, paletas, preferências)
  platform/files.ts  salvar arquivos (navegador ou APK)
  platform/pwa.ts    instalação, offline, atualização, tela cheia
  core/backup.ts     cópia de projeto em .zip
  editor/CanvasView.tsx  renderização, zoom e gestos
  ui/          painéis, diálogos, ícones
  App.tsx      estado, autosave, barras
tests/         core.test.ts (Vitest), e2e.py e publicacao.py (Playwright)
.github/       publicação e APK na nuvem
```

## Decisões

- **Pixels em `Uint8ClampedArray`**, não em canvas. O Canvas 2D pré-multiplica o alfa e altera cores semitransparentes; ele é usado só para exibir. Por isso há um PNG próprio.
- **Camadas imutáveis.** Cada edição cria um buffer novo só para a camada alterada. O histórico compartilha o resto (até 100 passos ou 192 MB).
- **Autosave** 0,4 s após cada mudança e ao esconder a página, em fila, para não gravar fora de ordem.

## Quadros e direções (Fases 2 e 3)

`Project` versão 3. Os pixels do quadro em edição ficam em `layers[].data`; os demais quadros da mesma animação e direção, em `frames[i].cels`; as outras listas, em `anims[a].clips[N|S|L|O]`. Assim as ferramentas não mudaram. Projetos das versões 1 e 2 viram a direção Sul da primeira animação.

## Próximas fases (não implementadas)

- **Fase 4 (roupas):** metadados de camada, mapeados a partir do `layers_spec.json`.
- **Fase 5 (Godot 4):** módulo de exportação usando `frameLayers` + `composite` + `encodePNG`, gerando JSON e `.tres`.
