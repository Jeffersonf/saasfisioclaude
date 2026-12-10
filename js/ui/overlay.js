// Modais, gavetas laterais e avisos.
// No portal do paciente, os diálogos abrem dentro da moldura do celular (elemento com data-ovhost).
import { html, $ } from '../core/dom.js';
import { icon } from './icons.js';

let current = null;
let lastFocus = null;
const closeHooks = new Set();

function host() { return document.querySelector('[data-ovhost]') || $('#overlay'); }

export function openOverlay({ kind = 'modal', title = '', sub = '', body = '', foot = '', wide = false, actions = {}, onMount = null, label = '' }) {
  if (current) teardown();
  lastFocus = document.activeElement;
  const el = host();
  const head = title ? html`<div class="modal-head"><div><h2 id="ov-title">${title}</h2>${sub ? html`<p>${sub}</p>` : ''}</div><button class="iconbtn" data-close aria-label="Fechar">${icon('x')}</button></div>` : '';
  const closeOnly = !title ? html`<button class="iconbtn dr-close" data-close aria-label="Fechar">${icon('x')}</button>` : '';
  el.innerHTML = String(html`<div class="scrim" data-close></div><div class="${kind}${wide ? ' wide' : ''}" role="dialog" aria-modal="true" ${title ? 'aria-labelledby="ov-title"' : ''} aria-label="${label || title}">${closeOnly}${head}<div class="ov-body">${body}</div><div class="modal-foot" ${foot ? '' : 'hidden'}>${foot}</div></div>`);
  el.classList.add('open');
  current = { actions, el };
  if (el.id === 'overlay') document.body.style.overflow = 'hidden';
  const focusable = el.querySelector('[autofocus], .ov-body input:not([type=hidden]):not([type=checkbox]), .ov-body select, .ov-body textarea, .ov-body button, .ov-body a[href]');
  (focusable || el.querySelector('[data-close]:not(.scrim)'))?.focus({ preventScroll: true });
  onMount?.(el);
  return el;
}

/** Troca só o conteúdo do diálogo aberto (passos de um fluxo). */
export function updateOverlay(parts) {
  if (!current) return;
  const box = current.el.querySelector('.modal, .drawer, .sheet');
  if (!box) return;
  if (parts.body != null) box.querySelector('.ov-body').innerHTML = String(parts.body);
  if (parts.foot != null) {
    const f = box.querySelector('.modal-foot');
    f.innerHTML = String(parts.foot);
    f.hidden = !String(parts.foot);
  }
  if (parts.actions) current.actions = { ...current.actions, ...parts.actions };
  parts.onMount?.(current.el);
}

function teardown() {
  const el = current?.el || host();
  el.classList.remove('open');
  el.innerHTML = '';
  current = null;
  document.body.style.overflow = '';
}

export function closeOverlay() {
  if (!current) return;
  teardown();
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  for (const fn of closeHooks) fn();
}
export const isOpen = () => !!current;
/** Diálogo aberto dentro da tela (portal): a tela não deve ser redesenhada por baixo dele. */
export const isOpenInHost = () => !!current && current.el.hasAttribute('data-ovhost');
export const onClose = (fn) => closeHooks.add(fn);

export function initOverlay() {
  const inside = (ev) => current && current.el.contains(ev.target);
  document.addEventListener('click', (ev) => {
    if (!inside(ev)) return;
    if (ev.target.closest('[data-close]')) { if (!ev.target.closest('a[href]')) ev.preventDefault(); closeOverlay(); return; }
    const a = ev.target.closest('[data-action]');
    if (a && current.actions[a.dataset.action]) { ev.preventDefault(); ev.stopPropagation(); current.actions[a.dataset.action](a, ev); }
  }, true);
  document.addEventListener('submit', (ev) => {
    if (!inside(ev)) return;
    const f = ev.target.closest('form[data-submit]');
    ev.preventDefault(); ev.stopPropagation();
    if (f && current.actions[f.dataset.submit]) current.actions[f.dataset.submit](f, ev);
  }, true);
  document.addEventListener('input', (ev) => {
    if (!inside(ev)) return;
    const a = ev.target.closest('[data-input]');
    ev.stopPropagation();
    if (a && current.actions[a.dataset.input]) current.actions[a.dataset.input](a, ev);
  }, true);
  document.addEventListener('change', (ev) => {
    if (!inside(ev)) return;
    const a = ev.target.closest('[data-change]');
    ev.stopPropagation();
    if (a && current.actions[a.dataset.change]) current.actions[a.dataset.change](a, ev);
  }, true);
  document.addEventListener('keydown', (ev) => {
    if (!current) return;
    if (ev.key === 'Escape') { closeOverlay(); return; }
    if (ev.key === 'Tab') {
      const f = [...current.el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) { last.focus(); ev.preventDefault(); }
      else if (!ev.shiftKey && document.activeElement === last) { first.focus(); ev.preventDefault(); }
    }
  });
}

export function toast(msg, { type = 'ok', action = null, ms = 4200 } = {}) {
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.setAttribute('role', type === 'err' ? 'alert' : 'status');
  const act = !action ? '' : action.href ? html`<a href="${action.href}" target="_blank" rel="noopener">${action.label}</a>` : html`<button type="button">${action.label}</button>`;
  t.innerHTML = String(html`${icon(type === 'err' ? 'alert' : 'checkCircle')}<span>${msg}</span>${act}`);
  if (action?.run) t.querySelector('button').addEventListener('click', () => { action.run(); t.remove(); });
  box.appendChild(t);
  setTimeout(() => t.remove(), action ? Math.max(ms, 7000) : ms);
}

/** Mostra erro da API de forma útil. */
export function apiError(e) {
  console.warn(e);
  toast(e?.message || 'Não foi possível concluir. Tente de novo.', { type: 'err', ms: 6000 });
}
