# Testes realizados — versão 1.4 (Fases 1 a 4)

## Executados e aprovados

**Unitários (57, `npm test`):** Bresenham; retângulo; bordas e seleção; alfa no traço; borracha; balde; mover; composição; PNG ida e volta; arquivo inválido; camadas; histórico e limite; hexadecimal; cópia de projeto ida e volta; recusa de zip inválido; quadros independentes, reordenar e excluir; duplicar camada em todos os quadros; desfazer entre quadros; migração da versão 1; cópia com animação e cópia antiga; corte de spritesheet com margem e espaço; sugestão de célula; direções, FPS por animação, duplicar/reordenar/renomear/excluir, cópia espelhada, desfazer entre animações, migração e cópias das versões 2 e 3.

**Navegador (153, `tests/e2e.py`, Chromium):**
- Mouse: todas as ferramentas, desfazer/refazer, alfa, camadas, exportações, recuperação após recarregar e fechar a aba, grade, zoom, projetos, importação de PNG, paletas.
- Toque emulado: toque, traço, pinça, painéis, orientação deitada.
- Telas 320x568, 360x640 e 412x915: botões visíveis com 40 px ou mais; área de desenho com 200 px ou mais.
- Botão Voltar (histórico do navegador), cópia de segurança, tela cheia, offline, manifesto e critérios de instalação do Chrome.
- Animação: criar, duplicar, mover, excluir e desfazer quadros; onion skin na tela e fora do PNG; reprodução, loop, pausa ao tocar, velocidade a 8 FPS; recuperação dos quadros; spritesheet (divisão, novo projeto, adicionar, pixels exatos); cópia com quadros; timeline em 320 e 360 px.
- Direções: desenhos independentes, cópia espelhada, organizar animações, prévia das quatro direções, recuperação, cópia de segurança, largura de 320 a 1280 px.
- Projeto salvo no formato 1.1 abre na 1.2.
- Botão Instalar com evento de instalação **simulado**.

**Publicação (5, `tests/publicacao.py`):** app em subpasta, offline, aviso de atualização, atualização mantendo o projeto.

**GitHub Actions (versão 1.2):** instalação, testes, build e publicação no Pages concluídos.

## Fase 4 (executados e aprovados)

- **Unitários:** arquivo original intacto e derivado; 23 itens do arquivo nas 4 direções; Z em cada direção; máscara; exclusividades; poncho, mochila e avental; 4 estações; desfazer troca; duplicar; categoria nova; exportar/importar peça; folha N/S/L/O; cópia de segurança; formato de gravação; loop parcial.
- **Navegador (360x740, toque emulado):** criar personagem, trocar roupas, regras, estações, combinações, duplicar e editar, máscara, categoria, peça, recarregar, cópia de segurança, prévia, telas de 320 a 1280 px; projeto da 1.3 abrindo após a mudança do banco.
- **Desempenho:** com o personagem completo e processador 4x mais lento (simulado), nenhuma tarefa acima de 50 ms ao desenhar. Cerca de 30 KB de imagens para dois personagens de exemplo (arte simples; arte detalhada ocupa mais).

## NÃO testado

- Celular Android físico (tudo foi emulado em Chromium de computador).
- Instalação real na tela inicial, ícone, tela de abertura e modo tela cheia instalado.
- A compilação do APK.
- Envio pelo Netlify Drop.
- Gesto de Voltar do sistema Android.
- Importação/exportação de paleta em JSON; PNG dentro da Godot.
