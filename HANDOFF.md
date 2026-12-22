# Handoff

Escrito em 22/12/2026, a partir da conversa em que o protótipo foi feito.

## Onde estamos
- O protótipo jogável está completo, do pedido à reação do cliente. A filha do Igor testou e **gostou da jogabilidade**.
- Jogar: `prototipo/index.html`, ou https://claude.ai/artifact/KcGRc5W9XeZDNj52wfqR9k
- Primeiro estudo de visual: `docs/referencias/`, ou https://claude.ai/artifact/7oreSRWr8D2dc6iiwH21Ut
- Os itens de "Pedidos do Igor" **ainda não foram feitos**.

## Pedidos do Igor

### 1. Deixar o corte do peixe mais explícito
Hoje é preciso arrastar sobre a linha, soltar e arrastar na próxima. Às vezes ela se confundiu, e às vezes só queria arrastar. Precisa ficar claro o que fazer, mantendo um corte de cada vez.

*Sugestão, não decidida:* a faca já espera sobre a linha atual; arrastar em qualquer direção faz ela descer; no fim do corte ela pula sozinha para a próxima linha. Assim não é preciso mirar nem soltar o dedo.

### 2. Colocar o indicador de ponto na frente da câmera
O anel fica em volta da panela, e a panela o esconde. No arroz não dá para ver quando chega no verde. Ele precisa ficar na frente, virado para a câmera e sempre visível.

*Sugestão, não decidida:* uma barra na frente de cada panela, desenhada por cima da cena. Cuidado para o cabo da frigideira e a mãozinha de dica não cobrirem.

### 3. Refazer o visual
É o foco agora. Nas palavras dele: um pouco mais realista; a iluminação e as sombras estão "muito bonequinho", "muito polido". O estudo em `docs/referencias/` foi aceito só como linha geral ("não tá 100% como eu esperava").

*Pontos de partida, não decididos:* materiais foscos com textura no lugar do brilho de plástico, luz de janela com sombra suave, oclusão nos contatos e comida mais apetitosa.

Ao explorar visual, o Igor prefere ver as opções lado a lado, em artboards novos na mesma página do mesmo canvas, incluindo opções diferentes da que ele sugeriu, feitas com subagentes.

### 4. Depois
Gerar os diálogos dos personagens.

## Etapas sugeridas
1. **Base, em uma sessão só:** projeto com Three.js (sugestão: Vite e TypeScript), fluxo portado do protótipo em módulos separados (salão, corte, fogão, montagem, som) e os pedidos 1 e 2 já resolvidos. Publicação: o Igor usa GitHub Pages com GitHub Actions no `games-pontinhos`; este repositório está privado, então confirme com ele antes de publicar.
2. **Visual:** testar as opções em uma cena só, como a do fogão, e o Igor escolhe antes de aplicar no resto.
3. **Sessões paralelas**, cada uma no seu worktree: personagens; comidas e cozinha; jogabilidade; som e diálogos. Antes disso, elas disputariam os mesmos arquivos.

## Mapa do protótipo
| Arquivo | O que tem |
|---|---|
| `prototipo/src/game.js` | Fluxo, entrada, sons e etapas. O bloco `CFG` no topo tem os tempos e os primeiros pedidos |
| `prototipo/src/models.js` | Comidas, pessoas e salão, feitos com formas simples |
| `prototipo/src/engine.js` | Motor WebGL2 próprio, a ser trocado pelo Three.js |
| `prototipo/build.sh` | Gera `index.html` e `jogo.html` |
| `prototipo/jogar.cjs` | Joga sozinho com Playwright: `node jogar.cjs 900 600 good 1 a` (`good`, `bad` = queimado, `raw` = cru). Capturas em `prototipo/capturas/` |

Comportamentos que vale manter:
- O tempo no ponto começa em 5,5 s para o peixe e o ovo e em 8 s para o arroz. Ele encolhe 0,35 s por prato certo, até o mínimo de 2,5 s.
- Um "plim" toca quando chega no ponto, e sai fumaça escura quando queima.
- No X, o balão mostra o que deu errado e ela refaz o mesmo pedido, sem perder nada.
- Uma mãozinha mostra o próximo gesto.

Ainda não verificado: a fluidez num tablet de verdade.
