# Jogo de comidinha

Jogo 3D para tablet (e celular), feito pelo Igor para a filha de 5 anos. Converse e documente em português do Brasil.
O estado atual e as próximas etapas estão em `HANDOFF.md`.

## Regras do jogo
- **Ela ainda não lê.** Nenhuma informação necessária para jogar pode depender de texto. Use desenho, movimento e som.
- **Nada de gesto repetitivo.** Ela não gosta de tocar várias vezes para fazer uma coisa só. Era o que incomodava no jogo que inspirou este.
- **Visual limpo e simples de entender**, com poucos elementos grandes.
- **Toque primeiro.** O alvo é tablet. Confira também com o dedo, não só com o mouse.
- **Clientes são pessoas** cartoon e arrumadinhas, não bichinhos.
- **Só efeitos sonoros por enquanto.** Sem falas; os diálogos serão gerados depois. No protótipo, `say()` guarda o texto de cada fala no momento certo.

## Fluxo decidido
O jogo abre na **tela inicial**: a chef de perto, acenando na frente do restaurante dela, e um só botão de jogar, que é um objeto 3D. Ela toca, a câmera recua sem corte e a chef anda até o lugar dela. Só aparece uma vez, ao abrir. Tocar na chef faz ela reagir.

Depois vem a **ruazinha em miniatura** (`src/models/street.ts`), que desliza para o lado: ela toca no restaurante e a chef anda até lá. Fechado = prédio num tom claro, ainda sem pintura, com corrente e cadeado de coração. Depois ela escolhe, por imagem, o que vai cozinhar: comida, pizza ou lanche. A casinha no canto volta para a rua sem perder nada.
1. Tocar no cliente (ou arrastar a chef até ele): a chef anda até a mesa e anota o pedido.
2. O pedido aparece em desenhos.
3. Tocar na cozinha: a chef vai até lá.
4. Preparo em primeira pessoa. Comida: cortar o peixe e os legumes, fritar ou cozinhar, montar o prato. Macarrão com molho (vermelho, vermelho com carne moída, branco, branco com brócolis): cozinhar o macarrão, passar a concha de molho por cima, pôr a carne ou o brócolis e ralar o queijo no prato. Macarrão à carbonara: quebrar os três ovos na tigela (um arrasto só; quebram sozinhos em sequência), ralar queijo e bater; cozinhar macarrão e bacon; juntar tudo na frigideira, mexer e servir. Pizza (a doce leva creme de chocolate e fruta ou confeitos de chocolate, sem queijo; os confeitos vêm prontos no potinho, sem corte): cortar o recheio, abrir a massa com o rolo, espalhar o molho, ralar o queijo, pôr o recheio, assar. Lanche: grelhar a carne ou a salsicha na chapa e montar. Com batata frita: passar a batata pelo cortador antes, fritar no óleo ao lado da carne e virar a cesta na caixinha.
5. Entregar ao cliente e esperar a reação: certinho ou X.
6. Às vezes, depois do prato certo, o mesmo cliente fica e pede sobremesa: sorvete na taça, sorvete na casquinha, bolo, milk-shake ou açaí na tigela, com o sabor e o enfeite do pedido. A primeira é sempre sorvete na taça, a mais curta; a casquinha vem logo na segunda ou terceira. Vale para os três modos.
7. **Expediente:** acaba depois de 4 clientes (`CFG.expediente`). No canto, o sol anda um passo por cliente, deixa um coração e vira lua. Nunca se interrompe um pedido.
8. **Fim do expediente:** a mesma rua, ao entardecer. Os corações do dia voam até o próximo prédio, que vai sendo pintado de baixo para cima. Com todos (`CFG.metas`), o cadeado balança e **é ela que toca para abrir**. Errar nunca tira coração.

