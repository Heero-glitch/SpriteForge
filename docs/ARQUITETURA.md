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
  character/         especificação, ordem de desenho, regras, peças e exemplos (Fase 4)
  storage/db.ts      IndexedDB (projetos, paletas, preferências)
  storage/pack.ts    grava cada imagem à parte, comprimida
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

## Personagens (Fase 4)

Cada peça é uma camada (`Layer.piece`), portanto já tem pixels próprios por animação, direção e quadro. `renderLayers` ordena pelo Z da categoria na direção atual, esconde a mochila sob o poncho e aplica as máscaras de cabelo; todo desenho composto passa por ele.

## Armazenamento

Banco versão 2. O registro do projeto guarda referências; cada imagem vai comprimida para a loja `cels`, uma vez. O salvamento grava só as novas e apaga as sem uso, na mesma transação. Projetos antigos são lidos como estavam e convertidos na primeira gravação. **Depois de abrir na 1.4, uma versão anterior do app não lê mais o banco.**

## Próxima fase (não implementada)

- **Fase 5 (Godot 4):** exportação usando `frameLayers` + `renderLayers` + `composite` + `encodePNG`, gerando JSON e `.tres`, com o pivot (24, 58).
