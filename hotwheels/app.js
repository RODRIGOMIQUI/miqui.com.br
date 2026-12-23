(async () => {
  const G = window.GARAGEM;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

  const CATEGORIAS = { mainline: 'Mainline', premium: 'Premium', treasure_hunt: 'Treasure Hunt', super_treasure_hunt: 'Super Treasure Hunt', rlc: 'RLC', other: 'Outra' };
  const CONDICOES = { loose: 'Solto', carded: 'Na cartela', damaged_card: 'Cartela danificada' };
  const SELOS = { treasure_hunt: 'TH', super_treasure_hunt: 'STH', rlc: 'RLC' };
  const CORES = [
    [/azul|blue/, '#2f7de0'], [/vermelh|red/, '#d92b2b'], [/verde|green/, '#2f9e58'], [/amarel|yellow/, '#f5c518'],
    [/laranja|orange/, '#ff7a1f'], [/rox|purple|violet/, '#7d4bc9'], [/rosa|pink/, '#ec6aa5'], [/pret|black/, '#3a4347'],
    [/branc|white/, '#f1f3f2'], [/dourad|gold/, '#c79a3b'], [/marrom|brown/, '#80553a'],
  ];
  const TITULO = document.title;
  const FILTROS = ['q', 'marca', 'categoria', 'ano', 'ordem'];
  const form = $('#filtros');

  // ---------- Dados ----------
  async function json(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  }

  $('#titulo').textContent = G.titulo;
  $('#intro').textContent = G.intro;

  let carros;
  let desejos = G.desejos;
  try {
    ({ carros } = await json('colecao.json'));
    // Com a coleção vazia, mostra carros de exemplo apenas na máquina local.
    if (!carros.length && ['localhost', '127.0.0.1'].includes(location.hostname)) {
      const ex = await json('exemplo.json');
      carros = ex.carros;
      if (!desejos.length) desejos = ex.desejos;
      $('#aviso').hidden = false;
    }
  } catch (e) {
    console.error(e);
    form.hidden = true;
    $('#vazio').textContent = 'Não foi possível carregar a coleção. Recarregue a página para tentar de novo.';
    $('#vazio').hidden = false;
    return;
  }

  const slug = (c) => `${norm([c.modelo, c.ano].filter(Boolean).join(' ')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${c.id}`;
  // Só o id (último trecho) identifica o carro: o link continua valendo se o nome mudar.
  const achar = (s) => carros.find((c) => c.id === s.split('-').pop());
  const indice = new Map(carros.map((c) => [c, norm([c.modelo, c.marca, c.serie, c.cor, c.ano, CATEGORIAS[c.categoria]].join(' '))]));
  const total = carros.reduce((s, c) => s + c.quantidade, 0);

  // ---------- Peças ----------
  function silhueta(c) {
    const cor = (CORES.find(([re]) => re.test(norm(c.cor))) || [0, '#9fb0b3'])[1];
    const roda = (x) => `<circle cx="${x}" cy="118" r="17" fill="#11181a"/><circle cx="${x}" cy="118" r="9" fill="#cfd8da"/>`;
    return `<svg viewBox="0 0 240 150" role="img" aria-label="${esc(c.modelo)}, ainda sem foto">
      <path d="M14 116v-20q0-10 12-13l36-7 28-27q5-5 13-5h48q8 0 14 5l28 26 26 6q9 3 9 13v22z" fill="${cor}"/>
      <path d="M76 76l22-20q3-3 8-3h15v23zM129 53h20q5 0 9 3l22 20h-51z" fill="#10272d"/>
      ${roda(62)}${roda(180)}</svg>`;
  }
  const imagem = (c, arquivo, extra = '') => arquivo
    ? `<img src="fotos/${esc(arquivo)}" alt="${esc([c.modelo, c.cor].filter(Boolean).join(', '))}" ${extra}>`
    : silhueta(c);

  // Selos no canto do nicho: categoria especial e carro sem pintura (ZAMAC na cor)
  const selos = (c) => [
    SELOS[c.categoria] && [SELOS[c.categoria], CATEGORIAS[c.categoria]],
    /\bzamac\b/i.test(c.cor) && ['ZAMAC', 'Metal sem pintura'],
  ].filter(Boolean);

  const nicho = (c) => `<li class="nicho"><a href="?carro=${esc(slug(c))}">
    <div class="vao">
      <div class="selos">${selos(c).map(([t, dica]) => `<span class="selo" title="${esc(dica)}">${t}</span>`).join('')}</div>
      ${c.quantidade > 1 ? `<span class="selo qtd">×${c.quantidade}</span>` : ''}
      ${imagem(c, c.miniatura || c.foto, 'loading="lazy"')}
    </div>
    <div class="pista"></div>
    <div class="etiqueta"><b>${esc(c.modelo)}</b><span>${esc([c.ano, c.cor].filter(Boolean).join(', '))}</span></div>
  </a></li>`;

  // Completa a última prateleira com nichos vazios, para a pista ir até o fim.
  function completar() {
    const ul = $('#prateleiras');
    ul.querySelectorAll('[aria-hidden]').forEach((n) => n.remove());
    const n = ul.children.length;
    if (!n || $('#lista').hidden) return;
    const colunas = getComputedStyle(ul).gridTemplateColumns.split(' ').length;
    const faltam = (colunas - (n % colunas)) % colunas;
    ul.insertAdjacentHTML('beforeend', '<li class="nicho" aria-hidden="true"><div class="vao"></div><div class="pista"></div></li>'.repeat(faltam));
  }

  // ---------- Estante ----------
  function filtrar(p) {
    const termos = norm(p.get('q')).split(/\s+/).filter(Boolean);
    // ?carros=id,id: link dos posts, mostra só aqueles, na ordem do post
    const ids = p.get('carros')?.split(',');
    const base = ids ? ids.map(achar).filter(Boolean) : carros;
    const r = base.filter((c) =>
      (!p.get('marca') || c.marca === p.get('marca')) &&
      (!p.get('categoria') || c.categoria === p.get('categoria')) &&
      (!p.get('ano') || String(c.ano) === p.get('ano')) &&
      termos.every((t) => indice.get(c).includes(t)));
    if (p.get('ordem') === 'nome') r.sort((a, b) => a.modelo.localeCompare(b.modelo, 'pt-BR'));
    if (p.get('ordem') === 'ano') r.sort((a, b) => (b.ano || 0) - (a.ano || 0));
    return r;
  }

  function mostrarEstante(p) {
    const r = filtrar(p);
    $('#prateleiras').innerHTML = r.map(nicho).join('');
    completar();
    $('#contagem').textContent = carros.length ? plural(r.length, 'carrinho na estante', 'carrinhos na estante') : '';
    $('#limpar').hidden = !['carros', ...FILTROS].some((f) => f !== 'ordem' && p.get(f));
    $('#vazio').hidden = r.length > 0;
    $('#vazio').textContent = carros.length
      ? 'Nenhum carrinho com esses filtros. Limpe os filtros para ver a estante inteira.'
      : 'A estante está sendo montada. Volte em breve.';
  }

  // ---------- Carro ----------
  function mostrarCarro(c) {
    const el = $('#carro');
    if (!c) {
      document.title = `Carrinho não encontrado · ${G.titulo}`;
      el.innerHTML = '<a href="./" data-voltar>← Voltar à estante</a><p class="vazio">Este carrinho não está mais na garagem.</p>';
      return;
    }
    document.title = `${c.modelo} · ${G.titulo}`;
    const i = carros.indexOf(c);
    const [ant, prox] = [carros[i - 1], carros[i + 1]];
    const nome = (v) => esc(v.modelo === c.modelo && v.cor ? `${v.modelo}, ${v.cor}` : v.modelo);
    const ficha = [
      ['Marca', c.marca], ['Ano de lançamento', c.ano], ['Ano do molde', c.anoMolde], ['Série', c.serie], ['Número', c.numero],
      ['Cor', c.cor], ['Rodas', c.rodas], ['Categoria', CATEGORIAS[c.categoria]], ['Estado', CONDICOES[c.condicao]],
      ['Unidades', c.quantidade > 1 ? c.quantidade : null],
    ].filter(([, v]) => v);
    el.innerHTML = `
      <a href="./" data-voltar>← Voltar à estante</a>
      <div class="carro-grade">
        <div><div class="vao">${imagem(c, c.foto)}</div><div class="pista"></div></div>
        <div>
          <h1>${esc(c.modelo)}</h1>
          <dl class="ficha">${ficha.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          <button type="button" id="compartilhar">Compartilhar</button>
        </div>
      </div>
      <nav class="vizinhos" aria-label="Outros carrinhos">
        ${ant ? `<a href="?carro=${esc(slug(ant))}">← ${nome(ant)}</a>` : ''}
        ${prox ? `<a class="proximo" href="?carro=${esc(slug(prox))}">${nome(prox)} →</a>` : ''}
      </nav>`;
    $('#compartilhar').addEventListener('click', async (e) => {
      const botao = e.currentTarget;
      const url = new URL(`c/${c.id}.html`, location.href).href; // tem a foto do carro para a prévia nas redes
      try {
        if (navigator.share) return await navigator.share({ title: document.title, url });
        await navigator.clipboard.writeText(url);
        botao.textContent = 'Link copiado';
      } catch (err) {
        if (err.name !== 'AbortError') botao.textContent = 'Copie o link na barra de endereço';
      }
    });
  }

  // ---------- Navegação ----------
  let ultimaEstante = './';
  let rolagem = 0;

  function render() {
    const p = new URLSearchParams(location.search);
    const id = p.get('carro');
    $('#lista').hidden = id !== null;
    $('#carro').hidden = id === null;
    if (id !== null) return mostrarCarro(achar(id));
    document.title = TITULO;
    FILTROS.forEach((f) => { form.elements[f].value = p.get(f) || ''; });
    ultimaEstante = location.pathname + location.search;
    mostrarEstante(p);
  }

  function ir(url) {
    const naEstante = !$('#lista').hidden;
    if (naEstante) rolagem = scrollY;
    history.pushState(null, '', url);
    render();
    if (!$('#carro').hidden) {
      scrollTo({ top: 0, behavior: 'instant' });
      $('#carro').focus({ preventScroll: true });
    }
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const url = new URL(a.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname) return;
    if (a.hasAttribute('data-voltar')) {
      e.preventDefault();
      ir(ultimaEstante);
      scrollTo({ top: rolagem, behavior: 'instant' });
    } else if (url.hash) {
      e.preventDefault();
      if ($('#lista').hidden) ir(ultimaEstante);
      $(url.hash)?.scrollIntoView();
    } else {
      e.preventDefault();
      ir(url.href);
      if (a.hasAttribute('data-filtro')) $('#estante').scrollIntoView();
    }
  });
  addEventListener('popstate', () => {
    const vinhaDoCarro = $('#lista').hidden;
    render();
    if (vinhaDoCarro && !$('#lista').hidden) scrollTo({ top: rolagem, behavior: 'instant' });
  });

  function aplicarFiltros() {
    const p = new URLSearchParams();
    FILTROS.forEach((f) => { if (form.elements[f].value.trim()) p.set(f, form.elements[f].value); });
    const qs = p.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
    ultimaEstante = location.pathname + location.search;
    mostrarEstante(p);
  }
  form.addEventListener('input', aplicarFiltros);
  form.addEventListener('submit', (e) => e.preventDefault());
  $('#limpar').addEventListener('click', () => {
    const ordem = form.elements.ordem.value;
    form.reset();
    form.elements.ordem.value = ordem;
    aplicarFiltros();
    form.elements.q.focus();
  });
  addEventListener('resize', completar);

  // ---------- Números, desejos e opções dos filtros ----------
  function contar(chave) {
    const m = new Map();
    carros.forEach((c) => { const k = chave(c); if (k) m.set(k, (m.get(k) || 0) + c.quantidade); });
    return [...m];
  }
  const opcoes = (nome, itens) => form.elements[nome].insertAdjacentHTML('beforeend',
    itens.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(''));

  const marcas = contar((c) => c.marca).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const categorias = contar((c) => c.categoria).sort((a, b) => b[1] - a[1]);
  const decadas = contar((c) => c.ano && Math.floor(c.ano / 10) * 10).sort((a, b) => b[0] - a[0]);

  opcoes('marca', marcas.map(([m]) => [m, m]).sort((a, b) => a[0].localeCompare(b[0])));
  opcoes('categoria', categorias.map(([c]) => [c, CATEGORIAS[c] || c]));
  opcoes('ano', contar((c) => c.ano).map(([a]) => [a, a]).sort((a, b) => b[0] - a[0]));

  if (carros.length) {
    $('#placa').innerHTML = `<small>Na garagem</small><strong>${String(total).padStart(4, '0')}</strong>`;
    $('#placa').setAttribute('aria-label', plural(total, 'miniatura na garagem', 'miniaturas na garagem'));
    $('#placa').setAttribute('role', 'img');
    $('#placa').hidden = false;

    const modelos = new Set(carros.map((c) => norm(c.modelo))).size;
    const cacas = carros.filter((c) => /treasure_hunt/.test(c.categoria)).reduce((s, c) => s + c.quantidade, 0);
    const coluna = (titulo, itens) => itens.length ? `<div><h3>${titulo}</h3><ul>${itens.join('')}</ul></div>` : '';
    const filtro = (k, v, t, n) => `<li><a data-filtro href="?${k}=${encodeURIComponent(v)}"><span>${esc(t)}</span><b>${n}</b></a></li>`;
    $('#quadro').innerHTML = `
      <dl class="totais">
        ${[['Miniaturas', total], ['Modelos diferentes', modelos], ['Marcas', marcas.length], ['Treasure Hunts', cacas]]
          .map(([t, n]) => `<div><dt>${t}</dt><dd>${n.toLocaleString('pt-BR')}</dd></div>`).join('')}
      </dl>
      <div class="colunas">
        ${coluna('Marcas mais presentes', marcas.slice(0, 8).map(([m, n]) => filtro('marca', m, m, n)))}
        ${coluna('Por categoria', categorias.map(([c, n]) => filtro('categoria', c, CATEGORIAS[c] || c, n)))}
        ${coluna('Por década', decadas.map(([d, n]) => `<li><div><span>Anos ${d}</span><b>${n}</b></div></li>`))}
      </div>`;
    $('#numeros').hidden = false;
  } else {
    form.hidden = true;
  }

  if (desejos.length) {
    $('#procurados').innerHTML = desejos.map((d) => `<li>
      <div><b>${esc(d.modelo)}</b><span>${esc(d.detalhe)}</span></div>
      <a href="mailto:${esc(G.email)}?subject=${encodeURIComponent(`Hot Wheels: tenho o ${d.modelo}`)}">Tenho este</a></li>`).join('');
    $('#desejos').hidden = false;
  }
  document.querySelectorAll('.topo a[href*="#"]').forEach((a) => {
    const alvo = $(new URL(a.href).hash);
    a.hidden = alvo.id !== 'estante' && alvo.hidden;
  });

  render();
  if (location.hash && !$('#lista').hidden) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
