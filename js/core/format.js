// Datas, horários, dinheiro e textos em pt-BR.
// O protótipo usa um "relógio de demonstração": a data real de hoje, às 10:40,
// para que a agenda tenha atendimentos passados, em curso e futuros.

export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
export const dow = (k) => parseKey(k).getDay();
export const diffDays = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 86400000);
export const monthKey = (k) => k.slice(0, 7);
export const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const hm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** Data de demonstração: hoje, se for dia útil; sábado e domingo viram a segunda seguinte. */
function computeDemoToday() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  return dateKey(d);
}
export const TODAY = computeDemoToday();
export const NOW_MIN = 10 * 60 + 40; // 10:40
/** Carimbo de data/hora para assinaturas e pagamentos: data de demonstração, relógio avançando a partir de 10:40. */
const BOOT = Date.now();
export function stamp() {
  const d = parseKey(TODAY);
  d.setHours(10, 40, 0, 0);
  return new Date(d.getTime() + (Date.now() - BOOT)).toISOString();
}
/** Monta um carimbo ISO para uma data e hora locais (dados de exemplo). */
export function isoAt(dayKey, hhmm) {
  const d = parseKey(dayKey);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

export function fmtDate(k, style = 'long') {
  const d = parseKey(k);
  if (style === 'short') return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  if (style === 'full') return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (style === 'dow') return `${DIAS_CURTOS[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  if (style === 'dowlong') return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  if (style === 'month') return `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function fmtStamp(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const stampKey = (iso) => dateKey(new Date(iso));

/** "hoje", "amanhã", "ontem" ou dia da semana + data. */
export function relDay(k) {
  const n = diffDays(TODAY, k);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  return fmtDate(k, 'dow');
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const BRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const money = (v) => BRL.format(v).replace(/ /g, ' ');
export const money0 = (v) => BRL0.format(v).replace(/ /g, ' ');
export const int = (v) => new Intl.NumberFormat('pt-BR').format(v);
export const pct = (v) => `${Math.round(v * 100)}%`;

export const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
export const initials = (nome) => nome.replace(/^(Dra?\.)\s*/, '').split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const firstName = (nome) => nome.split(' ')[0];
export const shortName = (nome) => { const p = nome.split(' '); return p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : nome; };

export function idade(nasc) {
  const t = parseKey(TODAY), n = parseKey(nasc);
  let a = t.getFullYear() - n.getFullYear();
  if (t.getMonth() < n.getMonth() || (t.getMonth() === n.getMonth() && t.getDate() < n.getDate())) a--;
  return a;
}

export function minutesUntil(dayKey, hhmm) {
  return diffDays(TODAY, dayKey) * 1440 + toMin(hhmm) - NOW_MIN;
}
export function untilLabel(mins) {
  if (mins < 0) return `há ${hoursLabel(-mins)}`;
  return `em ${hoursLabel(mins)}`;
}
function hoursLabel(m) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  if (h >= 48) return `${Math.round(h / 24)} dias`;
  return r ? `${h} h ${r} min` : `${h} h`;
}

// Valor por extenso (recibos)
const UN = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function ate999(n) {
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, parts = [];
  if (c) parts.push(CT[c]);
  if (r) parts.push(r < 20 ? UN[r] : DZ[Math.floor(r / 10)] + (r % 10 ? ` e ${UN[r % 10]}` : ''));
  return parts.join(' e ');
}
function inteiro(n) {
  if (n === 0) return 'zero';
  const mil = Math.floor(n / 1000), r = n % 1000, parts = [];
  if (mil) parts.push(mil === 1 ? 'mil' : `${ate999(mil)} mil`);
  if (r) parts.push((mil && (r < 100 || r % 100 === 0) ? 'e ' : '') + ate999(r));
  return parts.join(' ');
}
export function extenso(valor) {
  const reais = Math.floor(valor), cent = Math.round((valor - reais) * 100);
  let s = `${inteiro(reais)} ${reais === 1 ? 'real' : 'reais'}`;
  if (cent) s += ` e ${inteiro(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`;
  return s;
}
