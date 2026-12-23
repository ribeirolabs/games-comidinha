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

### Pedidos do Igor depois do segundo teste
1. **Tirar da panela arrastando: feito.** Só tocar dá um pulinho e mostra o gesto.
2. **Corte com um gesto único: feito.** Passar o dedo na linha, de cima para baixo, uma vez por corte.
3. **Tela de início com três botões de imagem: feito.** Comida, pizza e lanche.
4. **Modo pizza e modo lanche: feito.** Hambúrguer e cachorro-quente são sorteados dentro do lanche.
5. **Ajuda some depois de aprendida: feito.** Duas vezes por gesto.
6. **Arroz mais delicado: feito.** Grãos menores, que incham e se mexem menos.

### O que dá para cozinhar hoje
- **Comida:** peixe, ovo frito, bife, arroz, feijão, tomate, cenoura, brócolis e milho. Arroz e feijão podem vir juntos (`CFG.arrozFeijao`): o fogão tem quatro bocas, frigideira na frente à esquerda e até duas panelas à direita, e a jarra enche as duas num arrasto só. Para testar: `?admin-pedido=egg,rice,beans`.
- **Macarrões** (dentro de comida): molho vermelho, vermelho com carne moída, branco, branco com brócolis e carbonara. O primeiro, no quarto pedido, é sempre o vermelho; depois aparece um de vez em quando (`CFG.chanceMacarrao`), sem repetir até passar por todos. Para testar: `?admin-pedido=redpasta`, `meatpasta`, `whitepasta`, `brocpasta` ou `carbonara`.
- **Comer macarrão:** quatro garfadas de verdade, em uns 5 s, com a câmera um pouco mais perto. Tempos em `src/game/garfada.ts`; para conferir quadro a quadro: `node ferramentas/garfada.mjs pasta "prato=redpasta&quem=1&mesa=1"` (vitrine `comer/garfada`).
- **Queijo ralado na hora** na pizza salgada, na carbonara e nos macarrões (`src/game/grate.ts`, `CFG.ralar`): o ralador fica em cima da comida e os fiapos já caem nela.
- **Pizza:** molho e queijo sempre; calabresa, cogumelo, tomate, presunto e azeitona conforme o pedido. Tem também cebola roxa. Calabresa, tomate e cebola vão no **fatiador** (`src/game/slice.ts`, `CFG.fatiar`), também na comida e no hambúrguer; o resto, na faca. A massa abre em umas três idas e voltas (`CFG.massa`) e o molho fica só onde ela passou (`CFG.molho`, `PizzaObj.sauce`). Para testar: `?admin-pedido=pizza,pepperoni,tomato`.
- **Pizza doce** (dentro de pizza): creme de chocolate com morango, banana e confeitos coloridos de chocolate (`src/models/candy.ts`), um ou dois deles. Os confeitos vêm prontos num potinho, sem tábua. A primeira vem até o terceiro pedido (`CFG.doceAte`) e é sempre só de confeitos; depois, umas 4 em cada 10 (`CFG.chanceDoce`), nunca duas seguidas. Para testar: `?admin-pedido=sweetpizza,candy` ou `sweetpizza,berry,candy`.
- **Lanche:** hambúrguer (queijo, alface, tomate) e cachorro-quente (ketchup, mostarda).
- **Batata frita** (dentro de lanche, `src/game/fries.ts`): cortador de grade, óleo com cesta no fogão junto da carne, caixinha no prato. A primeira vem no quarto pedido, depois às vezes (`CFG.chanceBatata`), nunca duas seguidas. Para testar: `?admin-pedido=burger,cheese,fries` ou `hotdog,fries`.

