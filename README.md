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

Testes das regras: `npm test`.

## O que tem aqui

| Arquivo | O que faz |
|---|---|
| `index.html` | A página do jogo, a que o iframe abre |
| `js/regras.js` | As regras: tempo, preço, nível, ajuda, peça levada, cachorro |
| `js/dados.js` | Pessoas e agências do começo da partida (fictícias) |
| `js/desenho.js` | O escritório e os rostos, em SVG |
| `js/jogo.js` | Telas, jogadas e a conversa com a página de fora |
| `js/incorporar.js` | Vai na página do graao: ajusta a altura do iframe |
| `css/jogo.css` | Visual e os cinco temas |
| `exemplo-iframe.html` | Exemplo de página com o jogo num iframe |
| `docs/desenho-do-jogo.md` | O desenho do jogo: regras, tabela de jobs e decisões |

## Colocar no graao

```html
<iframe data-a-agencia src="https://ENDERECO-DO-JOGO/?tema=classico" title="A agência"
        style="display:block;width:100%;height:900px;border:0"></iframe>
<script src="/incorporar.js"></script>
```

- **Tema:** `?tema=` aceita `classico`, `noite`, `rosa`, `verde` e `laranja`. Para trocar com o jogo aberto:
  `aAgencia.tema('noite')`.
- **Altura:** o jogo avisa a própria altura e o `incorporar.js` ajusta o iframe. Sem ele, o jogo rola por dentro.
- **Segurança:** a página do graao precisa liberar o endereço do jogo em `frame-src`. Em produção, o servidor do jogo deve
  responder com `Content-Security-Policy: frame-ancestors https://graao.com`, para só o graao poder mostrá-lo.

## O que ainda falta

- **Nada é gravado:** recarregar a página começa a partida de novo.
- **Os amigos são fictícios** e as contas rodam no navegador. Na rede de verdade, quem calcula é o servidor do graao
  (`docs/desenho-do-jogo.md`, "Como funciona por baixo").
- O botão "avançar 1 hora" é só para testar; sai antes de ir ao ar.
