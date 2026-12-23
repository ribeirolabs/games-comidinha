# Contratos dos modelos

Unidades do jogo (não são metros). Origem no chão ou na bancada (y=0), frente para +z.
Tipos em `types.ts`. Cada arquivo tem um dono; `src/core/*` é compartilhado.

## foods.ts
- `makeFood(id: FoodId, done = 1): Food`, apoiada em y=0, centrada em x,z
- peixe: cabeça em -x, corpo de x≈-1 a 1.3 com a cauda, ≈.6 de altura, ≈.55 de meia largura; deitado de lado, olho para cima; 5 pedaços separados por 4 cortes
- arroz: em tigela própria, raio ≈.66, altura ≈.85. ovo frito: raio ≈.8. brócolis: ≈.95 de altura, raio ≈.48. tomate: raio ≈.42. cenoura: deitada, ≈1.3 de comprimento
- `makeRawEgg(): Group` ovo com casca, ≈.7 de altura, apoiado
- `makeRiceBowlRaw(): Group` tigela (raio .55) com arroz cru

## people.ts
- `makePerson(i: number): Person`, i=0 é a chef; 1..5 são clientes. `PEOPLE = 6`
- ≈2.1 de altura em pé (chef ≈2.45 com o chapéu). Sentada: `obj` fica no chão, embaixo do assento; o quadril vai a SEAT_H e as mãos da pose 'table' pousam na mesa à frente (tampo em TABLE_H, borda a z≈+.25 do obj)
- Pose 'lick' (sentada, casquinha na mão direita): pendure o objeto em `hold` (y para cima); `lick.near` 0..1 leva à boca e `lick.reach` = da mão ao alto do que sobrou. Ver `src/game/lick.ts`
- Pose 'sip' (sentada, copo na mão direita): `sip.from` = onde ele pega o copo na mesa (mundo), `sip.near` 0..1 leva dali até o canudo encostar na boca, `sip.tip` = da pega à ponta do canudo, `sip.r` = raio do copo na pega. Ver `drinkUp` em `src/game/juice.ts`

## salon.ts
- `makeSalon(): Salon`; `TABLE_X=[-4.6,-1.95,.7]`, `TABLE_Z=-.9`, `TABLE_H=.8`, `SEAT_H=.5`, `CHAIR_Z=-2.0`; mesa redonda de raio .85
- parede do fundo em z=-3.6; cozinha à direita, balcão centrado em x=4.75 z=-2.85 (4 x 1.24), tampo em y≈1.1; a chef para em x=4.75 z=-1.55. Bancada, azulejo, prateleira, fogão e utensílios vêm de `makeKitchenMini` (props.ts), em escala .26: é a mesma cozinha do preparo
- livre para andar: z de 1.0 a 2.6, x de -5.8 a 5.8, e o vão à direita de cada mesa

## props.ts (cozinha em primeira pessoa)
- `makeKitchenMini(w, front)` e `tileWall(...)`: a cozinha do preparo em miniatura, usada pelo salão. O fogão, o forno de pizza ou a chapa do lanche é posto por `makeCookerMini` em salon.ts e trocado por `setKitchen`. Objeto novo na bancada do preparo deve aparecer aqui também
- `makeKitchenRoom(): Group` bancada (y=0, x de -100 a 100 com textura contínua), parede de azulejo em z=-3.3, prateleira/objetos de fundo desfocáveis e discretos
- `makeBoard()` tábua 5.4 x 3.1, tampo em y=.26; `makeKnifeHand()` origem no centro do fio da lâmina, lâmina ao longo de z, mão e braço saindo para +z
- griddle.ts: `makeGriddle(): Stove` chapa com fritadeira embutida, do tamanho do fogão (`GRIDDLE.spots` = carne e cesta, `.y` = altura do ferro, `.fry` = base do óleo e da cesta; `setFlame(0 | 1)`). `makeSizzle(rx, rz)` gordura e gotinhas em volta da carne
- `makePlate(r, color?)` tampo útil em y≈.08·r; `makeBowl(r, h, color)`; `makeStove()` fogão de quatro bocas (`BURNER` = centro de cada uma, `STOVE_Z` = onde ele fica na bancada, igual no salão), y do topo = .2, boca `i` acesa com `setFlame(i, true)`
- `makePan()` raio 1.12, fundo interno em y=.12 (base em 0), cabo saindo para trás à direita (-z,+x); `makePot()` raio .95, altura .87, duas alças
- `makeBell()` sino de balcão, raio .62; `makeSteam(): Puff`, `makeSmoke(): Puff`; `makeBadge(ok)` selo de certinho/X 3D, raio .62, de frente para +z; `makeRing(r)` anel de destino no chão

