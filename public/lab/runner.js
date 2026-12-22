// Roda dentro de <iframe sandbox="allow-scripts">: origem opaca, sem cookies, sem acesso à página nem à API.
// Cada execução acontece num worker que pode ser encerrado (laço infinito não trava a tela).
(() => {
  const base = location.href.replace(/[^/]*$/, '');
  const OFFLINE = 'Não foi possível carregar o laboratório. Verifique a conexão e tente de novo.';
  let worker = null;
  let current = null;

  const spawn = () => {
    // Worker clássico com import(): o Chrome recusa worker do tipo módulo criado numa origem opaca.
    const src = `const fila = []; self.onmessage = e => fila.push(e);
      import(${JSON.stringify(`${base}worker.js`)}).then(lab => { lab.start(self); fila.forEach(e => self.onmessage(e)); }, () => self.postMessage({ failed: true }));`;
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = e => {
      if (e.data.failed) { stop(OFFLINE); return; }
      if (!current || e.data.id !== current.id) return;
      if (e.data.phase === 'ready') {
        clearTimeout(current.timer);
        current.timer = setTimeout(() => stop('A execução passou do tempo limite. Confira se não há um laço infinito.'), current.timeout);
        return;
      }
      finish(e.data);
    };
    w.onerror = () => stop(OFFLINE);
    return w;
  };
  const finish = data => {
    clearTimeout(current.timer);
    const id = current.id;
    current = null;
    parent.postMessage({ lab: true, ...data, id }, '*');
  };
  const stop = text => {
    worker?.terminate();
    worker = null;
    if (current) finish({ ok: false, blocks: [{ type: 'error', text }], output: null });
  };

  addEventListener('message', e => {
    if (e.source !== parent || !e.data?.id) return;
    if (current) stop('Execução cancelada.');
    worker ??= spawn();
    current = { id: e.data.id, timeout: e.data.timeout || 10000 };
    // Primeiro uso baixa a linguagem: prazo maior até ela ficar pronta.
    current.timer = setTimeout(() => stop('O laboratório demorou demais para carregar. Verifique a conexão.'), 90000);
    worker.postMessage(e.data);
  });
  parent.postMessage({ lab: true, loaded: true }, '*');
})();
