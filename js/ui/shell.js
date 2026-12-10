// Trilho lateral (navegação + troca de perfil) e barra superior.
import { html, $, esc } from '../core/dom.js';
import { ROLES, NAV, canNav, can } from '../core/rbac.js';
import * as store from '../core/store.js';
import { TODAY, NOW_MIN, hm, fmtDate, cap } from '../core/format.js';
import { icon, brandMark } from './icons.js';
import { searchPacientes, cobStatus } from '../api/client.js';
import { avatar, tapes } from './labels.js';

function badgeFor(id, role) {
  const db = store.db();
  if (id === 'atendimento' && role === 'profissional') {
    const n = db.evolucoes.filter((e) => e.status === 'rascunho' && e.profId === db.usuarios.profissional.id).length;
    return n ? html`<span class="count" title="Evoluções a assinar">${n}</span>` : '';
  }
  if (id === 'financeiro' && can(role, 'financeiro:ver')) {
    const n = db.cobrancas.filter((c) => cobStatus(c) === 'vencido').length;
    return n ? html`<span class="count" title="Cobranças vencidas">${n}</span>` : '';
  }
  return '';
}

export const tema = () => (store.ui().tema === 'escuro' ? 'escuro' : 'claro');
export function applyTema() { document.documentElement.dataset.tema = tema(); }

function themeButton() {
  const dark = tema() === 'escuro';
  return html`<button id="themeBtn" class="iconbtn" type="button" aria-pressed="${dark}" aria-label="Tema escuro" title="${dark ? 'Voltar ao tema claro' : 'Usar tema escuro'}">${icon(dark ? 'moon' : 'sun')}</button>`;
}

export function renderShell(route) {
  const role = store.role();
  const u = store.db().usuarios[role];
  const prof = role === 'profissional' ? store.db().profissionais.find((p) => p.id === u.id) : null;
  const active = route.name === 'paciente' ? 'pacientes' : route.name;
  document.body.dataset.role = role;

  $('#rail').innerHTML = String(html`
    <a class="brand" href="#${ROLES[role].home}" aria-label="Arco Fisioterapia e Pilates, início">${brandMark(42)}<div><b>arco</b><span>Fisioterapia e Pilates</span></div></a>
    <nav class="nav" aria-label="Principal">
      ${NAV.filter((n) => canNav(role, n)).map((n) => html`<a href="#${n.id}" ${active === n.id ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${n.label}</span>${badgeFor(n.id, role)}</a>`)}
    </nav>
    <div class="rail-foot">
      <div class="me">
        <span class="avatar">${u.nome.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
        <div><b>${u.nome}</b><span>${prof ? prof.crefito : u.cargo}</span></div>
      </div>
      <div class="roleswitch" role="group" aria-label="Ver o sistema como">
        <p>Protótipo: ver o sistema como</p>
        <div class="grid">
          ${Object.entries(ROLES).map(([k, r]) => html`<button type="button" data-role="${k}" aria-pressed="${k === role}" title="${r.desc}">${r.label}</button>`)}
        </div>
      </div>
      <button class="linkbtn" type="button" data-reset>Restaurar dados de exemplo</button>
    </div>`);

  const showSearch = can(role, 'pacientes:ver');
  $('#topbar').innerHTML = String(html`
    <button id="menuBtn" class="iconbtn" type="button" aria-label="Abrir menu" aria-controls="rail">${icon('menu')}</button>
    ${showSearch ? html`<div class="search" role="search">
      ${icon('search')}
      <input id="gsearch" type="search" placeholder="Buscar paciente" autocomplete="off" aria-label="Buscar paciente" aria-controls="gsearch-results">
      <div class="search-results" id="gsearch-results" role="listbox"></div>
    </div>` : html`<b class="topbrand">Portal do paciente</b>`}
    <div class="clock"><b>${hm(NOW_MIN)}</b><span>${cap(fmtDate(TODAY, 'dowlong'))}</span></div>
    <span class="rolebadge">${ROLES[role].label}</span>
    ${themeButton()}`);
}

export function bindShell({ onRole, onReset }) {
  document.addEventListener('click', (ev) => {
    const rb = ev.target.closest('.roleswitch [data-role]');
    if (rb) { document.body.classList.remove('nav-open'); onRole(rb.dataset.role); return; }
    if (ev.target.closest('[data-reset]')) { onReset(); return; }
    const tb = ev.target.closest('#themeBtn');
    if (tb) {
      store.setUi({ tema: tema() === 'escuro' ? 'claro' : 'escuro' }, false);
      applyTema();
      tb.outerHTML = String(themeButton());
      $('#themeBtn')?.focus();
      return;
    }
    if (ev.target.closest('#menuBtn')) { document.body.classList.toggle('nav-open'); return; }
    if (ev.target.closest('#rail a')) document.body.classList.remove('nav-open');
    if (document.body.classList.contains('nav-open') && !ev.target.closest('#rail')) document.body.classList.remove('nav-open');
    if (!ev.target.closest('.search')) $('#gsearch-results')?.classList.remove('open');
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id !== 'gsearch') return;
    const box = $('#gsearch-results');
    const list = searchPacientes(ev.target.value);
    if (!ev.target.value.trim()) { box.classList.remove('open'); return; }
    box.innerHTML = list.length
      ? String(html`${list.map((p) => html`<a href="#paciente-${p.id}" role="option">${avatar(p, 'sm')}<span class="grow"><b>${p.nome}</b></span>${tapes(p.modalidade)}</a>`)}`)
      : `<p class="muted small" style="padding:10px">Nenhum paciente com “${esc(ev.target.value)}”.</p>`;
    box.classList.add('open');
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.target.id === 'gsearch' && ev.key === 'Enter') {
      const first = $('#gsearch-results a');
      if (first) { location.hash = first.getAttribute('href'); ev.target.value = ''; $('#gsearch-results').classList.remove('open'); }
    }
    if (ev.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      const s = $('#gsearch'); if (s) { ev.preventDefault(); s.focus(); }
    }
  });
}
