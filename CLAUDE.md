# Jogo de comidinha

Jogo 3D para tablet, feito pelo Igor para a filha de 5 anos. Converse e documente em português do Brasil.
O estado atual e as próximas etapas estão em `HANDOFF.md`.

## Regras do jogo
- **Ela ainda não lê.** Nenhuma informação necessária para jogar pode depender de texto. Use desenho, movimento e som.
- **Nada de gesto repetitivo.** Ela não gosta de tocar várias vezes para fazer uma coisa só. Era o que incomodava no jogo que inspirou este.
- **Visual limpo e simples de entender**, com poucos elementos grandes.
- **Toque primeiro.** O alvo é tablet. Confira também com o dedo, não só com o mouse.
- **Clientes são pessoas** cartoon e arrumadinhas, não bichinhos.
- **Só efeitos sonoros por enquanto.** Sem falas; os diálogos serão gerados depois. No protótipo, `say()` guarda o texto de cada fala no momento certo.

## Fluxo decidido
1. Tocar no cliente (ou arrastar a chef até ele): a chef anda até a mesa e anota o pedido.
2. O pedido aparece em desenhos.
3. Tocar na cozinha: a chef vai até lá.
4. Preparo em primeira pessoa: cortar, fritar ou cozinhar, montar o prato.
5. Entregar ao cliente e esperar a reação: certinho ou X.

## Mecânicas decididas
- **Ponto da comida:** existe a hora certa de tirar. Comida queimada ou crua piora a avaliação do cliente.
- **Corte do peixe:** um corte de cada vez, nunca o peixe inteiro numa passada só.

## Técnica
- Three.js, rodando no navegador do tablet.
- O protótipo em `prototipo/` é referência de comportamento, não base de código: usa um motor WebGL próprio porque o Three.js não pôde ser instalado onde ele foi feito.
