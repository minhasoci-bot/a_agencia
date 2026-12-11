// Este arquivo vai na página do graao que mostra o jogo, não dentro do jogo.
// Ajusta a altura do iframe ao jogo e rola a página quando o jogo pede. Uso: <iframe data-a-agencia src="...">
(() => {
  const quadros = () => [...document.querySelectorAll('iframe[data-a-agencia]')];
  const pedir = (quadro, tipo, dados) => quadro.contentWindow?.postMessage({ para: 'a-agencia', tipo, ...dados }, '*');
  const numero = v => (Number.isFinite(v) ? v : 0);

  addEventListener('message', e => {
    const quadro = quadros().find(q => q.contentWindow === e.source);
    if (!quadro || e.origin !== new URL(quadro.src).origin || e.data?.de !== 'a-agencia') return;
    if (e.data.tipo === 'altura') quadro.style.height = Math.min(Math.max(numero(e.data.altura), 200), 6000) + 'px';
    if (e.data.tipo === 'mostrar') {
      const y = quadro.getBoundingClientRect().top, topo = y + numero(e.data.topo), base = y + numero(e.data.base);
      const andar = topo < 0 ? topo - 12 : base > innerHeight ? Math.min(base - innerHeight + 12, topo - 12) : 0;
      if (andar) scrollBy({ top: andar, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  });

  // Se o jogo já carregou antes deste arquivo, pede a altura de novo.
  const pedirAltura = () => quadros().forEach(q => pedir(q, 'altura'));
  addEventListener('load', pedirAltura);
  if (document.readyState === 'complete') pedirAltura();

  // Para a página trocar o tema: aAgencia.tema('noite')
  globalThis.aAgencia = { tema: tema => quadros().forEach(q => pedir(q, 'tema', { tema })) };
})();