## prep.ts (preparo: cortar legume e quebrar ovo)
- `makeCutVeg(id: 'carrot' | 'broccoli'): Food` mesmo tamanho e aparência da versão inteira de foods.ts, mas em pedaços com miolo, com `cut` preenchido. 3 cortes cada. Com gaps 0 e serve(0) parece inteiro. Cenoura ao longo de x; brócolis deitado, cabo em +x
- `makeEggBreak(): { obj, setTime(k) }`, animação inteira com k 0..1 (o jogo leva ~2,2 s). Origem = centro do fundo interno da frigideira (borda da frigideira: raio 1.12, .3 acima do fundo). Começa com o ovo inteiro em (0, 1.4, 0); termina igual a `makeFood('egg', 0)`, para a troca não aparecer
- `EGG_CUES: { knock: number[], open: number, plop: number }` valores de k para os sons

## water.ts (arroz com água). Origem de tudo que vai na panela = centro do fundo interno (raio interno ≈.88, borda em y≈.8)
- `makeJug(): { obj, setPour(k) }` jarra de vidro com água, ≈1.15 de altura, raio ≈.42, apoiada em y=0. setPour(k 0..1): inclina, sai o fio de água, volta em pé, vazia. O jogo põe `obj` em POUR_JUG (exportado, relativo à origem da panela) antes de chamar
- `makePotWater(): { obj, setLevel(k) }` água na panela; k=1 fica em y≈.5, com transparência e reflexo; ondula enquanto enche
- `makeRiceDrop(): { obj, setTime(k) }` grãos caindo de y≈1.7 e entrando na água; o jogo leva ~.8 s e vira a tigela ao mesmo tempo
- `makePotRice(): { obj, setDone(v), update(dt, t) }` arroz cozinhando na água: 0 = água clara com grãos no fundo, bolhas e fervura no meio, 1 = arroz fofo e branco sem água, 2 = queimado; mesma superfície de makePotWater no começo

## pizza.ts (modo pizza)
- `PIZZA_R = 1.55` raio da pizza pronta. Tudo apoiado em y=0, centro em x,z
- `makeCutTopping(id: KnifeTop): Food` com `cut` e `serve`, mesmas regras de `makeCutVeg` (3 cortes, inteiro com gaps 0 e serve(0); servido cabe em raio .7). Calabresa e tomate não passam pela faca: ver slicer.ts. Cogumelo: champignon deitado, ≈.9
- `makeDough(): { obj, setOpen(k) }` k=0 bola de massa (raio ≈.7), k=1 disco com borda do tamanho da pizza; farinha em volta
- `makeRollingPin(): { obj, roll(d) }` rolo ao longo de x, corpo ≈3.2 e raio ≈.28, origem no eixo; `roll(d)` gira como se tivesse andado d em z
- `makeSauceBowl()`, `makeCheeseBowl(): Group` tigelas de raio ≈.7; `makeLadle(): Group` colher com molho, origem no fundo da concha, cabo para +x -z e para cima
- `makePizza(tops: ToppingId[]): PizzaObj` massa aberta e vazia no começo:
  - `paint(x, z): number` passa molho em volta do ponto (espaço da pizza) e devolve quanto já cobriu (0..1); nada se completa sozinho. `lift()` = o dedo saiu; `sauce` = onde tem molho, para `complete(v, sauce)` montar a mesma pizza no prato; `fill()` = molho em tudo (ícone, vitrine)
  - `setCheese(k)` queijo caindo de y≈1.5 e cobrindo; `setTopping(id, k)` pedaços caindo e pousando espalhados, sem esconder os outros recheios
  - `setDone(v)` 0 cru, 1 assado e derretido, 2 queimado; `setEaten(k)` fatias somem uma a uma
  - `complete(v, sauce?)` pronta de uma vez (para o prato, o ícone e o salão)
