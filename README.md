# A agência

O jogo da rede social do graao, no espírito do Colheita Feliz: você cuida de um escritório, aceita jobs, resolve o que dá
errado e entrega. Roda sozinho e foi feito para abrir num iframe dentro do graao.

## Rodar

Precisa do Node 24 ou mais novo. Na primeira vez, instale as duas dependências (o cliente do Postgres e o PGlite):

```powershell
npm install
```

```powershell
npm start
```

Sem `DATABASE_URL`, o jogo guarda tudo num Postgres local (PGlite) em `dados/pglite`. Com ela, usa esse banco.

- Jogo: http://localhost:4180
- Jogo dentro de um iframe de exemplo: http://localhost:4180/exemplo-iframe.html

Testes das regras e do desenho: `npm test`. Eles rodam no PGlite, um esquema novo por partida. Para rodar contra um
Postgres de verdade, ponha a URL dele em `AGENCIA_TESTE_DB`.

## Publicar na Vercel

A Vercel serve as páginas (`publico/`, montada por `npm run publicar`) e uma função (`api/jogo.mjs`) com todas as rotas
`/api/v1/game/*` (veja `vercel.json`). O banco é o Postgres do Supabase, no esquema `agencia` do projeto
"graao — rede social", fechado para a API pública do Supabase.

Variáveis de ambiente da Vercel:

- `DATABASE_URL`: a conexão do Supabase pelo pooler, modo transação (porta 6543). Fica em Connect, no painel do projeto.
- `GRAAO_AUTH_SECRET`: a chave do SSO com o graao. Sem ela, ninguém entra (fora do modo local não existe entrada só pelo nome).
- `GRAAO_FRAME_ANCESTORS` (opcional): quem pode abrir o jogo num iframe.

Migração nova: `npm run migrar` com a `DATABASE_URL` de produção, antes de publicar o código que precisa dela.

## O que tem aqui

| Arquivo | O que faz |
|---|---|
| `index.html` | A página do jogo, a que o iframe abre |
| `config/jogo.json` | Catálogo de profissões, tarefas, itens, estágios e parâmetros |
| `servidor/banco.mjs` | Banco Postgres (Supabase ou PGlite), transações e migrações |
| `servidor/banco-worker.mjs` | O cliente do Postgres, num worker: o domínio espera cada consulta sem virar assíncrono |
| `api/jogo.mjs`, `vercel.json` | A função da Vercel com as rotas do jogo |
| `scripts/` | `publicar.mjs` (monta `publico/`) e `migrar.mjs` (aplica as migrações) |
| `servidor/jogo.mjs` | Orquestração de domínio, transações e idempotência |
| `servidor/http.mjs` | Servidor HTTP, sessões, SSO HMAC, rate limit e `/api/v1/game/*` |
| `servidor/dominio/` | Módulos: `carreira`, `carteira` (livro-razão), `tarefas`, `escritorio`, `social`, `conquistas`, `ranking`, `agencias`, `visual` |
| `servidor/migracoes/` | Migrações SQL do Postgres, numeradas (`001-freelancer.sql` a `005-contratos.sql`) |
| `js/regras.js` | Regras puras compartilhadas entre servidor e prévia do navegador |
| `js/dados.js` | Aparências de personagens e equipe das estações |
| `js/pixel.js` | O motor do desenho: pixel art isométrica calculada ponto a ponto |
| `js/bonecos.js` | Gente, cachorro, balões e ícones |
| `js/visual.js` | O visual de cada jogador: a pessoa em pé, montada em camadas (cabelo, roupa, calçado, acessórios) |
| `js/provador.js` | O provador: abas de peças, paletas de cor e a pessoa girando |
| `js/moveis.js` | Móveis (com rotação), plantas, paredes e pisos |
| `js/mundo.js` | O bairro em volta: rua, lago, casas, árvores e carros |
| `js/desenho.js` | Monta o escritório de cada estágio, móveis colocados e grade do piso |
| `js/jogo.js` | Cliente web integrado à API `/api/v1/game/*` e ao protocolo do iframe |
| `js/incorporar.js` | Vai na página que mostra o jogo: encaixa o iframe na janela e abre a tela cheia |
| `css/jogo.css` | HUD, janelas, abas, botões e os cinco temas |
| `css/provador.css`, `css/entrada.css` | O provador e a tela de entrada |
| `fontes/gerar-pixel.py` | Gera a fonte em pixel dos títulos (`agencia-pixel.woff2`) |
| `exemplo-iframe.html` | Exemplo de página com o jogo num iframe |
| `docs/desenho-do-jogo.md` | O desenho do jogo: regras, tabela de jobs e decisões |

