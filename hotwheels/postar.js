(async () => {
  const G = window.GARAGEM;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const MAX = 20; // limite do carrossel do Instagram
  const FORMATOS = { quadrado: [1080, 1080], retrato: [1080, 1350], story: [1080, 1920] };
  const CURTO = G.url.replace(/^https:\/\/|\/$/g, '');

  let carros;
  try {
    const r = await fetch('colecao.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    carros = (await r.json()).carros.filter((c) => c.foto);
  } catch (e) {
    console.error(e);
    $('#contagem').textContent = 'Não foi possível carregar a coleção. Recarregue a página.';
    return;
  }

  // ---------- Seleção ----------
  let escolhidos = []; // na ordem do clique, que é a ordem do post
  const indice = new Map(carros.map((c) => [c, norm([c.modelo, c.marca, c.serie, c.cor, c.ano, c.rodas, c.categoria.replace(/_/g, ' ')].join(' '))]));

  $('#carros').innerHTML = carros.map((c) => `<li data-id="${esc(c.id)}"><button type="button" aria-pressed="false">
    <img src="fotos/${esc(c.miniatura || c.foto)}" alt="" loading="lazy"><b>${esc(c.modelo)}</b><small>${esc([c.ano, c.cor].filter(Boolean).join(', '))}</small></button></li>`).join('');
  const itens = [...$('#carros').children];

  function pintar() {
    itens.forEach((li, i) => {
      const n = escolhidos.indexOf(carros[i]);
      const b = li.firstElementChild;
      b.setAttribute('aria-pressed', n >= 0);
      b.querySelector('i')?.remove();
      if (n >= 0) b.insertAdjacentHTML('beforeend', `<i>${n + 1}</i>`);
    });
    const n = escolhidos.length;
    $('#contagem').textContent = n ? `${n} de até ${MAX} selecionados, na ordem em que você clicou` : `Selecione até ${MAX} carrinhos`;
    $('#limpar').disabled = !n;
    $('#vazio').hidden = n > 0;
    $('#editor').hidden = !n;
    $('#modos').hidden = n < 2;
    $('#ir').hidden = !n;
    $('#ir').textContent = `Montar post com ${n} ${n === 1 ? 'carrinho' : 'carrinhos'}`;
  }

  function mudou() {
    pintar();
    if (!editada) $('#legenda').value = legenda();
    atualizarTexto();
    gerar();
  }

  $('#carros').addEventListener('click', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    const c = carros[itens.indexOf(li)];
    if (escolhidos.includes(c)) escolhidos = escolhidos.filter((x) => x !== c);
    else if (escolhidos.length < MAX) escolhidos.push(c);
    else { $('#contagem').textContent = `O limite é de ${MAX} carrinhos por post. Tire um para incluir outro.`; return; }
    mudou();
  });
  $('#busca').addEventListener('input', () => {
    const termos = norm($('#busca').value).split(/\s+/).filter(Boolean);
    itens.forEach((li, i) => { li.hidden = !termos.every((t) => indice.get(carros[i]).includes(t)); });
  });
  $('#limpar').addEventListener('click', () => { escolhidos = []; editada = false; mudou(); });

  // ---------- Legenda ----------
  let editada = false;
  // c/<id>.html tem a foto do carro para a prévia nas redes; com vários, vale a do primeiro
  const link = () => `${G.url}c/${escolhidos[0].id}.html${escolhidos.length > 1 ? `?carros=${escolhidos.map((c) => c.id).join(',')}` : ''}`;
  const tag = (s) => '#' + norm(s).replace(/[^a-z0-9]/g, '');

  function hashtags() {
    const t = ['#hotwheels', '#diecast', '#miniaturas', '#colecionador', ...escolhidos.map((c) => c.marca).filter(Boolean).map(tag)];
    if (escolhidos.some((c) => c.categoria === 'treasure_hunt')) t.push('#treasurehunt');
    if (escolhidos.some((c) => c.categoria === 'super_treasure_hunt')) t.push('#supertreasurehunt');
    if (escolhidos.some((c) => /\bzamac\b/i.test(c.cor))) t.push('#zamac');
    return [...new Set(t)];
  }
  function titulo() {
    const [c] = escolhidos;
    if (escolhidos.length === 1) return c.ano ? `${c.modelo} (${c.ano})` : c.modelo;
    const modelos = new Set(escolhidos.map((x) => x.modelo));
    return modelos.size === 1 ? `${escolhidos.length} versões do ${c.modelo} na minha coleção` : `${escolhidos.length} carrinhos da minha coleção`;
  }
  function legenda() {
    if (!escolhidos.length) return '';
    const [c] = escolhidos;
    const mesmo = new Set(escolhidos.map((x) => x.modelo)).size === 1;
    const corpo = escolhidos.length === 1
      ? [[c.serie, c.numero].filter(Boolean).join(' '), c.cor, c.rodas && `Rodas ${c.rodas}`].filter(Boolean).join('\n')
      : escolhidos.map((x) => `• ${[mesmo ? null : x.modelo, x.ano, x.cor].filter(Boolean).join(', ')}`).join('\n');
    return `${titulo()}\n\n${corpo}\n\n${link()}\n\n${hashtags().join(' ')}`;
  }
  // Redes com limite: usa a legenda se couber; senão, título, link e as hashtags que couberem.
  function limitada(max) {
    const texto = $('#legenda').value.trim();
    if (texto.length <= max) return texto;
    const url = link().length <= max / 2 ? link() : G.url;
    const inicio = editada ? texto.split('\n')[0] : titulo();
    const espaco = max - url.length - 2;
    let r = `${inicio.length > espaco ? `${inicio.slice(0, espaco - 1)}…` : inicio}\n\n${url}`;
    for (const h of hashtags()) if (r.length + h.length + 2 <= max) r += (r.endsWith(url) ? '\n\n' : ' ') + h;
    return r.length <= max ? r : r.slice(0, max);
  }

  // ---------- Redes ----------
  const q = encodeURIComponent;
  const IMAGEM = [
    // Instagram e TikTok não aceitam texto pela URL nem têm link clicável na legenda
    { nome: 'Instagram', url: () => 'https://www.instagram.com/', copia: () => semLink(), max: 20 },
    { nome: 'TikTok', url: () => 'https://www.tiktok.com/upload', copia: () => semLink(), max: 35 },
    { nome: 'X', url: () => `https://x.com/intent/post?text=${q(limitada(280))}`, copia: () => limitada(280), max: 4 },
    { nome: 'Threads', url: () => `https://www.threads.com/intent/post?text=${q(limitada(500))}`, copia: () => limitada(500), max: 20 },
    { nome: 'Bluesky', url: () => `https://bsky.app/intent/compose?text=${q(limitada(300))}`, copia: () => limitada(300), max: 4 },
    { nome: 'Facebook', url: () => 'https://www.facebook.com/', copia: () => $('#legenda').value, max: 20 },
  ];
  const LINK = [
    { nome: 'WhatsApp', url: () => `https://wa.me/?text=${q($('#legenda').value)}` },
    { nome: 'Telegram', url: () => `https://t.me/share/url?url=${q(link())}&text=${q(semLink(''))}` },
    { nome: 'Facebook', url: () => `https://www.facebook.com/sharer/sharer.php?u=${q(link())}`, copia: () => $('#legenda').value },
    { nome: 'LinkedIn', url: () => `https://www.linkedin.com/sharing/share-offsite/?url=${q(link())}`, copia: () => $('#legenda').value },
    { nome: 'Pinterest', url: () => `https://www.pinterest.com/pin/create/button/?url=${q(link())}&media=${q(`${G.url}fotos/${escolhidos[0].id}_p.jpg`)}&description=${q(limitada(500))}` },
  ];
  const semLink = (troca = CURTO) => $('#legenda').value.replace(link(), troca).replace(/\n{3,}/g, '\n\n').trim();
  const avisar = (t) => { $('#aviso-post').textContent = t; };

  for (const [alvo, redes] of [['#redes-imagem', IMAGEM], ['#redes-link', LINK]]) {
    redes.forEach((r) => {
      r.a = Object.assign(document.createElement('a'), { textContent: r.nome, target: '_blank', rel: 'noopener' });
      r.a.addEventListener('click', () => {
        const comImagem = redes === IMAGEM;
        const copiado = r.copia ? copiar(r.copia()) : Promise.resolve(false);
        if (comImagem) baixar();
        copiado.then((ok) => {
          const passos = [];
          if (comImagem) passos.push(`Anexe ${arquivos.length === 1 ? 'a imagem baixada' : 'as imagens baixadas'} no ${r.nome}.`);
          if (r.copia) passos.push(ok ? 'A legenda está copiada: é só colar, se ainda não estiver lá.' : 'Não consegui copiar a legenda: use o botão Copiar legenda.');
          if (comImagem && arquivos.length > r.max) passos.push(`O ${r.nome} aceita até ${r.max} imagens por post; "Todos em uma só" resolve.`);
          avisar(passos.join(' ') || `${r.nome} aberto em outra aba.`);
        });
      });
      $(alvo).append(r.a);
    });
  }
  function atualizarTexto() {
    if (!escolhidos.length) return;
    [...IMAGEM, ...LINK].forEach((r) => { r.a.href = r.url(); });
    const n = $('#legenda').value.length;
    $('#tamanho').textContent = `${n} caracteres${n > 280 ? '. No X, no Bluesky e no Threads, vai uma versão curta quando não couber' : ''}`;
    $('#refazer').hidden = !editada;
    avisar('');
  }
  $('#legenda').addEventListener('input', () => { editada = true; atualizarTexto(); });
  $('#refazer').addEventListener('click', () => { editada = false; $('#legenda').value = legenda(); atualizarTexto(); });

  // ---------- Imagens ----------
  let arquivos = [];
  let rodada = 0;
  const fotos = new Map();
  function carregar(c) {
    if (!fotos.has(c.id)) {
      const img = new Image();
      img.src = `fotos/${c.foto}`;
      fotos.set(c.id, img.decode().then(() => img));
    }
    return fotos.get(c.id);
  }

  function texto(x, t, px, py, larg, tam, fonte) {
    do { x.font = fonte.replace('%', tam); } while (x.measureText(t).width > larg && (tam -= 1) > 12);
    while (x.measureText(t).width > larg && t.length > 2) t = `${t.slice(0, -2)}…`;
    x.fillText(t, px, py);
  }

  // Desenha a estante: nicho com a foto, pista laranja e etiqueta, como no site
  async function desenhar(lista, [W, altura]) {
    // No Story, a interface do app cobre o topo e o pé: o conteúdo fica entre eles
    const topo = altura > 1800 ? 220 : 0;
    const H = altura - topo;
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: altura });
    const x = cv.getContext('2d');
    x.fillStyle = '#17343b';
    x.fillRect(0, 0, W, altura);
    x.fillStyle = '#0f262c';
    for (let i = 20; i < W; i += 40) for (let j = 20; j < altura; j += 40) { x.beginPath(); x.arc(i, j, 3, 0, 7); x.fill(); }

    const m = 44, rodape = 84, vao = 24, sozinho = lista.length === 1;
    const extra = (w) => w * (sozinho ? .2 : .27) + w * .02; // etiqueta e pista, em proporção à largura
    let melhor = { w: 0 };
    for (let col = 1; col <= lista.length; col++) {
      const lin = Math.ceil(lista.length / col);
      const porLargura = (W - 2 * m - vao * (col - 1)) / col;
      const porAltura = (H - topo - m - rodape - vao * (lin - 1)) / lin / (.75 + extra(1));
      const w = Math.min(porLargura, porAltura);
      if (w > melhor.w) melhor = { w, col, lin };
    }
    const { w, col, lin } = melhor;
    const h = w * .75 + extra(w);
    const y0 = topo + m + (H - topo - m - rodape - (lin * h + (lin - 1) * vao)) / 2;

    for (const [i, c] of lista.entries()) {
      const linha = Math.floor(i / col);
      const naLinha = Math.min(col, lista.length - linha * col);
      const px = (W - (naLinha * w + (naLinha - 1) * vao)) / 2 + (i % col) * (w + vao);
      const py = y0 + linha * (h + vao);
      const img = await carregar(c);
      const fh = w * .75, pista = w * .02;
      const esc = Math.max(w / img.naturalWidth, fh / img.naturalHeight); // preenche o nicho, como object-fit: cover
      const sw = w / esc, sh = fh / esc;
      x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, px, py, w, fh);
      x.fillStyle = '#c94a00'; x.fillRect(px, py + fh, w, pista);
      x.fillStyle = '#ff6a13'; x.fillRect(px, py + fh + pista * .2, w, pista * .55);
      const ey = py + fh + pista, eh = h - fh - pista, p = w * .035;
      x.fillStyle = '#fff'; x.fillRect(px, ey, w, eh);
      x.fillStyle = '#13262b';
      x.textBaseline = 'alphabetic';
      if (sozinho) {
        texto(x, c.modelo, px + p, ey + eh * .5, w - 2 * p, w * .085, "700 %px 'Barlow Condensed'");
        x.fillStyle = '#41585d';
        texto(x, [c.ano, c.cor, [c.serie, c.numero].filter(Boolean).join(' ')].filter(Boolean).join('  |  '), px + p, ey + eh * .82, w - 2 * p, w * .04, "500 %px 'Barlow'");
      } else {
        texto(x, c.modelo, px + p, ey + eh * .45, w - 2 * p, w * .105, "700 %px 'Barlow Condensed'");
        x.fillStyle = '#41585d';
        texto(x, [c.ano, c.cor].filter(Boolean).join(', '), px + p, ey + eh * .8, w - 2 * p, w * .07, "500 %px 'Barlow'");
      }
      const selos = [{ treasure_hunt: 'TH', super_treasure_hunt: 'STH', rlc: 'RLC' }[c.categoria], /\bzamac\b/i.test(c.cor) && 'ZAMAC'].filter(Boolean);
      let sx = px + p;
      for (const s of selos) {
        const t = Math.max(w * .045, 16);
        x.font = `600 ${t}px 'Barlow'`;
        const sw2 = x.measureText(s).width + t;
        x.fillStyle = '#ffd23f'; x.fillRect(sx, py + p, sw2, t * 1.6);
        x.fillStyle = '#13262b'; x.fillText(s, sx + t / 2, py + p + t * 1.15);
        sx += sw2 + 6;
      }
    }
    x.fillStyle = '#eef4f3';
    x.font = "700 38px 'Barlow Condensed'";
    x.fillText(G.titulo, m, H - 30);
    x.textAlign = 'right';
    x.font = "500 28px 'Barlow'";
    x.fillText(CURTO, W - m, H - 31);
    return new Promise((ok, erro) => { cv.toBlob((b) => (b ? ok(b) : erro(new Error('canvas'))), 'image/jpeg', .92); });
  }

  const marcado = (n) => $(`input[name=${n}]:checked`).value;
  function pronto(sim) {
    ['#compartilhar', '#baixar'].forEach((s) => { $(s).disabled = !sim; });
    $('#redes-imagem').inert = !sim;
    $('#previa').setAttribute('aria-busy', !sim);
  }

  async function gerar() {
    const minha = ++rodada;
    pronto(false);
    if (!escolhidos.length) return;
    const formato = marcado('formato');
    const grupos = marcado('modo') === 'montagem' ? [escolhidos.slice()] : escolhidos.map((c) => [c]);
    const novos = [];
    try {
      await Promise.all(["700 40px 'Barlow Condensed'", "500 28px 'Barlow'", "600 28px 'Barlow'"].map((f) => document.fonts.load(f)));
      for (const g of grupos) {
        const blob = await desenhar(g, FORMATOS[formato]);
        if (minha !== rodada) return; // a seleção mudou no meio do caminho
        const nome = g.length > 1 ? `hotwheels-${g.length}-carrinhos` : `hotwheels-${novos.length + 1}-${norm(g[0].modelo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
        novos.push(new File([blob], `${nome}.jpg`, { type: 'image/jpeg' }));
      }
    } catch (e) {
      console.error(e);
      if (minha === rodada) $('#previa').textContent = 'Não foi possível gerar as imagens. Recarregue a página e tente de novo.';
      return;
    }
    arquivos = novos;
    $('#previa').querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    $('#previa').replaceChildren(...arquivos.map((f, i) => Object.assign(new Image(), { src: URL.createObjectURL(f), alt: `Imagem ${i + 1} de ${arquivos.length}` })));
    $('#baixar').textContent = arquivos.length === 1 ? 'Baixar imagem' : `Baixar ${arquivos.length} imagens`;
    $('#compartilhar').hidden = !navigator.canShare?.({ files: arquivos });
    if ($('#compartilhar').hidden && navigator.canShare?.({ files: arquivos.slice(0, 1) })) {
      avisar('O aparelho não compartilha tantas imagens de uma vez. Use "Todos em uma só" ou baixe as imagens.');
    }
    pronto(true);
  }
  document.querySelectorAll('#editor input[type=radio]').forEach((r) => r.addEventListener('change', gerar));

  async function baixar() {
    for (const f of arquivos.slice()) {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(f), download: f.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      await new Promise((r) => { setTimeout(r, 250); }); // navegadores descartam downloads simultâneos
    }
  }
  async function copiar(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch { return false; }
  }

  $('#baixar').addEventListener('click', baixar);
  $('#copiar').addEventListener('click', async () => {
    if (await copiar($('#legenda').value)) return avisar('Legenda copiada.');
    $('#legenda').select();
    avisar('Selecionei a legenda: copie com Ctrl+C.');
  });
  $('#compartilhar').addEventListener('click', async () => {
    const t = $('#legenda').value;
    copiar(t); // alguns apps, como o Instagram, ignoram o texto: fica pronto para colar
    try {
      await navigator.share({ files: arquivos, text: t });
      avisar('Se a legenda não apareceu no app, é só colar: ela está copiada.');
    } catch (e) {
      if (e.name !== 'AbortError') avisar('O aparelho não aceitou o compartilhamento. Use Baixar imagens.');
    }
  });

  // No celular, o atalho some quando o editor já está na tela
  new IntersectionObserver(([e]) => { $('#ir').classList.toggle('fora', e.isIntersecting); }, { rootMargin: '0px 0px -30% 0px' }).observe($('#post'));

  pintar();
})();