- `makeOven(): { obj, setFire(on), update(dt, t) }` forno de bancada, ≈4.8 de largura, com chama. `OVEN_IN: [x, y, z]` onde a pizza assa (relativo ao forno), em escala .8. Com a câmera da cozinha (pitch .84), a pizza assando tem que continuar bem visível

## snack.ts (modo lanche)
- `makePart(id: PartId, done = 1): Part` com `PartId = 'bunBottom' | 'bunTop' | 'patty' | 'cheese' | 'lettuce' | 'tomato' | 'hotbun' | 'sausage'` e `Part = { obj, h, setDone(v) }`; `h` = quanto sobe a pilha. Raio do hambúrguer ≈1; pão do cachorro-quente ≈2.3 ao longo de x. `patty` e `sausage` têm cru, no ponto e queimado
- `SAUSAGE_Y` altura da salsicha dentro do `hotbun`
- `makeBottle(id: 'ketchup' | 'mustard' | 'mayo'): Group` bisnaga em pé, bico para cima, ≈1.5 de altura
- `makeSquirt(id, burger = false)`: com `('mayo', true)`, o vai e vem da maionese no pão de baixo do hambúrguer (origem na face do pão; sobe a pilha `MAYO_H`). Devolve também `at(k, out)`, a ponta do risco.
- `makeSquirt(id): { obj, setTime(k), paint(a, b), sauce, show(sauce), gap() }` risco de molho aparecendo ao longo da salsicha; `paint` mostra um trecho e devolve quanto já tem, `sauce`/`show` repetem o mesmo risco no prato do cliente, `gap` diz o que falta, no espaço do cachorro-quente montado; ketchup e mostarda juntos continuam visíveis. `squirtAt(k): [x, y, z]` ponta do risco, para o bico da bisnaga acompanhar
- `makeSnack(id: SnackId, extras: ExtraId[], v = 1): Group` lanche montado, para prato, ícone e salão; igual ao que ela montou

## carbonara.ts (receita longa do modo comida)
- `makeRawPasta(): Group` maço de espaguete cru, deitado ao longo de x, ≈1.5, apoiado em y=0, preso por um barbante
- `makePotPasta(): { obj, setDone(v), update(dt, t) }` origem no fundo interno da panela, como `makePotRice`, com a mesma água no começo: 0 = fios duros em leque, saindo da panela; amolecem e afundam; 1 = macarrão cozido, enrolado e úmido; 2 = seco e queimado
- `makePasta(v): Group` macarrão escorrido, monte de raio ≈.62 apoiado em y=0 (0 cru e duro, 1 no ponto, 2 queimado)
- `makeBacon(v): { obj, setDone(v) }` cubinhos de bacon espalhados em raio ≈.75, y=0: rosado, dourado, queimado
- `makeMixBowl(): { obj, setEgg(k, i), setCheese(k), setMix(k), setPour(k) }` tigela funda e aberta, raio ≈1.35, altura ≈.75, apoiada em y=0. `setEgg(k, i)` = o ovo i (0 a 2), inteiro em (0, 1.7, 0) bate na borda, quebra e cai dentro (sons em `EGG_CUES`); `setCheese` = queijo ralado caindo de y≈1.7; `setMix` = gema, clara e queijo virando creme amarelo liso; `setPour` = esvazia enquanto a tigela vira (quem inclina é o jogo)
- `makeWhisk()`, `makeSpoon(): Group` batedor de arame e colher de pau, origem na ponta que mexe, cabo para +x -z e para cima
- `makePanMix(vPasta, vBacon): { obj, setPasta(k), setCream(k), setMix(k) }` dentro da frigideira (raio útil ≈1, origem no fundo interno): começa só com o bacon; o macarrão cai; o creme é derramado por cima; misturando, tudo fica envolvido e brilhante
- `makeCarbonara(v, vBacon?): { obj, fork }` pronto no prato de raio 1.8, sem o prato: ninho alto de raio ≈1.15 com bacon, queijo e pimenta. v 0 = duro e pálido, 1 = no ponto, 2 = queimado. `fork` = as garfadas (garfada.ts)

