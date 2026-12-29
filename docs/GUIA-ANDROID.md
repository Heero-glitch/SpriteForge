# SpriteForge Studio 1.4 — tudo pelo Android

Não é preciso computador, terminal nem Android Studio. Você usa o Chrome e o app **Arquivos** do celular.

> Eu não executei estes passos nos sites do GitHub ou do Netlify. Os menus podem mudar um pouco.

## Caminho A — GitHub (recomendado)

O código já está no repositório `Heero-glitch/SpriteForge`. O endereço do app não muda nas atualizações, então os projetos continuam lá.

O GitHub Pages grátis exige repositório **público**: o código fica visível, mas os seus desenhos não são enviados.

1. No repositório: **Settings → General**, no fim da página, **Change visibility → Make public**.
2. **Settings → Pages → Source: GitHub Actions**.
3. Aba **Actions → SpriteForge → Run workflow**.
4. Espere ficar verde. O endereço será `https://heero-glitch.github.io/SpriteForge/`.

Se algum botão não aparecer, ative **⋮ → Site para computador** no Chrome.

**Atualizar:** cada mudança enviada ao repositório publica de novo sozinha. No app, toque em **Atualizar** quando o botão aparecer.

**Se ficar vermelho:** abra o item, toque na etapa com erro, copie a mensagem e me envie.

## Caminho B — Netlify Drop (mais rápido, código privado)

1. Crie uma conta grátis em netlify.com.
2. Abra app.netlify.com/drop e envie `SpriteForge-v1.4.0-site.zip` (sem descompactar).
3. Abra o endereço gerado.

Sem entrar na conta, o site fica protegido por senha até você registrá-lo.

**Atenção ao atualizar:** envie a nova versão **no mesmo site** (painel do projeto → **Deploys**). Um novo envio pelo Drop cria outro endereço, e os projetos salvos não aparecem nele.

## Instalar como PWA

1. Abra o endereço no **Chrome**.
2. No app, toque em **Mais (⋮) → Instalar aplicativo**. Se o botão não aparecer, use o menu ⋮ do Chrome → **Instalar app** ou **Adicionar à tela inicial**.
3. Abra pelo ícone na tela inicial.
4. Ainda com internet, confira em **Mais** se aparece **pronto para usar offline**.
5. Ative o modo avião e abra o app de novo para confirmar.

A tela de abertura é criada pelo Android com o ícone e a cor do app.

## Se você já desenhou no link de teste

Os projetos não passam sozinhos de um endereço para outro. No endereço antigo: **Mais → Baixar cópia do projeto**. No novo: **Mais → Abrir uma cópia**.

## Onde ficam os arquivos

PNGs e cópias vão para a pasta **Download** (app **Arquivos**). Projetos ficam dentro do Chrome. **Limpar os dados do Chrome ou do site apaga os projetos**, por isso baixe cópias.

## APK (opcional, só pelo caminho A)

1. **Actions → SpriteForge → Run workflow**, marque **Gerar também o APK** e confirme.
2. Quando ficar verde, abra a execução e baixe **SpriteForge-APK** (um .zip).
3. No app Arquivos, extraia e toque em `app-debug.apk`. Permita instalar dessa fonte.

É um APK de teste. Cada compilação é assinada com uma chave diferente: para instalar uma versão nova é preciso **desinstalar a anterior, o que apaga os projetos**. Baixe cópias antes. Para o dia a dia, prefira a PWA.

## Animação

- Aba **Animação**: ▶ reproduz, ← → trocam de quadro, escolha o FPS, botão de setas em círculo liga o loop.
- Linha de baixo: novo quadro, duplicar, mover para antes, mover para depois, excluir, onion skin.
- Com o onion skin ligado, role o painel para escolher anterior/próximo e a intensidade.
- Tocar no desenho durante a reprodução apenas pausa.
- **Importar spritesheet:** no fim do painel Animação (ou em **PNG**). Confira as linhas de corte antes de confirmar.
- Camadas valem para todos os quadros (nome, ordem, opacidade); cada quadro tem seus próprios pixels.
- A exportação PNG salva o **quadro atual**. Exportar a folha inteira é da Fase 5.

## Roteiro de teste no seu aparelho

- [ ] Criar o personagem com peças de exemplo e trocar roupas (ver `PERSONAGENS.md`)
- [ ] Desenhar numa peça com o dedo e ver as 4 direções mudarem
- [ ] Desfazer uma troca de roupa
- [ ] Fechar o app e reabrir: a combinação continua

- [ ] Trocar entre N, S, L e O e desenhar em cada uma
- [ ] Copiar L para O espelhado
- [ ] Criar e renomear uma animação
- [ ] Ver as 4 direções tocando juntas

- [ ] Instalar e abrir pelo ícone, em tela cheia
- [ ] Desenhar com o dedo; pinça e arrasto com dois dedos
- [ ] Todas as ferramentas e desfazer/refazer
- [ ] Fechar o app pelos recentes e reabrir: o desenho continua
- [ ] Abrir em modo avião
- [ ] Exportar um PNG e achá-lo em Download
- [ ] Importar esse PNG de volta
- [ ] Botão Voltar fecha painéis
- [ ] Criar 4 quadros, desenhar em cada um e reproduzir
- [ ] Onion skin mostra o quadro anterior
- [ ] Importar um spritesheet seu e conferir os cortes

## Testar sem instalar nada

O próprio GitHub roda os testes unitários a cada publicação (`npm test`). Os testes de navegador (`tests/e2e.py`) são de desenvolvimento e você não precisa executá-los.