## Mecânicas decididas
- **Ponto da comida:** existe a hora certa de tirar. Comida queimada ou crua piora a avaliação do cliente.
- **Mover comida é sempre clicar e arrastar**, inclusive para tirar da panela e do forno. Enquanto está na mão, o ponto para de andar.
- **Corte:** um gesto só, passar o dedo ao longo da linha, de cima para baixo, com a faca acompanhando. Uma passada, um corte; a faca vai para a próxima linha e o gesto se repete. Nunca a comida inteira numa passada só.
- **A ajuda some** (mãozinha, linha amarela, anel no chão): cada coisa é ensinada só nas duas primeiras vezes (`helping()` em `src/game/state.ts`). Depois, só volta se ela ficar parada muito tempo ou tentar de um jeito que não funciona.
- **Fogão de quatro bocas**, duas em cada linha.
- **Arroz e feijão:** primeiro a água na panela, depois o grão. Com os dois juntos, um arrasto só da jarra enche as duas panelas.
- **Molho se põe com movimento**, não com um toque: ela segura a bisnaga (ou a colher, na pizza) e o molho aparece conforme passa por cima. Na pizza ele fica onde o dedo passou. Ketchup, mostarda e maionese seguem o desenho do jogo, mas aparecem aos poucos: só com a bisnaga já virada, nunca mais rápido que `CFG.bisnaga.min`, e sem completar sozinho. Com quase tudo (`basta`) está pronto e o que falta continua faltando no prato; soltou antes, ela pega de novo e continua. Calda, granulado, cobertura do bolo (espátula) e molho do macarrão (concha) também não se completam (`CFG.calda`): ficam só onde ela passou, até a mesa do cliente.
- **Ralar o queijo** (pizza salgada, carbonara e macarrões) é um gesto só: ela leva o pedaço ao ralador, que fica em cima da comida, e passeia com o dedo; conta o tempo se mexendo (`CFG.ralar`), não as passadas, e o que já ralou não se perde. A fatia do hambúrguer continua fatia.
- **Lanche é na chapa:** no modo lanche não há fogão nem panela. A carne e a salsicha vão direto na chapa, e a batata na fritadeirinha embutida ao lado (`src/models/griddle.ts`), com o mesmo ponto e os mesmos gestos do fogão. Comida e macarrão continuam no fogão de quatro bocas.
- **Maionese:** bisnaga pronta, sempre à vista nos dois lanches. No hambúrguer vai no pão de baixo, antes da carne; se a carne já estiver lá, o recheio dá um passo para trás e volta sozinho. No cachorro-quente, vai por cima.
- **Calabresa, tomate e cebola no fatiador**, em qualquer prato: meia calabresa (ou meio tomate) vai da tigela até o fatiador e, no mesmo gesto, o dedo passeia para lá e para cá. Conta o tempo se mexendo (`CFG.fatiar`), como no ralador, e as rodelas caem uma a uma. As que caem são as mesmas que vão para a pizza, o prato ou o pão. Com os dois no pedido, o fatiador fica e só troca o alimento. As outras comidas continuam na faca.
- **Suco** (nos três modos, a partir do terceiro pedido, `CFG.chanceSuco`; nunca em dois seguidos, nem com macarrão; com batata frita, só depois de três estrelas): laranja, limão ou melancia. É a primeira coisa que ela faz, antes de cozinhar: leva a meia fruta ao espremedor e, no mesmo gesto, passeia com o dedo. Conta o tempo se mexendo (`CFG.espremer`) e o copo só enche enquanto ela espreme. Fruta errada balança e volta, sem contar erro. No fim, é ela que põe o canudo. O copo vai ao lado do prato, na bandeja, e o cliente bebe de verdade: três goles, e o nível desce.
- **Abrir a massa** pede umas três idas e voltas do rolo (`CFG.massa`), e ela cresce aos poucos. Rabisco rápido não abre tudo; levantar o dedo não perde nada.
- **Molho da pizza fica exatamente onde ela passou** (e o creme da doce), até a mesa do cliente. Nada se completa sozinho, e faltar um cantinho não piora a avaliação (`CFG.molho` diz quando acaba).
- **O cliente come em pedaços:** a comida some em mordidas ou fatias, nunca encolhe.
- **Milk-shake:** o chantilly é um item do pedido, que nem sempre vem. Quem põe o chantilly, o enfeite e o canudo é ela; nada entra sozinho. O chantilly sobe enquanto ela segura a garrafa em cima do copo, e soltar não perde o que já subiu. Sem chantilly, o enfeite fica na própria bebida.
- **Batata frita** (só no lanche, no lugar de um dos complementos, nunca nos primeiros pedidos): um arrasto só empurra o topo do cortador para baixo; o que já desceu não volta. Os palitos são os mesmos do cortador até o prato. Tem ponto próprio, e faltar no prato é erro.
- **Macarrão se come em garfadas:** ele puxa o prato, o garfo enrola os fios num novelinho, vai à boca, o último fio é sugado e ele mastiga. São quatro garfadas (`src/game/garfada.ts`); o buraco cresce no ninho e sobram molho borrado e uns fiozinhos. Prato errado: só uma provinha.
- **Casquinha:** as bolas vão **uma em cima da outra**, na ordem do desenho, de baixo para cima. Bola fora da vez volta para o pote e quem balança é o pote certo: não conta como erro. A pilha balança e nunca cai. O cliente segura a casquinha e come de cima para baixo; ela é a última.
- **Açaí:** um arrasto só leva a colherada do balde para a tigela de coco, e ela assenta sozinha. As coberturas (leite em pó, calda, banana, morango, confeitos; de 1 a 3, `CFG.acai`) vêm prontas no potinho, sem tábua, e caem só onde ela passou, até a mesa do cliente. Nunca citar marca de confeito.
- **Mexer** é um gesto só: o dedo passeia dentro da tigela até misturar, e o que já mexeu não se perde.
- **Macarrões** só depois dos primeiros pedidos, e vêm sozinhos, sem acompanhamento. O primeiro é o de molho vermelho, o mais simples. Molho branco vai sempre em louça azul.
- **Ovo:** sempre mostrar o ovo quebrando antes de fritar.
- **O próximo cliente nunca senta na mesa de quem acabou de sair:** a chef ainda está lá, e ela teria que sair e voltar.
- **Experiência:** cada prato certo conta para o modo dele (comida, pizza ou lanche), em qualquer restaurante, e nunca diminui. Ao chegar aos números de `CFG.niveis` ela ganha uma estrela, e os pedidos daquele modo ficam mais completos (`CFG.complementos`): os simples param de chegar. As estrelas aparecem embaixo de cada comida na hora de escolher, com a próxima enchendo. Nada de texto nem número.
- **Pedidos e clientes são sorteados.** Na comida, sempre uma proteína (peixe, ovo ou bife) e mais alguma coisa, nunca só legumes. Pizza e lanche: o prato e um ou dois recheios. A pizza doce vem até o terceiro pedido e depois é umas 4 em cada 10, nunca duas seguidas. Os primeiros pedidos de cada modo têm só 2 coisas; quantas vêm depois depende das estrelas.