- `setCheese(k, fall?)` da tigela e da pizza: com `fall` = false os fiapos só aparecem já pousados, porque quem cai são os de `makeShreds`
- O ninho de fios (`pasta`, `domeY`, `SAUCE`) é usado também por noodles.ts

## comido.ts e garfada.ts (comer o macarrão)
- `comido.ts`: `FORKS` = lugar e alcance de cada garfada no ninho. A conta de quem já foi comido ou está correndo para o garfo existe no shader (`EAT`) e em JS (`pullOf`, `goTo`): mudou uma, mude a outra
- `makeForkful(molho, v, u, load, apply): Forkful`, no espaço do ninho: `eat(n, w, rel)` garfadas comidas e quanto a de agora enrolou; `gather` e `hold` novelinho preso à ponta do garfo; `hang` fios pendurados, do garfo ou da boca, sugados de baixo para cima; `size` tamanho do bocado. `load` = pedaços que sobem espetados
- Quem move tudo é `src/game/garfada.ts`. A pessoa segue `Person.dine` (`Dine`, em types.ts): recebe a ponta do garfo e responde onde ela, o garfo e a boca ficaram

## noodles.ts (macarrão com molho por cima)
- `makeNoodles(id: NoodleId, v, vMeat): Noodles` ninho no prato de raio 1.8, sem o prato, começando sem molho. `isWhite(id)` = molho branco, que vai em louça azul (`makePlate(1.8, BLUE)`)
  - `paint(x, z, dt)` molho caindo de `SAUCE_Y` (com o fio) e ficando onde a concha passou; devolve quanto já cobriu, 0..1. `fill(k)` completa o que falta (só vitrine). `got()` = onde ela passou, para `complete(sauce)` repetir no prato do cliente
  - `setMeat(k)`, `setBroccoli(k)` pedaços caindo; `setCheese(k)` fiapos já pousados; `setHerb(k)` manjericão ou salsinha no fim; `complete()` pronto de uma vez; `fork` = as garfadas (garfada.ts)
- `makeMince(v): { obj, setDone(v) }` carne moída na frigideira, raio ≈.8: montinho rosado cru, que se solta e doura; 2 = queimada
- Tigela e concha do molho branco: `makeWhiteBowl()` e `makeLadle('white')`, em pizza.ts

## grater.ts (ralar o queijo)
- `makeGrater(): Group` ralador de mão ao longo de x, cabo para +x, origem no centro da chapa, inclinado para a câmera; medidas em `GRATER`
- `makeCheeseBlock(): { obj, setLeft(k) }` pedaço de queijo com furinhos, 1 x .68 x .72, apoiado em y=0; `setLeft` gasta por baixo
- `makeShreds(): { obj, emit(x, y, z, tx, tz, floor), update(dt) }` fiapos no ar, do ralador até (tx, tz)

## onion.ts (cebola roxa)
Só cor de vértice, sem textura. Meia cebola do fatiador, rodela da pizza, `makeBurgerOnion(r)` (três rodelas no hambúrguer) e `makeHotOnion()` com `fit(k)`: monte na louça (0) até o fio de rodelas atrás da salsicha (1). `HOT_N` = quantas rodelas vão no cachorro-quente.

