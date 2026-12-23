# Jogo de comidinha

Jogo 3D de restaurante para tablet, para uma criança que ainda não lê. A chef anota o pedido na mesa, prepara a comida em primeira pessoa e entrega o prato. O cliente responde com um certinho ou um X.

```bash
npm install
npm run dev
```

`npm run build:site` gera a versão em pedaços que vai ao ar (`site/`), mais leve para o celular. `npm run build` gera a pasta `dist/`. Só o `dist/index.html` já basta para jogar; a pasta inteira, em um endereço https, também deixa instalar o jogo no tablet com ícone e abrir sem internet.

- `CLAUDE.md`: regras do projeto
- `HANDOFF.md`: onde estamos e as próximas etapas
- `src/core`: motor, luz, materiais; `src/models`: comidas, pessoas, salão, cozinha; `src/game`: regras do jogo
- `/vitrine.html?v=foods/todas` (com `npm run dev`): modelos avulsos
- `prototipo/` e `docs/referencias/`: primeiro protótipo e primeiro estudo de visual