## Técnica
- Three.js, TypeScript e Vite, rodando no navegador do tablet. `npm run dev` para jogar, `npm run build` gera um único `dist/index.html`; `npm run build:site` gera `site/`, em pedaços, que é o que vai ao ar.
- Tudo é gerado por código (modelos, texturas e sons). As texturas e os ícones ficam prontos em `src/assets/prontos` para o jogo abrir rápido: depois de mexer em textura ou na aparência de uma comida, rode `npm run assar` (com `npm run dev` ligado).
- Fluidez vem antes de enfeite: nada de criar geometria ou objetos a cada quadro.
- **Só se carrega o que vai ser usado.** Abre só a rua; salão, bancada e cada receita são montados e preparados na hora de entrar neles, com a tela coberta pela panelinha. Modelo novo do salão entra em `salonExtras()`; o da cozinha, na parte da receita dele em `src/game/kitchen.ts` (`needs`).
- **Celular** (`LITE`, em `src/core/device.ts`; `?leve=1` liga em qualquer aparelho): texturas menores (`prontos/leve`), sombra menor, sem verniz nos materiais. Em pé, a bancada se arruma em fileiras embaixo do prato (`src/game/tall.ts`): lugar novo de coisa na bancada passa por `side()`. Confira sempre 390x844 e 844x390.
- Estilo visual: miniatura realista e fofa. Materiais foscos com textura (`src/core/materials.ts`), luz de janela, sombra suave. Nada de brilho de plástico nem cor de bala.
- A cozinha vista do salão e a bancada de preparo são a mesma: mesmos materiais e modelos (`makeKitchenMini`), com o forno no lugar do fogão no modo pizza e a chapa no modo lanche. Mudou uma, confira a outra.
- Medidas e API dos modelos em `src/models/LEIA.md`. Tempos e pedidos em `src/game/config.ts`.
- O navegador daqui não tem placa de vídeo. Para conferir: `node ferramentas/foto.mjs` (uma vista de modelo) e `node ferramentas/jogar.mjs` (a partida inteira, com capturas).
- `prototipo/` é só referência histórica de comportamento.
