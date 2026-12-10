// Ponto de entrada: carrega o estado, desenha o shell e roteia pelo hash (#agenda, #paciente-p-marina...).
import * as store from './core/store.js';
import { $, html } from './core/dom.js';
import { ROLES, NAV, canNav, can, ACCESS_TEXT } from './core/rbac.js';
import { renderShell, bindShell, applyTema } from './ui/shell.js';
import { initOverlay, closeOverlay, toast, isOpenInHost, onClose } from './ui/overlay.js';
import { disconnectFigures } from './ui/charts.js';
import { icon } from './ui/icons.js';

import * as dashboard from './views/dashboard.js';
import * as agenda from './views/agenda.js';
import * as pacientes from './views/pacientes.js';
import * as paciente from './views/paciente.js';
import * as atendimento from './views/atendimento.js';
import * as financeiro from './views/financeiro.js';
import * as portal from './views/portal.js';

const VIEWS = { inicio: dashboard, agenda, pacientes, paciente, atendimento, financeiro, portal };
const ROUTE_PERM = {
  inicio: NAV[0], agenda: NAV[1], pacientes: NAV[2], paciente: NAV[2], atendimento: NAV[3], financeiro: NAV[4], portal: NAV[5],
};
const NAMES = Object.keys(VIEWS).sort((a, b) => b.length - a.length);

function parse() {
  const h = decodeURIComponent(location.hash.slice(1));
  for (const n of NAMES) {
    if (h === n) return { name: n, param: null };
    if (h.startsWith(`${n}-`)) return { name: n, param: h.slice(n.length + 1) };
  }
  return { name: ROLES[store.role()].home, param: null };
}

let current = null;
let token = 0;
let lastKey = '';
let deferred = false;

export function go(hash) { if (location.hash === `#${hash}`) render(); else location.hash = hash; }

function deniedView(kind) {
  const t = ACCESS_TEXT[kind] || ACCESS_TEXT.prontuario;
  return {
    html: html`<section class="denied">
      <div class="lockart">${icon('lock', 'lg')}</div>
      <h1>${t.title}</h1>
      <p>${t.body}</p>
      <ul>${t.pode.map((x) => html`<li>${icon('check')}<span>${x}</span></li>`)}${t.naoPode.map((x) => html`<li class="muted">${icon('x')}<span>${x}</span></li>`)}</ul>
      <a class="btn primary" href="#${ROLES[store.role()].home}">Voltar para o início</a>
    </section>`,
  };
}

async function render() {
  if (isOpenInHost()) { deferred = true; return; }
  const my = ++token;
  const route = parse();
  const role = store.role();
  renderShell(route);
  const key = `${role}|${route.name}|${route.param}`;
  const routeChanged = key !== lastKey;
  lastKey = key;
  let out;
  if (role === 'paciente' && route.name !== 'portal') { location.replace('#portal'); return; }
  if (!canNav(role, ROUTE_PERM[route.name])) {
    out = deniedView(route.name === 'financeiro' ? 'financeiro' : 'prontuario');
  } else {
    try {
      out = await VIEWS[route.name].render({ route, role, go, refresh: render });
    } catch (e) {
      console.error(e);
      out = e.status === 403 ? deniedView('prontuario') : { html: html`<div class="empty"><b>Não foi possível abrir esta tela.</b>${e.message}</div>` };
    }
  }
  if (my !== token) return;
  disconnectFigures();
  const el = $('#view');
  const y = window.scrollY;
  el.innerHTML = String(out.html);
  current = out;
  document.title = `${out.title ? `${out.title} · ` : ''}Arco Fisioterapia e Pilates`;
  out.mount?.(el);
  if (routeChanged) { window.scrollTo(0, 0); el.focus({ preventScroll: true }); } else window.scrollTo(0, y);
}

function bindView() {
  const el = $('#view');
  const call = (attr, ev) => {
    const a = ev.target.closest(`[${attr}]`);
    if (!a || !el.contains(a)) return false;
    const name = a.getAttribute(attr);
    const fn = current?.actions?.[name];
    if (!fn) return false;
    if (attr === 'data-action' || attr === 'data-submit') ev.preventDefault();
    fn(a, ev);
    return true;
  };
  el.addEventListener('click', (ev) => call('data-action', ev));
  el.addEventListener('input', (ev) => call('data-input', ev));
  el.addEventListener('change', (ev) => call('data-change', ev));
  el.addEventListener('submit', (ev) => { const f = ev.target.closest('form[data-submit]'); if (f) { ev.preventDefault(); current?.actions?.[f.dataset.submit]?.(f, ev); } });
  el.addEventListener('keydown', (ev) => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[data-action][role=button], tr[data-action]')) { ev.preventDefault(); call('data-action', ev); }
  });
}

function boot() {
  store.load();
  applyTema();
  initOverlay();
  bindView();
  bindShell({
    onRole: (r) => { closeOverlay(); store.setRole(r); location.hash = ROLES[r].home; render(); toast(`Agora você vê o sistema como ${ROLES[r].label.toLowerCase()}.`); },
    onReset: () => { store.reset(); toast('Dados de exemplo restaurados.'); },
  });
  store.on((kind) => { if (kind === 'data' || kind === 'ui') render(); });
  onClose(() => { if (deferred) { deferred = false; render(); } });
  window.addEventListener('hashchange', () => { closeOverlay(); deferred = false; render(); });
  render();
  if ('serviceWorker' in navigator && /^(https:|http:\/\/localhost|http:\/\/127)/.test(location.href)) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* ambiente sem service worker (ex.: visualizador em sandbox) */ });
  }
}

boot();
