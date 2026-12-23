# Handoff

Atualizado em 23/12/2026.

## Onde estamos
Este é o jogo de verdade, em Three.js (`src/`), do pedido à reação do cliente. O protótipo antigo ficou em `prototipo/`. A filha do Igor jogou a primeira versão e adorou os bonequinhos.

### Pedidos do Igor depois do primeiro teste
1. **Carregamento demorado e travadinhas: mexido, falta sentir no tablet.** Texturas e ícones agora vêm prontos; a qualidade é medida no carregamento e só muda com a tela coberta; tudo que aparece depois é preparado antes; modelos mais leves.
2. **Água antes do arroz: feito.** Arroz antes da água volta para o lugar e a jarra balança.
3. **Cortar tomate, cenoura e brócolis: feito.** Ela busca na tigela o legume do pedido; o errado balança e volta, sem contar como erro.
4. **Ovo quebrando: feito.**
5. **Pedidos e clientes aleatórios: feito.** Regras em `randomOrder` e `CFG.faceis` (`src/game/config.ts`).
6. **Comida sumindo enquanto o cliente come: feito.** Se não gostou, só prova.
7. **Cozinha do salão igual à de preparo: feito.** O salão usa as mesmas peças em miniatura (`makeKitchenMini`).

### Escolhas para confirmar
- Do quarto pedido em diante, podem vir 3 comidas (`CFG.faceis`, `CFG.chanceTres`).
- A mãozinha sugere o arroz antes do peixe ou do ovo, porque ele demora mais.

## Próxima etapa: endereço próprio (GitHub Pages)
O Igor escolheu deixar o repositório público e usar o GitHub Pages. `.github/workflows/pages.yml` monta e põe no ar a cada mudança na `main`. Falta: tornar o repositório público e ligar o Pages (Settings > Pages > Source: GitHub Actions), que só o Igor consegue fazer, e levar este branch para a `main`. O endereço será https://ribeirolabs.github.io/games-comidinha/. Abrir sem internet foi testado aqui; ícone e tela cheia, só no tablet.

## Falta verificar
- **Fluidez e carregamento em tablet de verdade.** Aqui só há navegador sem placa de vídeo. `?q=0`, `1` ou `2` fixa a qualidade.
- **Sons**: ninguém confirmou ainda se estão bons, incluindo os novos (água, casca do ovo, grãos).

## Ideias de melhoria
- Diálogos falados: `say()` em `src/game/state.ts` já recebe o texto de cada fala na hora certa.
- Tablet em pé funciona, mas sobra parede e chão; pede enquadramento próprio.
- Mais comidas, para o sorteio variar mais.
