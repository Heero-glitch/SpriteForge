# Adaptações à especificação do protagonista

- `spec/layers_spec.json`: seu arquivo, sem nenhuma alteração (um teste confere a assinatura SHA-256).
- `spec/layers_spec.derived.json`: versão `1.0.0-spriteforge.1`, a que o app usa. Aprovada em 29/12/2026.

| Adaptação | Motivo |
|---|---|
| Categoria `aprons` (Z 72; norte 42) | há regras de avental, mas não a camada |
| `hat_spring` na exclusividade de chapéus | não constava na lista |
| Máscara de cabelo para qualquer chapéu, pintada pelo autor | a regra estava dentro das regras do poncho e sem definição |
| `loop: "partial"` = você escolhe o trecho repetido | valor não explicado |
| Listas de dois números = mínimo e máximo; modelos começam no mínimo | FPS e quadros em faixas |
| `interactions` com 4 direções | o arquivo não informa |
| Uma peça por categoria por vez (configurável em categorias novas) | trocar camisa, calça, bota etc. |

## Comportamentos do app que o arquivo não define

- **Vestir sugestão:** usa o primeiro item disponível de cada categoria e tira agasalhos e acessórios típicos de outra estação. Camisa, calça e calçado só saem quando há substituto.
- **Camadas sem categoria** (rascunhos) ficam por cima do personagem.
- **Item de exemplo `apron_work`:** o arquivo não dá nome a nenhum avental. Sombra, corpo, cabeça, rosto, cabelos, óculos, mochila, bombacha e enxada também são exemplos sem id no arquivo.

## Pontos do arquivo mantidos como estão (confira)

- **Cintos (35) ficam abaixo das camisas (40).** Para a guaiaca aparecer, desenhe a camisa terminando na linha 38, como se estivesse por dentro da calça (os exemplos fazem assim).
- **Botas (20) ficam abaixo das calças (30):** a bombacha cobre o cano.
- **Ferramenta no norte (15)** fica à frente do corpo e atrás das roupas.
- **Mochila em leste e oeste (32)** fica sob a camisa.
- **Poncho (75) cobre o cachecol (68 a 70)** na frente e nos lados.