## slicer.ts (calabresa, tomate e cebola no fatiador)
- `makeSlicer(): Group` rampa com uma lâmina; medidas em `SLICER` (inclinação, altura da lâmina)
- `makeHalf(id, burger?): { obj, setLeft(k), setGrip(k) }` meia calabresa ou meio tomate com pegador; `setLeft` gasta pela ponta que encosta na lâmina
- `makePile(id, n, burger?, a?, b?)` as rodelas (`burger` = as grossas, do pão): `drop()` solta mais uma, que cai de `a` até a tigela; `update(dt)`; `show(k)` mostra só as que sobraram. `n` = `topCount(tops, 'pepperoni')`, quantas a pizza leva
- `makeTomatoSlices(): Group` as `TOMATO_N` rodelas do prato de comida
- `makePepIcon(): Group` meia calabresa com rodelas, para o pedido

## fries.ts (batata frita)
- `makeFries(v = 0): Fries` 49 palitos numa malha só (um osso por palito). `whole()` = batata inteira em pé; `press(k, y)` = atravessando a grade na altura `y`; `to('pile' | 'box', k)` = tombando para o monte ou para a caixinha; `setDone(v)` 0 crua, 1 dourada, 2 queimada; `setEaten(k)` some um palito de cada vez. `POTATO` tem as medidas
- `makeFryCutter(): { obj, setPress(k), handle(k) }` cortador; grade em `CUTTER.y`, `handle` = ponto de segurar
- `makeOil(): { obj, update(dt, t), still() }` óleo dentro da `makePot`, com bolhas enquanto frita; `makeBasket(): Group` cesta de arame, fundo em y=0, cabo para trás à direita
- `makeFryBox(): Group` caixinha vazia; `makeFryBoxFull(v): { obj, fries }` cheia, para prato, ícone e salão

## icecream.ts (sobremesa)
Tudo apoiado em y=0, centro em x,z, tamanho natural; o jogo aumenta a taça na bancada (escala ≈1.5)
- `makeCup(): Group` taça de sorvete vazia, ≈.76 de altura, boca de raio ≈.77, com pé
- `makeTub(id: FlavorId): { obj, dig(k) }` pote do sabor, raio ≈.73, altura ≈.5, cheio; `dig` 0..1 abre o sulco por onde a colher passou. `digAt(k): [x, y, z]` centro do boleador (em escala ≤ .7) acompanhando o sulco, da esquerda para a direita
- `makeScooper(): Group` boleador, origem no centro da concha (raio ≈.6, aberta para cima), cabo para +x -z e para cima. A bola encaixa com a mesma posição e a mesma escala
- `makeBall(id: FlavorId): Group` bola de raio ≈.46 com textura de sorvete e barrinha irregular embaixo, origem no centro. A forma é a mesma nos três sabores: as coberturas são moldadas nela, então não gire a bola na taça
- `ballAt(i, n): [x, y, z]` centro da bola i, de n (1 ou 2), dentro da taça
- `makeSweet(id: SweetId): Group` de onde ela pega a cobertura: vidrinho de granulado, jarrinha de calda (bico para -x, ponta em `JUG_LIP`), potinho com cerejas. Raio ≤ .55
- `makeTopping(id: SweetId, n): { obj, setTime(k), paint(x, z, dt), fill(k), got(), nozzle }` a cobertura sobre as n bolas, no espaço da taça
  - `paint`: chamado a cada quadro com o dedo em cima da taça; cai só ali (raio ≈.3), fica, e a calda escorre pela ladeira. Mostra o fio ou os grãos no ar, que acabam sozinhos quando ela para. Devolve quanto já cobriu, 0..1 (uma passada calma pelo meio dá ≈.8). Na cereja devolve 0. `got()` = o que ela já pôs; vai em `Cooked.sauce` e a sobremesa pronta (`makeIceCream`, `makeCone`, `makeCakeDone`, `makeShake`, último parâmetro) repete igual. `fill` é só para vitrine
  - `fill(k)`: completa só o que falta, até ficar igual a `setTime(1)`. `setTime(k)`: a animação inteira sem dedo; 0 limpa, 1 completa
  - `nozzle`: altura do bico. O tempo da queda segue o relógio do jogo (`T`)
