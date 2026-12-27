// Página: configuração (config/site.json), downloads, link de bugs, animação de entrada e o diorama 3D.
// Os downloads não dependem do 3D: o diorama é importado à parte e qualquer falha dele vira a imagem estática.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const DOWNLOAD_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M11 3h2v9.6l3.3-3.3 1.4 1.4L12 16.4 6.3 10.7l1.4-1.4 3.3 3.3V3zM5 18h14v2H5z"/></svg>';

function formatDate(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0; let v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: i >= 2 ? 1 : 0 })} ${units[i]}`;
}

function el(tag, attrs = {}, html = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.innerHTML = html;
  return node;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Um download só fica disponível com url, versão, data e tamanho reais no config.
function renderDownload(d) {
  const size = formatSize(d.size_bytes);
  const ready = Boolean(d.url && d.version && d.date && size);
  const card = el('article', { class: 'dl reveal', 'aria-labelledby': `dl-${esc(d.os)}` });
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value ? esc(value) : '—'}</dd></div>`;
  card.innerHTML = `
    <div class="dl-head">
      <span class="tile" aria-hidden="true"><i class="ico ico-laptop"></i></span>
      <div><h3 id="dl-${esc(d.os)}">${esc(d.label)}</h3></div>
      <span class="dl-badge ${ready ? 'on' : 'off'}">${ready ? 'Disponível' : 'Indisponível'}</span>
    </div>
    <dl>
      ${row('Versão', d.version)}
      ${row('Publicação', d.date ? formatDate(d.date) : null)}
      ${row('Tamanho', size)}
    </dl>`;
  if (ready) {
    const fmt = d.format ? `${esc(d.format)}, ` : '';
    card.append(el('a', { class: 'pill pill-primary', href: d.url, rel: 'noopener' },
      `${DOWNLOAD_ICON} Baixar grátis para ${esc(d.label)} (${fmt}${esc(size)})`));
    if (d.requirements) card.append(el('p', { class: 'dl-req' }, `<strong>Requisitos:</strong> ${esc(d.requirements)}`));
  } else {
    card.append(el('button', { class: 'pill', type: 'button', disabled: '', 'aria-disabled': 'true' },
      `${DOWNLOAD_ICON} Download indisponível`));
    card.append(el('p', { class: 'dl-note' }, `A build para ${esc(d.label)} ainda não foi publicada.`));
  }
  return card;
}

function applyConfig(cfg) {
  for (const node of document.querySelectorAll('[data-site]')) {
    const v = cfg[node.dataset.site];
    if (v) node.textContent = v;
  }
  // Canal de bug: só aparece quando existe de verdade (bug_report.url no site.json).
  const bug = cfg.bug_report || {};
  if (bug.url) {
    for (const a of document.querySelectorAll('[data-bug-link]')) {
      a.href = bug.url;
      a.target = '_blank';
      a.rel = 'noopener';
      if (bug.label) a.textContent = bug.label;
    }
    for (const w of document.querySelectorAll('[data-bug-wrap]')) w.hidden = false;
  }
  for (const d of cfg.downloads || []) {
    const size = formatSize(d.size_bytes);
    for (const n of document.querySelectorAll(`[data-dl-size="${d.os}"]`)) if (size) n.textContent = size;
  }
  // Só os sistemas com build publicada ganham cartão; os outros viram uma linha discreta.
  const box = document.getElementById('downloads');
  const all = cfg.downloads || [];
  const live = all.filter((d) => d.url && d.version && d.date && formatSize(d.size_bytes));
  const soon = all.filter((d) => !live.includes(d));
  const nodes = live.map(renderDownload);
  if (soon.length) nodes.push(el('p', { class: 'dl-soon' }, soon.map((d) => `${esc(d.label)}: ainda sem data.`).join(' ')));
  box.classList.toggle('downloads-single', live.length === 1);
  box.replaceChildren(...nodes);
  observeReveal(box.querySelectorAll('.reveal'));
}

