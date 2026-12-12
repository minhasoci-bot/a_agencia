// Monta publico/ com só o que o navegador abre: páginas, estilos, scripts e a fonte. É o que a Vercel serve como
// arquivo estático; o código do servidor, os testes e a configuração ficam de fora.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const raiz = new URL('../', import.meta.url), saida = new URL('publico/', raiz);
rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });
for (const f of ['index.html', 'exemplo-iframe.html']) cpSync(new URL(f, raiz), new URL(f, saida));
for (const d of ['css', 'js']) cpSync(new URL(d + '/', raiz), new URL(d + '/', saida), { recursive: true });
mkdirSync(new URL('fontes/', saida));
for (const f of readdirSync(new URL('fontes/', raiz)).filter(n => n.endsWith('.woff2'))) cpSync(new URL('fontes/' + f, raiz), new URL('fontes/' + f, saida));
console.log('publico/ pronto');