- `makeIceCream(flavors: FlavorId[], sweets: SweetId[]): { obj, setEaten(k) }` taça pronta, igual à que ela montou; `setEaten` tira o sorvete às colheradas (a cereja vai inteira na primeira, depois uma bola e a outra; nada encolhe) e deixa a taça vazia

## cone.ts (sorvete de casquinha)
- `makeCone(flavors, sweets = []): ConeObj` suporte de louça + casquinha de waffle + 1 a 3 bolas, `flavors` de baixo para cima; tudo à mostra. Em escala 1: casquinha de 1.45, três bolas chegam a ≈3.4
  - `cone` = só a casquinha, origem na ponta (é o que o cliente segura, em `GRIP`); `show(i, on)`, `squash(i, q)`, `sway(x, z)` para a montagem; `top(t)` põe um `makeTopping(id, 1)` na bola de cima, que acompanha o balanço
  - `setEaten(k)`: cada bola e a casquinha levam a mesma parte de 0..1, de cima para baixo; `tall(k)` = altura do que sobrou, para a mão levar à boca
- `coneBall(i)` centro da bola i e `coneTop(n)` altura da pilha, no espaço do suporte
- O sorvete é o da taça: `creamMat` e as coberturas recebem `eat` = 2 + (0..1) quando estão na casquinha: lambida por igual, e o fim é um restinho que assenta na bola de baixo

## candy.ts (confeitos da pizza doce)
- `makeCandyPile(): { obj, n, show(k) }` montinho no potinho de raio ≈.74; `candySpots(busy, n)` = onde caem na pizza, longe das frutas e dos riscos do cortador. Na pizza é o recheio `'candy'` de `makePizza`

## acai.ts (açaí na tigela)
- `makeAcai(tops, got?, cheio?): AcaiObj` tigela de coco com o creme e as coberturas, o mesmo modelo na bancada e no prato. Raio ≈1.2, borda em `ACAI_RIM`; o jogo usa em escala `ACAI` (food.ts). Sem `got`, começa sem cobertura; com `got`, só onde ela passou; `cheio` = tudo (ícone, vitrine)
  - `setFill(k)` creme caindo e assentando; `paint(id, x, z, dt)` a cobertura cai de `ACAI_NOZZLE` só perto do dedo e devolve quanto já tem; `got(id)` vai em `Cooked.sauce`; `update(dt)` uma vez por quadro na bancada (o que está no ar); `setEaten(k)` colheradas de cima para baixo
  - `height(x, z)` = altura do creme. Calda e leite em pó são máscaras pintadas no material dele; banana, morango e confeitos são pedaços que assentam nessa altura, espalhados por `plans` sem encostar um no outro
- `makeAcaiTub()` balde com `dig(k)`; `makeAcaiScoop()` colher com a bola; `makeAcaiSource(id)` potinho, jarrinha ou peneirinha de cada cobertura, com bico, inclinação e `left(k)`
- As fatias de fruta são as da pizza doce (`fruitSlice`, em pizza.ts)

## meals.ts (bife, feijão, milho)
Mesmas medidas e origem do peixe, do arroz e da cenoura de foods.ts/prep.ts, para entrar nos mesmos lugares
- `makeSteak(v = 1): Food` bife deitado, cabe na frigideira; 0 cru, 1 grelhado, 2 queimado
- `makeBeansRaw(): Group` tigelinha de feijão cru (como makeRiceBowlRaw)
- `makePotBeans(): { obj, setDone(v), update(dt, t) }` feijão na água dentro da panela, do grão cru ao caldo grosso (como makePotRice/makePotPasta)
- `makeBeans(v = 1): Food` feijão pronto em tigelinha, no tamanho da do arroz, outra cor de louça. `obj.children.slice(0, 2)` = a tigela
- `makeCorn(): Food` espiga inteira; `makeCutCorn(): Food` espiga na tábua, em 3 cortes, com `cut` completo e `serve`

## pizza.ts (novos)
- `makeCutTopping` aceita também 'ham', 'olive', 'berry', 'banana'; `makePizza(tops, sweet = false)` aceita ToppingId, FruitId e 'candy'. Com `sweet`, `paint` espalha creme de chocolate e não há queijo
- `makeChocoBowl(): Group` tigela do creme de chocolate (par da makeSauceBowl)