let revealObserver = null;
function observeReveal(nodes) {
  if (reduceMotion || !('IntersectionObserver' in window)) {
    nodes.forEach((n) => n.classList.add('in'));
    return;
  }
  revealObserver ??= new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); revealObserver.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  nodes.forEach((n, i) => { n.style.transitionDelay = `${Math.min(i % 3, 2) * 70}ms`; revealObserver.observe(n); });
}

async function loadConfig() {
  try {
    const res = await fetch('config/site.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    applyConfig(await res.json());
  } catch (err) {
    console.warn('config/site.json não carregou:', err);
    applyConfig({ downloads: [{ os: 'windows', label: 'Windows' }, { os: 'linux', label: 'Linux' }] });
  }
}

function showFallback(message) {
  document.getElementById('diorama-canvas').hidden = true;
  const img = document.getElementById('diorama-fallback');
  img.hidden = false;
  img.loading = 'eager';
  const loading = document.getElementById('diorama-loading');
  loading.classList.add('done');
  if (message) console.info(message);
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch { return false; }
}

async function startDiorama() {
  if (!webglAvailable()) { showFallback('WebGL 2 indisponível: mostrando a imagem estática.'); return; }
  try {
    const { mountDiorama } = await import('./diorama.js');
    await mountDiorama({
      host: document.getElementById('diorama'),
      canvas: document.getElementById('diorama-canvas'),
      status: document.getElementById('diorama-status'),
      bubble: document.getElementById('diorama-bubble'),
      controls: {
        left: document.getElementById('spin-left'),
        right: document.getElementById('spin-right'),
        hello: document.getElementById('say-hello'),
      },
      reduceMotion,
    });
    document.getElementById('diorama-loading').classList.add('done');
    document.getElementById('diorama-bar').hidden = false;
  } catch (err) {
    console.error('Diorama:', err);
    showFallback();
  }
}

// O diorama baixa ~8 MB (three.js + modelos): só começa quando a seção chega perto da tela.
// No celular ou com economia de dados, mostra a imagem e espera o toque no botão.
function scheduleDiorama() {
  const host = document.getElementById('diorama');
  const lite = window.matchMedia('(max-width: 640px)').matches || navigator.connection?.saveData;
  if (lite || !('IntersectionObserver' in window)) {
    const img = document.getElementById('diorama-fallback');
    img.hidden = false;
    document.getElementById('diorama-canvas').hidden = true;
    const btn = document.getElementById('diorama-start');
    btn.hidden = false;
    btn.addEventListener('click', () => {
      btn.hidden = true;
      img.hidden = true;
      document.getElementById('diorama-canvas').hidden = false;
      document.getElementById('diorama-loading').hidden = false;
      startDiorama();
    }, { once: true });
    return;
  }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    document.getElementById('diorama-loading').hidden = false;
    startDiorama();
  }, { rootMargin: '200px 0px' });
  io.observe(host);
}

// Galeria: setas para quem usa mouse (rolar de lado com a roda não é óbvio).
for (const btn of document.querySelectorAll('[data-gallery-step]')) {
  btn.addEventListener('click', () => {
    const g = document.querySelector('.gallery');
    g.scrollBy({ left: Number(btn.dataset.galleryStep) * Math.max(320, g.clientWidth * 0.6), behavior: reduceMotion ? 'auto' : 'smooth' });
  });
}

// Topo: troca a captura pelos botões (sem rotação automática).
for (const tab of document.querySelectorAll('.hero-tab')) {
  tab.addEventListener('click', () => {
    const img = document.getElementById('hero-shot');
    img.src = tab.dataset.src;
    img.alt = tab.dataset.alt;
    const tag = document.getElementById('hero-tag');
    tag.textContent = tab.dataset.tag;
    tag.classList.toggle('is-real', tab.dataset.tag === 'Captura real');
    for (const t of document.querySelectorAll('.hero-tab')) t.setAttribute('aria-pressed', String(t === tab));
  });
}

observeReveal(document.querySelectorAll('.reveal'));
loadConfig();
scheduleDiorama();