## A tela

O jogo é uma tela só, sem rolagem, como no Colheita Feliz: o escritório no meio do bairro e os controles por cima.

- **Barra de ferramentas**, embaixo: escolha a ferramenta e clique nas mesas. O número vermelho diz em quantas ela serve.
- **Placa**, em cima: diz o que está na mão ou o que há na mesa apontada.
- **Amigos**, na direita: abre a lista, com os jogadores de verdade em cima e os vizinhos do bairro embaixo. A xícara mostra
  quem precisa de ajuda. No escritório de um jogador, a tabuleta **Recados** abre o mural dele.
- **Atalhos**, na esquerda: o jornal (diário, avisos, recados e extrato) mostra em vermelho quantos avisos são novos; o
  troféu abre os rankings.

A cena se ajusta a qualquer tamanho de janela, do celular à tela cheia.

## O visual

Pixel art isométrica no estilo de mundos como o Habbo, toda desenhada por nós em código: não há imagem, biblioteca nem
arquivo de fora. O escritório muda com a fase: quarto, coworking, sala comercial, agência e holding. O bairro acompanha:
as casas viram prédios. Cada tema tem a sua estação, e no tema Noite acendem os postes e as janelas.

Os desenhos do Habbo não entram aqui. Os [termos da Sulake](https://www.habbo.com/playing-habbo/terms-of-service) proíbem
usar o material deles fora do serviço e jogos que o substituam. O motivo completo está em `docs/desenho-do-jogo.md`.

**Visual de quem joga:** cada jogador monta o seu no provador (o botão com o próprio rosto, nos atalhos; na primeira vez,
ele abre sozinho). São 8 tons de pele, 3 expressões, 9 cabelos em 14 cores, 7 partes de cima, 4 de baixo, 4 calçados em 16
cores, chapéus, óculos e barbas. A pessoa anda pelo escritório desviando dos móveis e aparece no próprio escritório para
quem visita. Quem ainda não montou o seu aparece com um visual sorteado a partir do identificador.

**Peça nova no provador:** inclua o nome em `config.visual.partes` (o servidor só aceita o que está lá) e o desenho em
`js/visual.js` (`CABELOS`, `CHAPEUS` ou o tronco em `montar`). O teste `testes/visual.test.mjs` confere que toda peça
do catálogo tem desenho nos quatro lados.

**Tela de entrada:** fora do graao, quem não entrou vê o painel de entrada e, ao lado, um escritório do bairro funcionando,
com o visual de jogadores de verdade andando pela sala. Só entram jogadores com o escritório aberto para visitas, e sem nome
(`GET /api/v1/game/showcase`, a única rota do jogo que não pede login além da entrada).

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

## Estado da implementação

### Fase 1 — MVP Freelancer

- **Persistência e economia no servidor:** Postgres (Supabase em produção, PGlite em `dados/pglite` no computador) com livro-razão imutável (`game_ledger_transactions`, `game_ledger_entries`), sessões (`game_sessions`), idempotência (`game_requests`) e trilha de auditoria (`game_audit_logs`).
- **API `/api/v1/game/*`:** autenticação local (`/auth/local`) ou SSO assinado com HMAC (`/auth/graao` via `GRAAO_AUTH_SECRET`), `bootstrap`, escolha/troca de profissão, tarefas com abordagem/problemas/adiantamento/entrega, loja/estoque/posicionamento/ampliação/café e ajuda a vizinhos, além de `health` e rate limit por minuto.
- **Segurança no iframe:** cabeçalho `Content-Security-Policy: frame-ancestors ...` configurável por `GRAAO_FRAME_ANCESTORS` e handshake `postMessage` (`GAME_READY`, `REQUEST_AUTH`, `AUTH_RESULT`, `HOST_THEME_CHANGED`, `HOST_SESSION_EXPIRED`).
- O botão de avançar 1 hora só é habilitado em modo local (`NODE_ENV !== 'production'` e sem `GRAAO_AUTH_SECRET`).

### Fase 2 — Social

- **Vizinhos reais:** os outros jogadores com profissão e escritório aberto aparecem na lista de amigos (até
  `social.vizinhosReais`, os mais ativos primeiro), com mesas e móveis, nunca com saldo. Os vizinhos do bairro continuam,
  para o bairro nunca ficar vazio.
- **Ajuda de verdade:** resolver o problema na mesa de outro jogador resolve o problema dele (a entrega dele não perde
  qualidade) e paga quem ajudou. Limites: `ajuda.porDia` no total e `ajuda.porVizinhoPorDia` com a mesma pessoa, para
  dois amigos não virarem uma fazenda de créditos. O mesmo problema só paga uma vez, mesmo com dois ajudantes ao mesmo tempo.
- **Visitas:** uma por escritório por dia conta; as primeiras `visita.porDia` rendem `visita.xp`. O dono é avisado.
- **Recados:** até `recados.maxLetras` letras, sem caracteres de controle, com limite por dia e por escritório. O dono e
  quem escreveu podem apagar. O texto vai como dado e a página sempre escapa.
- **Avisos:** `game_notifications`; ajuda, visita, recado e conquista. O número de novos aparece no atalho do diário.
- **Moderação:** bloquear (some dos dois lados: lista, visitas, ajuda e recados), denunciar com motivo (fica em
  `game_reports` para a moderação, uma por jogador por dia) e fechar o escritório (privacidade, também tira dos rankings).
- **Rankings:** reputação, XP na profissão e colaboração (ajudas nos últimos `ranking.colaboracaoDias` dias). Saldo não
  conta. Quem fechou o escritório não aparece para os outros, mas vê a própria posição.
- **Conquistas:** `config.conquistas`, contadas no diário do servidor depois de cada jogada; cada uma sai uma vez e paga
  uma vez (chave no livro-razão).
- **API nova:** `GET state`, `notifications`, `leaderboards?tipo=&profissao=`, `offices/:id/notes`;
  `POST social/visit`, `social/notes`, `social/notes/:id/remove`, `social/block`, `social/unblock`, `social/report`,
  `profile/privacy`, `notifications/read`.
- **Fica para depois:** indicações (precisam de uma ação validada no graao, como contrato concluído) e integrar recados e
  círculos com os do graao, quando o graao oferecer a API.

### Fase 3 — Agências

- **Fundar:** pede nível, reputação, créditos guardados e conquistas (`agencias.fundar`) e não estar em outra agência.
  A janela mostra o que falta. Custa a taxa e põe o aporte no caixa. Uma agência ativa por dono; nome limpo e único.
- **Caixa separado:** cada agência tem a própria carteira no livro-razão (`owner_type = 'agency'`). Créditos só passam de
  uma carteira para outra (`transferir`), nunca aparecem nem somem. O dono deposita; ninguém saca. Fechar a agência
  vazia devolve o caixa a quem fundou.
- **Cargos e permissões:** `agencias.cargos` (CEO, Diretor, Coordenador, Especialista, Pleno, Júnior, Estagiário), iguais
  para todas as agências. Cada cargo tem permissões (financeiro, departamentos, vagas, propostas, cargos, desligar), e só
  se mexe em quem está abaixo. O painel só manda o que o cargo pode ver (o caixa e o salário dos outros, por exemplo).
- **Ninguém entra sem aceitar:** vagas abertas (com limite), candidaturas, propostas com prazo (`agencias.ofertas.dias`)
  e o aceite de quem recebe. Quem não quer ser procurado desliga "Receber propostas" (só recebe proposta da vaga a que se
  candidatou). Bloqueio vale aqui também.
- **Salários:** por dia, pagos do caixa sempre que alguém da agência abre o jogo ou joga, inclusive os dias em que todos
  estiveram fora. Sem caixa, o salário fica atrasado (nunca negativo), todos são avisados e ele sai quando entra dinheiro.
- **Saída:** sair ou ser desligado não tira o que foi ganho. Quem fundou só fecha a agência vazia.
- **Migração `003-agencias.sql`:** refaz `game_wallets` para aceitar carteiras de agência, com os mesmos saldos. As
  migrações rodam com as chaves estrangeiras desligadas e conferem tudo (`foreign_key_check`) antes de gravar.
- **API nova:** `GET agency`, `jobs`, `agency/talents?profissao=`; `POST agency/found`, `agency/update`,
  `agency/deposit`, `agency/departments`, `agency/jobs`, `agency/jobs/:id/close`, `agency/jobs/:id/apply`,
  `agency/applications/:id/reject`, `agency/offers`, `agency/offers/:id/cancel`, `agency/offers/:id/respond`,
  `agency/members/:id/update`, `agency/members/:id/remove`, `agency/leave`, `agency/close`, `profile/recruitment`.
- **Fica para depois:** transferir a agência para outra pessoa; o escritório da agência no mapa.

### Fase 4 — Contratos coletivos

Uma agência aceita, divide, executa, entrega e recebe por um contrato coletivo (aba **Contratos** da janela Agência).

- **Catálogo** em `config.contratos.catalogo`: título, clientes fictícios, valor, prazo, nível da agência, equipe mínima,
  reputação e as etapas, cada uma com profissão, minutos e XP. Os sete contratos seguem a tabela 11.2 do Documento Mestre
  (do Kit de redes sociais ao Projeto digital completo).
- **Mercado:** `config.contratos.mercado` ofertas por dia para cada agência, iguais o dia todo, só do nível dela e com
  mais chance para as que combinam com o tipo. O valor varia um pouco. Cada oferta mostra que profissões faltam na equipe.
- **Aceitar:** só quem tem `contratos.gerir` (CEO, Diretor e Coordenador). Pede a equipe mínima e respeita o limite de
  contratos abertos do nível (`config.contratos.ativos`). A equipe inteira é avisada.
- **Capacidade:** cada etapa vai para quem tem a profissão certa. Uma pessoa cuida de `porPessoa` etapa por vez, somando
  todos os contratos. Quem tem a profissão pode pegar uma etapa livre para si; quem cuida dos contratos dá e troca.
- **Execução:** começar gasta energia como uma tarefa do mesmo tamanho; o tempo corre no servidor, também com o jogo
  fechado; concluir dá XP e reputação na trilha da profissão. Quem sai da agência larga as etapas.
- **Terceirização:** quem cuida chama alguém de fora com a profissão certa (que aceita propostas) por um valor de
  `terceirizar.minimo` até `terceirizar.maximo` do contrato. O valor sai do caixa e fica reservado na carteira
  `sistema-reserva`; volta se a pessoa recusar ou for tirada, e é pago a ela quando a etapa fica pronta.
- **Entrega e pagamento:** com todas as etapas prontas, o pagamento entra no caixa da agência pelo livro-razão. Atraso
  tira `atraso.porDia` do valor por dia, até `atraso.maximo`, e baixa a nota do cliente (5 no prazo, mínimo 2).
- **Reputação e nível:** a nota vira reputação da agência; a reputação sobe o nível (`config.contratos.niveis`), que
  abre contratos maiores e mais contratos ao mesmo tempo. Desistir custa reputação, nunca créditos, e não baixa o nível.
- **Migração `005-contratos.sql`:** `game_contract_instances`, `game_project_assignments`, `game_contract_reviews` e a
  carteira `sistema-reserva`. Uma agência com contrato aberto não fecha.
- **API nova:** `GET market/contracts`; `POST agency/contracts/:oferta/accept`, `contracts/:id/assignments`,
  `contracts/:id/outsource`, `contracts/:id/stages/:etapa/start`, `.../complete`, `.../release`, `.../respond`,
  `contracts/:id/deliver`, `contracts/:id/abandon`. O estado traz `agencia.contratos`, `agencia.mercado` (para quem
  cuida) e `etapas` (as etapas de quem joga, inclusive convites de terceirização).
- **Fica para depois:** a aprovação do contratante antes de pagar quem é de fora (hoje paga ao concluir); disputa e
  revisão; a qualidade de cada etapa pesando na nota; contratos criados por jogadores.

### Próximas fases (Documento Mestre)

Eventos e temporadas (Fase 5).