## sweets.ts (bolo e milk-shake)
Tudo apoiado em y=0, centro em x,z. No jogo, bolo em escala ≈1.3 e copo alto ≈1.5, no centro da bancada
Bolo:
- `makeBatterBowl(): { obj, setPour(k) }` tigela com massa pronta, raio 1.35, altura .75 (a mesma da makeMixBowl); setPour igual (quem inclina é o jogo, e o fio de massa é da forma)
- `makeCakePan(): { obj, setFill(k), setDone(v) }` forma redonda de raio ≈1.15, cabe na boca do forno; massa caindo de `BATTER_FROM` (com o fio), depois crescendo e dourando (0 cru, 1 assado, 2 queimado). Assado, tem a mesma forma do bolo desenformado, .03 acima
- `makeCake(v = 1): { obj, setFrost(id), paint(x, z, dt): number, fill(k), got(), top: number }` bolo desenformado, raio ≈1.05; a cobertura aparece onde o dedo passa (raio ≈.64) e escorre na lateral sozinha. Uma passada pelo meio dá ≈.6. `top` = altura do topo já com cobertura, onde anda a espátula
- `makeFrostBowl(id: FrostId): Group` raio .66, `makeSpatula(): Group` (ponta na origem, cabo para +x -z e para cima)
- `makeCakeTop(id: SweetId): { obj, setTime(k), paint(x, z, dt), fill(k), got(), nozzle }` enfeite sobre o bolo coberto, no espaço dele; mesmas regras do makeTopping do sorvete (granulado; fio de calda em vai e volta; oito cerejas, uma por fatia, que caem em sequência com setTime)
- `makeCakeDone(frost: FrostId, sweets: SweetId[], v = 1): { obj, setEaten(k) }` igual ao que ela montou; some em 8 fatias, a primeira de frente para a câmera, mostrando o miolo. Para ícone, `setEaten(.13)` tira uma fatia
Milk-shake:
- `makeGlass()`: `fill`, `setWhip(k)` e `setStraw(k)` são separados; `strawAt` e `tilt` dizem de onde o canudo desce. `makeSiphon()` (bico em `SIPHON_LIP`), `makeStrawJar()`, `straw()`, `whipTop(k)` = altura do chantilly.
- `makeShakeTop(id, whip)` e `makeShake(sabor, enfeites, got, whip)`: com `whip = false` o enfeite fica na bebida (superfície `flatS`).
- `makeBlender(): { obj, jug, setBall(flavor, k), setMilk(k), setMix(k), setLevel(k), setPour(k), setPress(k), lid, button }` liquidificador ≈2.3 de altura
  - bola caindo; leite entrando de `MILK_FROM` (com o fio); batendo (redemoinho, e no fim a cor do sabor); `setLevel` 1 = cheio, 0 = vazio (já começa em 1, e `setMilk` volta a 1)
  - `jug: Group` o copo com tampa e conteúdo, filho de obj, origem na base do copo; o jogo levanta e inclina com rotation.z positivo (bico para -x). `setPour(k)`: o líquido fica na horizontal e acaba, com o fio caindo na vertical do bico até perto da altura de `obj`. `BLENDER_LIP: [x, y, z]` = ponta do bico no espaço do jug
  - `button` = [x, y, z] do botão, `setPress(k)` afunda o botão, `lid.visible` controla a tampa
- `makeMilkJug(): Group` leiteira de raio ≈.45, `MILK_LIP: [x, y, z]` bico, para -x
- `makeGlass(): { obj, setFill(flavor, k), setWhip(k) }` copo alto ≈1.7, enchendo (o fio é do liquidificador); chantilly subindo em espiral e, no fim (k > .68), o canudo entrando; `GLASS_TOP` = altura do chantilly pronto
- `makeShakeTop(id: SweetId): { obj, setTime(k), paint(x, z, dt), fill(k), got(), nozzle }` enfeite sobre o chantilly, no espaço do copo
- `makeShake(flavor, sweets, got?, whip = true): { obj, setEaten(k) }` pronto, com canudo e, com `whip`, chantilly, igual ao que ela montou; primeiro some o chantilly (até k ≈ .42), depois o nível desce