- **Sobremesa** (qualquer modo): taça de sorvete de morango, chocolate ou creme, com granulado, calda ou cereja. O mesmo cliente pede depois do prato: a primeira vez no segundo prato certo, depois às vezes (`CFG.sobremesaDepois`, `CFG.chanceSobremesa`). Para testar: `?admin-sobremesa=icecream,vanilla,cherry` (já no primeiro cliente; vazio = sorteada) ou `?admin-pedido=icecream,chocolate,sprinkles` (direto como pedido).
- **Suco** (`src/game/juice.ts`, `src/models/juice.ts`, vitrine `juice/...`): laranja, limão ou melancia, um item a mais no pedido, no lugar da terceira coisa. Etapa própria antes de cozinhar, com o gesto do ralador (`rub`). `kitchen()` separa o suco do pedido no começo e o devolve no fim; `plated()` põe o copo ao lado do prato. Teste: `?admin-pedido=egg,rice,orangejuice` (`limejuice`, `melonjuice`).
- **Casquinha** (sobremesa; `src/game/cone.ts`, `src/models/cone.ts`): 1 a 3 bolas empilhadas na ordem do pedido, de baixo para cima, sobre a bancada genérica de `src/game/bench.ts`, e uma cobertura na bola de cima. Reveza com a taça; a primeira é a segunda ou terceira sobremesa e tem 2 bolas (`CFG.casquinhaLogo`, `CFG.bolas`). No pedido ela é um desenho só, em pé, com a pilha. O cliente segura e come de cima para baixo (`src/game/lick.ts`, pose `lick`). Para testar: `?admin-sobremesa=cone,strawberry,vanilla,chocolate,syrup` (já no primeiro cliente) ou `?admin-pedido=cone,chocolate,cherry` (direto como pedido): de 1 a 3 sabores, o primeiro embaixo, e `sprinkles`, `syrup` ou `cherry`. Vitrine: `cone/pilha`, `cone/coberturas`, `cone/comendo`, `cone/mao`.
- **Bolo e milk-shake** (sobremesas; a primeira sobremesa é sempre sorvete): bolo = massa na forma, forno, cobertura com a espátula, enfeite; milk-shake = sorvete e leite no liquidificador, botão, copo, chantilly (só quando o cliente pede, `CFG.chantilly`), enfeite e canudo, todos postos por ela (`src/game/treats.ts`, sobre a bancada genérica de `src/game/bench.ts`). Para testar: `?admin-pedido=cake,pinkfrost,cherry` e `?admin-pedido=shake,strawberry,whipped,sprinkles` (sem `whipped`, vem sem chantilly).
- **Açaí** (sobremesa; `src/game/acai.ts`, `src/models/acai.ts`): um arrasto põe o açaí na tigela de coco; depois, de 1 a 3 coberturas (leite em pó, calda, banana, morango e confeitos), cada uma num potinho pronto, só onde ela passou. Entra no rodízio com bolo, milk-shake e casquinha; o primeiro tem 1 cobertura, o segundo tem 2 e depois varia (`CFG.acai`). Na bancada aparecem três potinhos: os do pedido e mais algum. Para testar: `?admin-pedido=acai,milkpowder,banana` ou `?admin-sobremesa=acai,syrup,berry,candy`; vitrine `acai/uma`, `acai/tres`, `acai/dedo`, `acai/comida`.

Lanche: chapa com fritadeirinha no lugar do fogão, no preparo e no salão. Maionese (`mayo`) nos dois lanches; no hambúrguer, no pão de baixo. Para testar: `?admin-pedido=burger,mayo,fries`. Falta ouvir a chapa no tablet (usa o chiado da frigideira).

Molhos (ketchup, mostarda, maionese, calda e granulado do sorvete): ela segura a bisnaga e passa por cima; o molho aparece conforme passa, no desenho do jogo. Soltou no meio, o que caiu fica. Ketchup, mostarda e maionese (`CFG.bisnaga`), calda, granulado, cobertura do bolo e concha do macarrão (`CFG.calda`) não se completam, e o que falta continua faltando na mesa (`Cooked.sauce`). O cliente come em pedaços que somem (`src/game/bite.ts`), nunca encolhendo; para conferir: vitrine `comer/lanche` e `comer/pizza`.

### Tela inicial
- Pedido do Igor: uma tela com o personagem e um botão de jogar. Lógica em `src/game/inicio.ts`, enquadramento e botão em `src/models/inicio.ts`, vitrine `inicio/<restaurante>` (a proporção da foto escolhe deitado ou em pé).
- Abre junto com a rua, que é tudo que o jogo carrega para começar: o botão já aparece pronto (`boot()` em `src/main.ts`). O lanchinho da bandeja dela é preparado depois, sem fazer esperar (`warm` em `src/core/engine.ts`).
- Sozinha, ela manda beijo, mostra um hambúrguer na bandeja e dá uma rodadinha. Ajeitar o chapéu ficou de fora: o braço dela não alcança.
- Em pé, se o restaurante dela é da fileira de trás, o prédio da frente cresce do chão enquanto a câmera recua, para não tapar a chef (`air` em `src/models/street.ts`).
- Ainda não há nome do jogo: a placa caberia no céu, em cima.
- Aqui, sem placa de vídeo, o botão aparece em 8 a 15 s (eram uns 80 s antes da versão para celular). **Falta medir no tablet.**

