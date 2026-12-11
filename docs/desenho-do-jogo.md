# A agência — desenho do jogo da rede social do graao

Data: 2026-12-11 · Status: aguardando aprovação · Fase 5 do plano mestre
(`docs/superpowers/specs/2026-12-11-rede-social-graao-design.md`)

## Intenção

Um jogo de minutos por dia que dá motivo para visitar os amigos, como o Colheita Feliz fazia no Orkut, com as piadas e
os problemas de quem trabalha com marketing. Você cuida de um escritório, aceita jobs, resolve o que dá errado e entrega.
Quem demora a entregar pode perder uma peça para um amigo que passou por lá.

**Dá certo quando** a pessoa volta à rede para ver o escritório e acaba deixando um recado. **Dá errado se** virar cobrança:
nada de punição por passar um fim de semana fora além de render um pouco menos.

## O que sobrou do jogo original

Procurei o arquivo completo. O programa em português era `static/v10/orkut_pt.swf` (516.827 bytes, 29/12/2009), em
`hfstatic.mentez.com`. **Ele não foi preservado em nenhum lugar onde procurei:** o servidor saiu do ar, o Wayback Machine
não guardou cópia, e não há nada no Flashpoint nem em busca de código no GitHub. Sem ele não dá para recuperar o código
nem as telas.

O que o Wayback guardou, e foi analisado sem executar nada:

| Peça | O que é | Como foi lida |
|---|---|---|
| Banco de itens, versões 75, 149, 275, 289, 298 e 299 (XML) | Todas as culturas, animais, cães, ferramentas e preços | Leitura própria em Python |
| 5 scripts da página, 2010 a 2015 | Notícias do jogo no feed e chamadas ao servidor | REA, análise estática (6 arquivos, 5 scripts, nenhuma falha) |
| `KuangHuan.swf` e `butColheita.swf` | Uma decoração de Halloween e um botão de divulgação | Leitura própria das partes do SWF; o REA não lê Flash |
| 2 listagens do servidor | Nomes, datas e tamanhos de 886 arquivos (a segunda veio cortada em 1.000 linhas) | Leitura direta |

O REA também fez o inventário do pacote com as 22 peças e os seus códigos de conferência. As regras de tempo real (quando
aparece a praga, quanto ela tira) ficavam no servidor e no programa perdido: essa parte é decisão nossa.

**O que os números mostram** (versão 299, 150 culturas, 93 pagas com moeda comum):

| Regra medida | Valor no original | Em A agência |
|---|---|---|
| Tempo até ficar pronto | 10 a 92 h, metade até 36 h | 1 a 48 h; o primeiro job sai em 1 h |
| Receita dividida pelo custo | metade até 2,3 (uma safra) e 2,6 (quatro safras) | 2,4 a 2,6 |
| Parte que sempre fica com o dono | 58% nas culturas iniciais; mediana 67% nas de moeda comum | 60% |
| Cultura que dá várias safras | 1 a 8 | contrato com 1, 3 ou 4 entregas, cada volta na metade do tempo |
| Acelerador | uma vez por etapa: 1 h, 2h30 ou 5h30 | uma vez por etapa: um quarto do tempo, no máximo 2 h |
| Cão de guarda | valor de 10 a 60, que leio como chance de flagrar, quase todos por 30 dias | 35%, por 30 dias |
| Terrenos novos | 29, do nível 5 ao 100 | mesas novas por nível |

Cópia fica de fora: nome, desenhos, textos e código do Colheita Feliz têm dono. Aproveitamos a lógica e as proporções.
Duas recriações de fãs existem no GitHub, com licenças que proíbem uso comercial: não usar nada delas.

## Como se joga

| No Colheita Feliz | Em A agência |
|---|---|
| Canteiro, semente, colheita | Mesa, job, entrega |
| Fases da planta | Briefing, Criação, Revisão, Aprovação |
| Regar, matar praga, tirar mato | Passar um café, resolver a refação, cancelar a reunião que podia ser um e-mail |
| Furtar do vizinho | Pegar uma peça de job pronto |
| Cachorro na casinha | O cachorro da agência |
| Moedas e nível | Verba e XP: Freela no quarto, Mesa no coworking, Sala comercial, Agência, Holding |
| Moeda verde, comprada com dinheiro | Não existe |

Jobs do lançamento (custo, peças e valor em verba):

| Job | Tempo | Custo | Peças × valor | Entregas | Nível | XP |
|---|---|---|---|---|---|---|
| Post para rede social | 1 h | 40 | 12 × 8 | 1 | 1 | 6 |
| Roteiro de reels | 3 h | 110 | 14 × 19 | 1 | 1 | 12 |
| Newsletter | 6 h | 200 | 16 × 30 | 1 | 2 | 20 |
| Landing page | 10 h | 330 | 18 × 46 | 1 | 3 | 30 |
| Gestão de tráfego | 16 h | 950 | 16 × 50 | 3 | 5 | 36 |
| Vídeo institucional | 24 h | 820 | 20 × 102 | 1 | 7 | 55 |
| Identidade de marca | 36 h | 1.300 | 24 × 134 | 1 | 9 | 80 |
| Lançamento completo | 48 h | 2.900 | 22 × 84 | 4 | 12 | 95 |

