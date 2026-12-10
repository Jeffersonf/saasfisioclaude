import { html } from '../core/dom.js';
import { icon } from './icons.js';

export const STATUS = {
  agendado: { label: 'Agendado', cls: 'line', ico: 'clock' },
  confirmado: { label: 'Confirmado', cls: '', ico: 'check' },
  chegou: { label: 'Chegou', cls: 'ok', ico: 'login' },
  em_atendimento: { label: 'Em atendimento', cls: 'ink', ico: 'activity' },
  realizado: { label: 'Realizado', cls: '', ico: 'checkCircle' },
  faltou: { label: 'Faltou', cls: 'crit', ico: 'x' },
  desmarcado: { label: 'Desmarcou', cls: 'strike', ico: 'undo' },
};
const PIL_LABEL = { em_atendimento: 'Em aula', realizado: 'Presente' };

export function statusChip(st, kind = 'fisio') {
  const s = STATUS[st] || STATUS.agendado;
  const label = kind === 'pilates' && PIL_LABEL[st] ? PIL_LABEL[st] : s.label;
  return html`<span class="chip ${s.cls}">${icon(s.ico)}${label}</span>`;
}

export const MODALIDADE = { fisio: 'Fisioterapia', pilates: 'Pilates', hibrido: 'Fisio + Pilates' };

export function tapes(modalidade) {
  if (modalidade === 'hibrido') return html`<span class="tapes"><span class="tape fisio">Fisio</span><span class="tape pilates">Pilates</span></span>`;
  if (modalidade === 'pilates') return html`<span class="tape pilates">Pilates</span>`;
  return html`<span class="tape fisio">Fisio</span>`;
}

export const METODO = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };
export const COB_STATUS = {
  pago: { label: 'Pago', cls: 'ok', ico: 'checkCircle' },
  pendente: { label: 'Em aberto', cls: 'warn', ico: 'clock' },
  vencido: { label: 'Vencido', cls: 'crit', ico: 'alert' },
};
export function cobChip(st) {
  const s = COB_STATUS[st];
  return html`<span class="chip ${s.cls}">${icon(s.ico)}${s.label}</span>`;
}

export const SPRINGS = { R: 'vermelha', G: 'verde', B: 'azul', Y: 'amarela' };
export function springs(code) {
  if (!code) return html`<span class="faint xs">sem mola</span>`;
  return html`<span class="springs" title="${[...code].map((c) => `mola ${SPRINGS[c]}`).join(', ')}">${[...code].map((c) => html`<i class="spring s-${c}"></i>`)}</span>`;
}

export function avatar(p, size = '') {
  const ini = p.nome.split(' ').filter((w) => w.length > 2).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return html`<span class="avatar ${size} ${p.modalidade || ''}" aria-hidden="true">${ini}</span>`;
}

export function alertList(alertas, { compact = false } = {}) {
  if (!alertas.length) return '';
  return html`<div class="alerts">${alertas.map((a) => html`<span class="alert ${a.nivel}">${icon(a.oculto ? 'lock' : a.nivel === 'crit' ? 'alert' : 'info')}<span>${compact ? '' : html`<b>${a.tipo}:</b> `}${a.texto}</span></span>`)}</div>`;
}