## juice.ts (suco)
- `makeFruitHalf(id): { obj, r, squeeze(k), turn(a) }` meia fruta com a face cortada para baixo, origem no centro da face; `squeeze(1)` deixa só a casca, oca
- `makeJuicer()` espremedor de louça: `setJuice(id)`, `setFilm(k)` suco na calha, `setStream(a, b, lo)` fio do bico (de `a` a `b` em 0..1, até a altura `lo`), `splash(t, k, r)` gotinhas. Medidas em `JUICER`; o copo fica embaixo do bico, em x = `JUICER.glass`
- `makeJuiceGlass(id, level = 1, deco = 1)` copo pronto, igual na bancada, na bandeja e na mesa: `setLevel(k)`, `top()`, `garnish(k)` desce o canudo (até .55) e encaixa a rodelinha; `JUICE_STRAW` = de onde o canudo que ela trouxe começa a descer. `makeTray()` = bandeja da chef, tampo em `TRAY_Y`

## Restaurantes (`src/models/rooms`)
- Um arquivo por restaurante, cada um exporta um `Room` (`types.ts`): céu, cores da cozinha (`Look`) e `build()`, que monta tudo que não é cozinha. `index.ts` lista todos.
- **Não muda de lugar:** mesas em `TABLE_X`/`TABLE_Z` (tampo em y=.8, raio .85), cadeira em `CHAIR_Z` (assento em y=.5), parede do fundo em `WALL`, limite da cozinha em `KX`, corredor da chef livre de z=0 para a frente. A cozinha é montada por `salon.ts`, igual em todos, só com as cores do `Look`.
- `kit.ts`: `Build` (junta por material), `box`, `sheet`, `floorSheet`, `wood`, `disk`, `drape`, `plant`, `quad` + `lightMat` (mancha de sol).
- Textura de restaurante novo: chave com `r-<id>-` (`roomKey`). Ela só carrega quando a menina entra lá.
- Conferir: `R=praia node ferramentas/foto.mjs salon/gente saida.png` (também `salon/titulo`, `salon/emPe`, `salon/gentePerto`, `salon/bancada`).

## inicio.ts (tela inicial)
- `makePlay()`: prato numa placa de madeira, raio 1, de frente para +z. `press(k)` afunda o miolo, `show(k)` faz ele surgir, `load(k)` mostra as bolinhas da borda
- `layIntro(o, x, z, proporção)`: câmera, chef e botão a partir do chão na frente do prédio, para qualquer tela; escreve em `o` (de `newIntro()`), sem criar nada
- Conferir: `node ferramentas/foto.mjs inicio/casa saida.png 620 900`

## street.ts (a rua onde ela escolhe o restaurante)
- `makeStreet(): Street`; um prédio por restaurante, na ordem de `ROOM_IDS`, cada um montado por uma função com o nome do id (`BUILD`). Cabe em 3.7 de largura por uns 4 de altura, com a porta para +z; `FRONT` = z da corrente, `SMOKE` = boca da chaminé, `TONE` = tom claro antes da pintura
- `setPaint(id, k)`: tinta de baixo para cima (0 nada, 1 quase até a ponta, 2 tudo), feita no shader. `setDusk(1)` = entardecer, com as janelas acesas (`M.glass()`)
- `air(ligado, id, k)`: câmera baixa da tela inicial (0 = perto, 1 = rua de sempre): céu também em pé, luz no rosto da chef e o prédio da frente que cresce
- Deitado, uma fileira; em pé, duas. `look(x, meia largura)` esconde o que está fora da tela
- Conferir: `node ferramentas/foto.mjs street/dia saida.png`; também `tarde`, `emPe`, `emPeTarde` e um por prédio (`street/casa`)