### Rua, expediente e progresso
- A rua (`src/game/street.ts`, modelos em `src/models/street.ts`, vitrine `street/dia`, `street/tarde`, `street/emPe`) vem depois da tela inicial e é também o fim do expediente. O Igor adorou os prédios.
- Metas somadas em `CFG.metas`; um expediente dá 4 corações, mais um por sobremesa. O progresso fica no aparelho (`src/game/progress.ts`): corações, restaurantes abertos, o ponto do dia e a experiência.
- **Experiência** (`P.xp`, `level()`, `learnDish()`): pratos certos por modo, sem contar sobremesa; quatro estrelas em 3, 8, 15 e 25 (`CFG.niveis`). Quantas coisas vêm com o prato em cada nível: `CFG.complementos`. Com duas estrelas, taça, bolo e milk-shake podem vir com dois enfeites; com três, os macarrões simples param e a pizza doce pode vir com os três recheios. Para testar: `?admin-nivel=3` (três estrelas em tudo) ou `?admin-xp=2` (o próximo prato certo já dá a primeira estrela).
- Cada prédio lembra o salão dele (nave de aço rebitado e laranja, trem azul-marinho e dourado). A rua usa `light` e `ao` como a praia, para ter contraste. As texturas `rua-…` entram no `npm run assar`.
- Testes, sem gravar nada: `?admin-coracoes=14` (o último restaurante alcançado espera o toque para abrir), `?admin-restaurante=praia` (tudo aberto), `?admin-expediente=1` (o dia acaba depois de um cliente).

### Próximas receitas (ideias do Igor)
- **Confeitaria**: o bolo já existe como sobremesa; falta misturar a massa e ter mais receitas. Pode ser um quarto botão na escolha da comida.

### Escolhas para confirmar
- Do quarto pedido em diante de cada modo, podem vir 3 coisas (`CFG.faceis`, `CFG.chanceTres`).
- A mãozinha sugere o arroz antes do peixe ou do ovo, porque ele demora mais.
- No lanche, o que não está no pedido balança e volta, sem contar como erro.
- Casquinha: bola fora da ordem volta para o pote e o pote certo balança. A outra opção seria aceitar qualquer ordem.
- Batata frita sem sal, para não somar mais um gesto.
- Cogumelo, azeitona, presunto, morango e banana ainda são cortados em 4 pedaços e viram 8 fatias ao cair na tigela (a banana perde a casca sozinha). Cenoura, brócolis e milho não têm esse salto grande.

## Celular
O Igor tentou abrir no celular dele e ficou preso na panelinha. Causa provável, sem ter como confirmar daqui: o jogo preparava tudo antes da primeira tela (10,6 MB baixados, uns 250 MB de textura na placa de vídeo e 182 programas de desenho). Agora:
- **Abre só a rua**: 1,6 MB, 13 MB de textura e 37 programas. O resto é montado quando ela entra (salão) ou quando vai cozinhar (só aquela receita, só na primeira vez).
- **Versão leve** no celular (`src/core/device.ts`). Se o jogo cair enquanto abre, na próxima vez abre no modo mais leve, em qualquer aparelho, e continua nele (`?leve=0` desfaz).
- **Não fica mais preso**: rede ruim tenta de novo; se nada resolver em 45 segundos, ou se der erro, aparece um botão de tentar de novo e uma linha com o motivo, para o adulto.
- **Em pé**: ingredientes em fileiras embaixo do prato, câmera do salão perto do próximo destino, pedido na segunda linha. **Deitado**: botões e marcadores menores.
- **Falta**: sentir num celular de verdade a abertura, a espera na primeira vez de cada receita e a fluidez. No tablet, essa espera também é nova.

## Endereço do jogo
https://ribeirolabs.github.io/games-comidinha/ (GitHub Pages, repositório público). Cada mudança na `main` atualiza sozinha, por `.github/workflows/pages.yml`. A versão nova aparece na segunda vez que o jogo é aberto, porque a primeira usa a cópia guardada (`public/sw.js`), que é baixada inteira por trás depois que o jogo abre. Abrir sem internet foi testado em navegador; ícone e tela cheia, falta conferir no tablet.

## Falta verificar
- **Fluidez e carregamento em tablet de verdade.** Aqui só há navegador sem placa de vídeo. `?q=0`, `1` ou `2` fixa a qualidade.
- **Sons**: o Igor gostou dos que ouviu (água, fritura). Falta ouvir os novos: espremedor e gole de suco, rolo, molho, bisnaga, chantilly, batedor, creme, liquidificador, leite, queijo no ralador, fatiador, batata (cortador e óleo), garfo girando e o sluuurp do macarrão.

## Ideias de melhoria
- Diálogos falados: `say()` em `src/game/state.ts` já recebe o texto de cada fala na hora certa.
- Em pé ainda sobra bastante chão no salão.
