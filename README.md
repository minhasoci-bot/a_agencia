# A agência

O jogo da rede social do graao, no espírito do Colheita Feliz: você cuida de um escritório, aceita jobs, resolve o que dá
errado e entrega. Roda sozinho e foi feito para abrir num iframe dentro do graao.

## Rodar

Precisa só do Node. Não há nada para instalar.

```powershell
npm start
```

- Jogo: http://localhost:4180
- Jogo dentro de um iframe de exemplo: http://localhost:4180/exemplo-iframe.html

Testes das regras e do desenho: `npm test`.

## O que tem aqui

| Arquivo | O que faz |
|---|---|
| `index.html` | A página do jogo, a que o iframe abre |
| `js/regras.js` | As regras: tempo, preço, nível, ajuda, peça levada, cachorro |
| `js/dados.js` | Pessoas e agências do começo da partida (fictícias) |
| `js/pixel.js` | O motor do desenho: pixel art isométrica calculada ponto a ponto |
| `js/bonecos.js` | Gente, cachorro, balões e ícones |
| `js/moveis.js` | Móveis, plantas, paredes e pisos |
| `js/mundo.js` | O bairro em volta: rua, lago, casas, árvores e carros |
| `js/desenho.js` | Monta o escritório de cada fase e anima a cena em tela cheia |
| `js/jogo.js` | HUD, janelas, jogadas e a conversa com a página de fora |
| `js/incorporar.js` | Vai na página que mostra o jogo: encaixa o iframe na janela e abre a tela cheia |
| `css/jogo.css` | HUD, janelas, botões e os cinco temas |
| `fontes/gerar-pixel.py` | Gera a fonte em pixel dos títulos (`agencia-pixel.woff2`) |
| `exemplo-iframe.html` | Exemplo de página com o jogo num iframe |
| `docs/desenho-do-jogo.md` | O desenho do jogo: regras, tabela de jobs e decisões |

## A tela

O jogo é uma tela só, sem rolagem, como no Colheita Feliz: o escritório no meio do bairro e os controles por cima.

- **Barra de ferramentas**, embaixo: escolha a ferramenta e clique nas mesas. O número vermelho diz em quantas ela serve.
- **Placa**, em cima: diz o que está na mão ou o que há na mesa apontada.
- **Amigos**, na direita: abre a lista. A mãozinha mostra quem tem peça para pegar; a xícara, quem precisa de ajuda.

A cena se ajusta a qualquer tamanho de janela, do celular à tela cheia.

## O visual

Pixel art isométrica no estilo de mundos como o Habbo, toda desenhada por nós em código: não há imagem, biblioteca nem
arquivo de fora. O escritório muda com a fase: quarto, coworking, sala comercial, agência e holding. O bairro acompanha:
as casas viram prédios. Cada tema tem a sua estação, e no tema Noite acendem os postes e as janelas.

Os desenhos do Habbo não entram aqui. Os [termos da Sulake](https://www.habbo.com/playing-habbo/terms-of-service) proíbem
usar o material deles fora do serviço e jogos que o substituam. O motivo completo está em `docs/desenho-do-jogo.md`.

**Móvel novo:** escreva a função em `js/moveis.js`, com blocos, cilindros e bolas, e chame-a na fase certa, na lista `FASES`
de `js/desenho.js`.

## Dentro do graao

A rede social do graao abre o jogo na página **A agência** (`/agencia`), só para quem entrou. Do lado do graao:

- `GRAAO_REDE_JOGO` guarda o endereço do jogo. Vazia, a página e o menu não aparecem.
- `rede-social/app/agencia.js` é a moldura: ajusta a altura do iframe. O jogo pede quase a altura da janela do navegador.
- **Falta no graao:** pôr `allow="fullscreen"` no iframe, para o botão de tela cheia aparecer. O jogo não pede mais para rolar
  a página.
- `rede/game.mjs` só aceita endereço `https` (ou local) e nunca o do próprio graao.

Para ver tudo junto: `npm start` aqui e, na pasta do graao, `node scripts/rede-social-demo.mjs --rede`.

Em outra página qualquer, use `js/incorporar.js`, como em `exemplo-iframe.html`.

- **Tema:** `?tema=` aceita `classico`, `noite`, `rosa`, `verde` e `laranja`.
- **Ao publicar:** o endereço do jogo deve responder com `Content-Security-Policy: frame-ancestors https://graao.com`,
  para só o graao poder mostrá-lo.

## O que ainda falta

- **Nada é gravado:** recarregar a página começa a partida de novo.
- **Os amigos são fictícios** e as contas rodam no navegador. Na rede de verdade, quem calcula é o servidor do graao
  (`docs/desenho-do-jogo.md`, "Como funciona por baixo").
- O botão "avançar 1 hora" é só para testar; sai antes de ir ao ar.
