// Este arquivo vai na página que mostra o jogo, não dentro do jogo.
// Faz o iframe ocupar o que a janela tem livre e cuida da tela cheia. Uso: <iframe data-a-agencia src="...">
(() => {
  const quadros = () => [...document.querySelectorAll('iframe[data-a-agencia]')];
  const pedir = (quadro, tipo, dados) => quadro.contentWindow?.postMessage({ para: 'a-agencia', tipo, ...dados }, '*');

  // Do ponto em que o iframe começa até o fim da janela. Se ele começa da metade para baixo, a janela inteira.
  function encaixar() {
    for (const quadro of quadros()) {
      if (quadro.dataset.antes !== undefined) continue;
      const topo = quadro.getBoundingClientRect().top + scrollY;
      quadro.style.height = Math.max(innerHeight - (topo < innerHeight / 2 ? topo : 0), 420) + 'px';
    }
  }
  // Onde o navegador não tem tela cheia, como no iPhone, o iframe cobre a página.
  function cobrir(quadro) {
    if (quadro.dataset.antes === undefined) { quadro.dataset.antes = quadro.style.cssText; quadro.style.cssText += ';position:fixed;inset:0;width:100vw;height:100dvh;margin:0;z-index:2147483647'; }
    else { quadro.style.cssText = quadro.dataset.antes; delete quadro.dataset.antes; encaixar(); }
  }
  addEventListener('message', e => {
    const quadro = quadros().find(q => q.contentWindow === e.source);
    if (!quadro || e.origin !== new URL(quadro.src).origin || e.data?.de !== 'a-agencia' || e.data.tipo !== 'tela') return;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (quadro.dataset.antes !== undefined || !quadro.requestFullscreen) cobrir(quadro);
    else quadro.requestFullscreen().catch(() => cobrir(quadro));
  });

  // Avisa o jogo que esta página sabe abrir em tela cheia.
  const comecar = () => { encaixar(); quadros().forEach(q => pedir(q, 'altura', { tela: true })); };
  addEventListener('load', comecar); addEventListener('resize', encaixar);
  if (document.readyState !== 'loading') comecar();

  // Para a página trocar o tema: aAgencia.tema('noite')
  globalThis.aAgencia = { tema: tema => quadros().forEach(q => pedir(q, 'tema', { tema })) };
})();
