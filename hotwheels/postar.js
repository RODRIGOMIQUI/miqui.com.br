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
    $('#ir').hidden = !n;
    $('#ir').textContent = `Montar postagem com ${n} ${n === 1 ? 'carrinho' : 'carrinhos'}`;
  }

  function mudou() {
    pintar();
    montar();
  }

  $('#carros').addEventListener('click', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    const c = carros[itens.indexOf(li)];
    if (escolhidos.includes(c)) escolhidos = escolhidos.filter((x) => x !== c);
    else if (escolhidos.length < MAX) escolhidos.push(c);
    else { $('#contagem').textContent = `O limite é de ${MAX} carrinhos por postagem. Tire um para incluir outro.`; return; }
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
  function completa() {
    const [c] = escolhidos;
    const mesmo = new Set(escolhidos.map((x) => x.modelo)).size === 1;
    const corpo = escolhidos.length === 1
      ? [[c.serie, c.numero].filter(Boolean).join(' '), c.cor, c.rodas && `Rodas ${c.rodas}`].filter(Boolean).join('\n')
      : escolhidos.map((x) => `• ${[mesmo ? null : x.modelo, x.ano, x.cor].filter(Boolean).join(', ')}`).join('\n');
    return `${titulo()}\n\n${corpo}\n\n${endereco()}\n\n${hashtags().join(' ')}`;
  }
  // Se não couber no limite da rede: título, link e as hashtags que couberem
  function curta(max) {
    const url = endereco().length <= max / 2 ? endereco() : G.url;
    const espaco = max - url.length - 2;
    let r = `${titulo().slice(0, espaco)}\n\n${url}`;
    for (const h of hashtags()) if (r.length + h.length + 2 <= max) r += (r.endsWith(url) ? '\n\n' : ' ') + h;
    return r;
  }
  function legenda() {
    if (rede.soLink) return link();
    const t = completa();
    return rede.limite && t.length > rede.limite ? curta(rede.limite) : t;
  }

  // ---------- Redes ----------
  // foto: como ela chega à postagem. 'link' vem no cartão do link; 'anexo' precisa ser anexada;
  // 'auto' usa o cartão com um carro e anexo com vários, porque o cartão só mostra um.
  // colar: a rede não aceita texto pela URL, então ele vai para a área de transferência.
  const q = encodeURIComponent;
  const texto = () => $('#legenda').value;
  const REDES = [
    { nome: 'Instagram', foto: 'anexo', formato: 'retrato', max: 20, limite: 2200, colar: true, linkCurto: true, url: () => 'https://www.instagram.com/' },
    { nome: 'Stories', foto: 'anexo', formato: 'story', max: 10, colar: true, soLink: true, url: () => 'https://www.instagram.com/' },
    { nome: 'Facebook', foto: 'auto', formato: 'retrato', max: 20, colar: true, url: () => (anexa() ? 'https://www.facebook.com/' : `https://www.facebook.com/sharer/sharer.php?u=${q(link())}`) },
    { nome: 'WhatsApp', foto: 'link', url: () => `https://wa.me/?text=${q(texto())}` },
    { nome: 'Threads', foto: 'auto', formato: 'retrato', max: 20, limite: 500, url: () => `https://www.threads.com/intent/post?text=${q(texto())}` },
    { nome: 'X', foto: 'auto', formato: 'quadrado', max: 4, limite: 280, url: () => `https://x.com/intent/post?text=${q(texto())}` },
    { nome: 'TikTok', foto: 'anexo', formato: 'story', max: 35, limite: 2200, colar: true, linkCurto: true, url: () => 'https://www.tiktok.com/upload' },
    { nome: 'Telegram', foto: 'link', url: () => `https://t.me/share/url?url=${q(link())}&text=${q(texto().replace(link(), '').replace(/\n{3,}/g, '\n\n').trim())}` },
    { nome: 'Bluesky', foto: 'auto', formato: 'quadrado', max: 4, limite: 300, url: () => `https://bsky.app/intent/compose?text=${q(texto())}` },
    { nome: 'Pinterest', foto: 'link', limite: 500, url: () => `https://www.pinterest.com/pin/create/button/?url=${q(link())}&media=${q(`${G.url}fotos/${escolhidos[0].id}_p.jpg`)}&description=${q(texto())}` },
    { nome: 'LinkedIn', foto: 'link', colar: true, url: () => `https://www.linkedin.com/sharing/share-offsite/?url=${q(link())}` },
  ];
  let rede = null;
  const anexa = () => rede.foto === 'anexo' || (rede.foto === 'auto' && escolhidos.length > 1);
  // Na legenda do Instagram e do TikTok o link não é clicável: vai o endereço curto
  const endereco = () => (rede.linkCurto ? CURTO : link());
  const avisar = (t) => { $('#aviso-post').textContent = t; };
  // No celular, o compartilhamento do aparelho entrega a imagem direto ao app
  const direto = () => anexa() && matchMedia('(pointer: coarse)').matches && !!arquivos.length && !!navigator.canShare?.({ files: arquivos });

  $('#redes').innerHTML = REDES.map((r) => `<label><input type="radio" name="rede" value="${r.nome}"> ${r.nome}</label>`).join('');
  $('#redes').addEventListener('change', (e) => {
    rede = REDES.find((r) => r.nome === e.target.value);
    try { localStorage.setItem('rede', rede.nome); } catch { /* sem armazenamento: só não lembra */ }
    editada = false; // cada rede tem o seu texto
    montar();
  });
  try { // já abre na última rede usada
    rede = REDES.find((r) => r.nome === localStorage.getItem('rede')) || null;
    if (rede) $(`#redes input[value="${rede.nome}"]`).checked = true;
  } catch { /* idem */ }

  let enderecoAnterior = '';
  function montar() {
    $('#postagem').hidden = !rede;
    if (!rede || !escolhidos.length) { rodada++; return; }
    // texto editado à mão fica como está, só o link acompanha a seleção
    $('#legenda').value = editada ? texto().replace(enderecoAnterior, endereco()) : legenda();
    enderecoAnterior = endereco();
    $('#rotulo').textContent = rede.soLink ? 'Link para a figurinha' : 'Texto';
    $('#legenda').rows = rede.soLink ? 2 : 9;
    $('#copiar').textContent = rede.soLink ? 'Copiar link' : 'Copiar texto';
    $('#juntar').hidden = !anexa() || escolhidos.length < 2 || escolhidos.length > rede.max;
    $('#baixar').hidden = !anexa();
    avisar('');
    atualizarTexto();
    if (anexa()) { gerar(); return; }
    rodada++; // cancela imagens que ainda estejam sendo geradas
    arquivos = [];
    const [c] = escolhidos;
    $('#previa').className = 'previa link';
    $('#previa').innerHTML = `<img src="fotos/${esc(c.id)}_p.jpg" alt="${esc(c.modelo)}"><p><small>${esc(new URL(G.url).host)}</small><b>${esc(c.ano ? `${c.modelo} (${c.ano})` : c.modelo)}</b></p>`;
    pronto(true);
  }

  function atualizarTexto() {
    const n = texto().length;
    $('#tamanho').textContent = rede.soLink ? '' : !rede.limite ? `${n} caracteres`
      : `${n} de ${rede.limite} caracteres${n > rede.limite ? `: passou do limite do ${rede.nome}` : ''}`;
    $('#refazer').hidden = !editada;
    $('#postar').href = rede.url();
  }
  $('#legenda').addEventListener('input', () => { editada = true; atualizarTexto(); });
  $('#refazer').addEventListener('click', () => { editada = false; montar(); });

  function mostrarPassos() {
    const n = arquivos.length;
    const p = [];
    if (direto()) {
      p.push(`Escolha o ${rede.soLink ? 'Instagram' : rede.nome} na lista do aparelho. ${n > 1 ? 'As imagens vão' : 'A imagem vai'} junto.`);
      p.push(rede.soLink ? 'Adicione a figurinha Link e cole o endereço, que já estará copiado.' : 'Se o texto não aparecer, é só colar: ele já estará copiado.');
    } else {
      if (anexa()) p.push(`${n > 1 ? `As ${n} imagens são baixadas` : 'A imagem é baixada'} no seu aparelho: anexe na postagem.`);
      else p.push(escolhidos.length > 1 ? `A foto do primeiro carrinho vem junto com o link, que abre os ${escolhidos.length}.` : 'A foto vem junto com o link, sem você anexar nada.');
      if (rede.soLink) p.push('Nos Stories, adicione a figurinha Link e cole o endereço, que já estará copiado. O computador pode não oferecer Stories: use o celular.');
      else p.push(rede.colar ? 'Cole o texto, que já estará copiado.' : 'O texto já abre preenchido.');
    }
    $('#passos').innerHTML = p.map((t) => `<li>${esc(t)}</li>`).join('');
  }

  $('#postar').addEventListener('click', async (e) => {
    const compartilha = direto();
    const copia = rede.colar || compartilha ? copiar(texto()) : null;
    if (compartilha) {
      e.preventDefault();
      try {
        await navigator.share({ files: arquivos, ...(rede.soLink ? {} : { text: texto() }) });
      } catch (err) {
        if (err.name !== 'AbortError') avisar('O aparelho não aceitou o compartilhamento. Baixe a imagem e anexe na rede.');
      }
      return;
    }
    if (anexa()) baixar();
    if (copia && !(await copia)) avisar(`Não consegui copiar sozinho: use o botão "${$('#copiar').textContent}".`);
  });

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

  function escrever(x, t, px, py, larg, tam, fonte) {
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
        escrever(x, c.modelo, px + p, ey + eh * .5, w - 2 * p, w * .085, "700 %px 'Barlow Condensed'");
        x.fillStyle = '#41585d';
        escrever(x, [c.ano, c.cor, [c.serie, c.numero].filter(Boolean).join(' ')].filter(Boolean).join('  |  '), px + p, ey + eh * .82, w - 2 * p, w * .04, "500 %px 'Barlow'");
      } else {
        escrever(x, c.modelo, px + p, ey + eh * .45, w - 2 * p, w * .105, "700 %px 'Barlow Condensed'");
        x.fillStyle = '#41585d';
        escrever(x, [c.ano, c.cor].filter(Boolean).join(', '), px + p, ey + eh * .8, w - 2 * p, w * .07, "500 %px 'Barlow'");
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

  function pronto(sim) {
    $('#postar').inert = !sim;
    $('#postar').textContent = `Postar ${rede.soLink ? 'nos Stories' : `no ${rede.nome}`}`;
    $('#baixar').disabled = !sim;
    $('#previa').setAttribute('aria-busy', !sim);
    if (sim) mostrarPassos();
  }

  async function gerar() {
    const minha = ++rodada;
    pronto(false);
    $('#previa').className = 'previa';
    $('#previa').querySelectorAll('img:not([src^=blob])').forEach((i) => i.parentElement.replaceChildren());
    const { formato, max } = rede;
    const grupos = escolhidos.length > max || (escolhidos.length > 1 && $('#juntar input').checked) ? [escolhidos.slice()] : escolhidos.map((c) => [c]);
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
    pronto(true);
  }
  $('#juntar input').addEventListener('change', gerar);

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
    if (await copiar(texto())) return avisar('Copiado.');
    $('#legenda').select();
    avisar('Selecionei o texto: copie com Ctrl+C.');
  });

  // No celular, o atalho some quando o editor já está na tela
  new IntersectionObserver(([e]) => { $('#ir').classList.toggle('fora', e.isIntersecting); }, { rootMargin: '0px 0px -30% 0px' }).observe($('#post'));

  pintar();
})();