- **Nível** = 1 + parte inteira da raiz de (XP ÷ 25). Começa com 4 mesas e 300 de verba.
- **Problemas:** um ou dois por job, sorteados ao aceitar. Sem cuidado, café custa 8% das peças, refação 10% e reunião 6%.
- **Ajudar** um amigo rende 2 XP e 5 de verba para quem ajuda e salva as peças do dono.
- **Pegar uma peça:** uma por pessoa em cada entrega, e só do que passa de 60%. Flagrado pelo cachorro, o visitante paga
  ao dono metade do valor da peça; a verba nunca fica negativa.
- **Job pronto não estraga.** No original a planta murchava. Aqui ele espera, sujeito às visitas.
- **Quem pode o quê** vem dos círculos: Rostos visitam, Conhecidos ajudam, Contatos pegam peça, Amigos mandam presente,
  Bons amigos dividem um job grande, Íntimos cuidam das mesas nas férias. Presente, job dividido e férias entram no
  último PR da fase.

## Como funciona por baixo

- **O relógio é o do servidor.** Cada mesa guarda quando começou e quanto dura; a situação é calculada na leitura. Não há
  tarefa rodando por jogador, e mudar a hora do celular não muda nada.
- **Toda jogada é uma função do banco**, com trava na mesa: dois amigos tocando ao mesmo tempo não levam a mesma peça.
- **Tabelas:** `go_rede_agencies` (verba, XP, cachorro), `go_rede_agency_desks` (mesa, job, início, duração, entrega,
  problemas), `go_rede_agency_events` (quem visitou, ajudou, pegou; o diário e o limite de uma peça por pessoa).
- **Desenho em pixel art isométrica na própria página**, sem motor de jogo de terceiros: um escritório com até 12 mesas não
  precisa de um. Por cima da pintura há uma camada invisível com as mesas, que continuam acessíveis por teclado e leitor de
  tela.
- **Uma tela só, sem rolagem**, como no original: a cena ocupa a janela e o HUD fica por cima. A jogada também é a de lá:
  ferramenta na mão e clique nas mesas.
- **No feed:** só entrega de job de 24 h ou mais, nível novo e pedido de ajuda, uma notícia por dia por pessoa. O excesso de
  notícias do jogo cansava no Orkut. Quem não quer ver desliga no filtro.
- **Limites:** 60 jogadas por minuto por pessoa.

## Abordagens

1. **Regras próprias, com as proporções medidas no original, e desenho próprio** (escolhida). Cabe no servidor atual e fica livre de
   disputa.
2. Adaptar uma recriação de fãs: mais rápida, proibida para uso comercial.
3. Motor de jogo (PixiJS, WebGL): mais animação, mais código para baixar no celular e acessibilidade refeita à mão.

## De onde vem o visual

O pedido foi montar o visual com arquivos do Habbo. Há projetos de fãs que os usam, mas esses desenhos não podem entrar no
jogo (pesquisa de 11/12/2026):

| Opção | Resultado |
|---|---|
| Desenhos do Habbo | A Sulake é dona. Os [termos](https://www.habbo.com/playing-habbo/terms-of-service) vetam usar o material fora do serviço e proíbem "retros" e serviços substitutos. Fã-site, só com aprovação por escrito |
| Programas livres que imitam o Habbo | O código é aberto, mas os móveis e personagens que eles carregam continuam sendo da Sulake |
| [Isometric Furniture](https://opengameart.org/content/isometric-furniture) e [Furniture and Walls](https://opengameart.org/content/isometric-furniture-and-walls), domínio público | Podem ser usados, mas não têm computador, escritório nem gente, e os estilos não combinam |
| **Desenho próprio em código** (escolhida) | Mesmo estilo, sem disputa, sem baixar imagem e fácil de aumentar |

## O que já foi provado

`2026-12-11-rede-social-previa/agencia.js` tem as regras acima em funções puras, e a prévia deixa jogar com elas. Oito
testes cobrem as proporções, os 60% garantidos, uma peça por pessoa, a multa sem verba negativa, o acelerador e o
contrato com várias entregas. São código de estudo: na fase 5 as regras passam para o banco e os testes são refeitos lá.

## Decisões do dono

- Nome do cachorro na prévia: Pastel. Pode trocar.
- Sem compra com dinheiro de verdade no lançamento. Se um dia entrar, pede outro desenho e revisão jurídica.
