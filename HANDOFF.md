# Handoff

Atualizado em 23/12/2026.

## Onde estamos
O jogo foi refeito em Three.js (`src/`), do pedido à reação do cliente, com visual novo. **O Igor e a filha ainda não testaram esta versão**: o que está abaixo são escolhas feitas na ausência dele, para ele confirmar ou mudar.

### Pedidos do Igor
1. **Corte do peixe mais claro: feito.** A faca espera sobre a linha acesa; arrastar em qualquer direção faz ela descer, e no fim ela pula para a próxima linha. Dá para seguir sem soltar o dedo. Um toque simples também faz um corte. Regulagem: `CFG.arrasteCorte`.
2. **Ponto na frente da câmera: feito.** Barra em HTML na frente de cada panela, sempre por cima da cena; pulsa no verde. Tocar na barra também tira a comida. A mãozinha de dica vem do lado para não cobrir a barra.
3. **Visual mais realista: primeira versão feita.** Uma direção só (miniatura realista: materiais foscos com textura, luz de janela, oclusão nos cantos), sem as opções lado a lado que ele costuma preferir, porque ele pediu para seguir sem esperar.
4. **Diálogos: não começado.** `say()` em `src/game/state.ts` recebe o texto de cada fala na hora certa.

### Escolhas para confirmar
- Interior da frigideira claro, para a comida queimada aparecer.
- Peixe com olho e sorriso, mesmo depois de frito.
- Proporção das pessoas: cabeça ainda grande (cerca de 3 cabeças e meia de altura).

## Falta verificar
- **Fluidez em tablet de verdade.** Foi testado só em navegador sem placa de vídeo. O jogo baixa a resolução e depois a qualidade sozinho se ficar lento; `?q=0`, `1` ou `2` fixa a qualidade. Se pesar, os primeiros cortes são os triângulos do salão (76 mil) e das pessoas (cerca de 20 mil cada).
- **Tempo de carregamento** no tablet: as texturas são geradas na hora.
- **Sons**: portados do protótipo com ajustes, ninguém ouviu ainda.

## Ideias de melhoria
- Tablet em pé funciona, mas sobra parede e chão; pede enquadramento próprio.
- Listras da camiseta do menino e hastes dos óculos da vovó podem melhorar.
- Mostrar mais a carne nos cortes do peixe.
- Publicação: o repositório é privado; confirme com o Igor antes de usar GitHub Pages.
