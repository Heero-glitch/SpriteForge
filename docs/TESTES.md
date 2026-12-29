# Testes realizados — versão 1.2 (Fases 1 e 2)

## Executados e aprovados

**Unitários (25, `npm test`):** Bresenham; retângulo; bordas e seleção; alfa no traço; borracha; balde; mover; composição; PNG ida e volta; arquivo inválido; camadas; histórico e limite; hexadecimal; cópia de projeto ida e volta; recusa de zip inválido; quadros independentes, reordenar e excluir; duplicar camada em todos os quadros; desfazer entre quadros; migração da versão 1; cópia com animação e cópia antiga; corte de spritesheet com margem e espaço; sugestão de célula.

**Navegador (94, `tests/e2e.py`, Chromium):**
- Mouse: todas as ferramentas, desfazer/refazer, alfa, camadas, exportações, recuperação após recarregar e fechar a aba, grade, zoom, projetos, importação de PNG, paletas.
- Toque emulado: toque, traço, pinça, painéis, orientação deitada.
- Telas 320x568, 360x640 e 412x915: botões visíveis com 40 px ou mais; área de desenho com 200 px ou mais.
- Botão Voltar (histórico do navegador), cópia de segurança, tela cheia, offline, manifesto e critérios de instalação do Chrome.
- Animação: criar, duplicar, mover, excluir e desfazer quadros; onion skin na tela e fora do PNG; reprodução, loop, pausa ao tocar, velocidade a 8 FPS; recuperação dos quadros; spritesheet (divisão, novo projeto, adicionar, pixels exatos); cópia com quadros; timeline em 320 e 360 px.
- Projeto salvo no formato 1.1 abre na 1.2.
- Botão Instalar com evento de instalação **simulado**.

**Publicação (5, `tests/publicacao.py`):** app em subpasta, offline, aviso de atualização, atualização mantendo o projeto.

**Simulação local do GitHub Actions:** o passo que abre o ZIP, seguido de `npm ci`, `npm test`, `npm run build` e `npx cap sync android`, em uma pasta vazia.

## NÃO testado

- Celular Android físico (tudo foi emulado em Chromium de computador).
- Instalação real na tela inicial, ícone, tela de abertura e modo tela cheia instalado.
- O workflow do GitHub Actions e a compilação do APK.
- Envio pelo Netlify Drop.
- Gesto de Voltar do sistema Android.
- Importação/exportação de paleta em JSON; PNG dentro da Godot.
