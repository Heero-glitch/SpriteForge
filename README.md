# SpriteForge Studio — Fases 1 e 2 (versão 1.2)

Editor de sprites 2D para Android e computador, com destino à Godot 4.

## Instalar e executar

**Só com o celular Android:** siga `docs/GUIA-ANDROID.md` (publicação, PWA, atualização, APK na nuvem).

**Desenvolvimento (opcional, com terminal e Node.js 22):** `npm install`, `npm run dev`, `npm run build`.

## Como usar

| Ação | Toque | Computador |
|---|---|---|
| Desenhar | 1 dedo | botão esquerdo |
| Zoom | pinça com 2 dedos | roda do mouse |
| Mover a tela | 2 dedos ou ferramenta Mão | botão direito/do meio, ou Espaço + arrastar |
| Desfazer / refazer | botões no topo | Ctrl+Z / Ctrl+Y |

Atalhos: B lápis, E borracha, G balde, I conta-gotas, L linha, U retângulo, F preenchido, M seleção, V mover, H mão, Esc desfaz a seleção.

- **Seleção:** arraste para criar; um toque sem arrastar remove. O desenho fica limitado à área selecionada.
- **Mover:** arrasta a seleção ou, sem seleção, a camada inteira. Sem seleção, o que sai da tela é descartado (use Desfazer para recuperar).
- **Misturar transparência:** ligado, a cor com alfa se sobrepõe ao pixel existente; desligado, substitui o pixel.
- **PNG:** importa como novo projeto ou nova camada (no canto superior esquerdo). Exporta a imagem composta, a camada ativa ou todas as camadas em `.zip`.

## Usar na Godot 4

Copie o PNG para o projeto. Para pixel art sem borrão, use `CanvasItem > Texture > Filter = Nearest` no nó, ou em *Project Settings → Rendering → Textures → Canvas Textures → Default Texture Filter = Nearest*.

## Animação

Quadros, timeline, FPS (1 a 60), loop, onion skin e importação de spritesheet. Detalhes em `docs/GUIA-ANDROID.md`. Atalhos: `,` e `.` trocam de quadro.

## Seus dados

Os projetos ficam no IndexedDB do navegador, neste aparelho. Limpar os dados do site ou desinstalar o app apaga tudo. Exporte seus PNGs como cópia de segurança.

## Testes

```bash
npm test
npm run build && npm run preview    # em um terminal
npm run test:e2e                    # em outro
python3 tests/publicacao.py         # subpasta e atualização
```

Veja `docs/TESTES.md` e `docs/ARQUITETURA.md`.
