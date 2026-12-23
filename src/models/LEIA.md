# Contratos dos modelos

Unidades do jogo (não são metros). Origem no chão ou na bancada (y=0), frente para +z.
Tipos em `types.ts`. Cada arquivo tem um dono; `src/core/*` é compartilhado.

## foods.ts
- `makeFood(id: FoodId, done = 1): Food`, apoiada em y=0, centrada em x,z
- peixe: cabeça em -x, corpo de x≈-1 a 1.3 com a cauda, ≈.6 de altura, ≈.55 de meia largura; deitado de lado, olho para cima; 5 pedaços separados por 4 cortes
- arroz: em tigela própria, raio ≈.66, altura ≈.85. ovo frito: raio ≈.8. brócolis: ≈.95 de altura, raio ≈.48. tomate: raio ≈.42. cenoura: deitada, ≈1.3 de comprimento
- `makeRawEgg(): Group` ovo com casca, ≈.7 de altura, apoiado
- `makeRiceBowlRaw(): Group` tigela (raio .55) com arroz cru
- `makePotRice(): { obj, setDone(v) }` superfície de arroz em água dentro da panela: disco de raio .84; y=0 é o fundo, superfície em y≈.6

## people.ts
- `makePerson(i: number): Person`, i=0 é a chef; 1..5 são clientes. `PEOPLE = 6`
- ≈2.1 de altura em pé (chef ≈2.45 com o chapéu). Sentada: `obj` fica no chão, embaixo do assento; o quadril vai a SEAT_H e as mãos da pose 'table' pousam na mesa à frente (tampo em TABLE_H, borda a z≈+.25 do obj)

## salon.ts
- `makeSalon(): Salon`; `TABLE_X=[-4.6,-1.95,.7]`, `TABLE_Z=-.9`, `TABLE_H=.8`, `SEAT_H=.5`, `CHAIR_Z=-2.0`; mesa redonda de raio .85
- parede do fundo em z=-3.6; cozinha à direita, balcão centrado em x=4.75 z=-2.85 (4 x 1.24), tampo em y≈1.1; a chef para em x=4.4 z=-1.55
- livre para andar: z de 1.0 a 2.6, x de -5.8 a 5.8, e o vão à direita de cada mesa

## props.ts (cozinha em primeira pessoa)
- `makeKitchenRoom(): Group` bancada (y=0, x de -100 a 100 com textura contínua), parede de azulejo em z=-3.3, prateleira/objetos de fundo desfocáveis e discretos
- `makeBoard()` tábua 5.4 x 3.1, tampo em y=.26; `makeKnifeHand()` origem no centro do fio da lâmina, lâmina ao longo de z, mão e braço saindo para +z
- `makePlate(r)` tampo útil em y≈.08·r; `makeBowl(r, h, color)`; `makeStove(w)` fogão w x 3.5, y do topo = .2, bocas acesas com `setFlame`
- `makePan()` raio 1.12, fundo interno em y=.12 (base em 0), cabo saindo para trás à direita (-z,+x); `makePot()` raio .95, altura .87, duas alças
- `makeBell()` sino de balcão, raio .62; `makeSteam(): Puff`, `makeSmoke(): Puff`; `makeBadge(ok)` selo de certinho/X 3D, raio .62, de frente para +z; `makeRing(r)` anel de destino no chão
