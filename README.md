# SpriteForge Studio — Fases 1 a 4 (versão 1.4)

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

## Direções e organização

Um projeto é um personagem. Cada animação (parado, andar, regar…) tem quadros próprios para N (costas), S (frente), L (direita) e O (esquerda), além de FPS e loop próprios. As camadas valem para todas.

- Na aba **Animação**, escolha a animação e a direção. O ponto no botão indica que há desenho.
- **Organizar animações:** criar, renomear, reordenar, duplicar, excluir e copiar quadros de outra direção, com opção de espelhar.
- **Ver 4 direções:** as quatro tocando juntas; toque em uma para editar.

## Personagens e roupas

Camadas por parte do corpo, troca de roupas, regras de compatibilidade e estações, a partir de `spec/layers_spec.json`. Veja `docs/PERSONAGENS.md` e `docs/ADAPTACOES-SPEC.md`.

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
