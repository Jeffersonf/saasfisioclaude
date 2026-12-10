// Gráficos desenhados em SVG no tamanho real do contêiner (texto sempre legível).
import { esc } from '../core/dom.js';
import { money, money0, fmtDate } from '../core/format.js';

const observers = new Set();

/** Liga um desenho a um .fig: redesenha quando o tamanho muda. */
export function figure(el, draw) {
  if (!el) return;
  const svg = el.querySelector('svg');
  const run = () => { const W = el.clientWidth, H = el.clientHeight; if (W > 0 && H > 0) draw(svg, W, H, el); };
  const ro = new ResizeObserver(run);
  ro.observe(el);
  observers.add(ro);
  run();
}
export function disconnectFigures() { for (const o of observers) o.disconnect(); observers.clear(); }

function tip(el, x, y, content) {
  let t = el.querySelector('.tip');
  if (!t) { t = document.createElement('div'); t.className = 'tip'; el.appendChild(t); }
  if (content == null) { t.hidden = true; return; }
  t.hidden = false;
  t.innerHTML = content;
  const w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = `${Math.max(4, Math.min(el.clientWidth - w - 4, x - w / 2))}px`;
  t.style.top = `${Math.max(4, y - h - 12)}px`;
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/* ---------- Recebimentos por dia: barras empilhadas Fisio + Pilates ---------- */
export function receiptsChart(el, { porDia, diaHoje, mesLabel }) {
  figure(el, (svg, W, H) => {
    const m = { t: 14, r: 8, b: 28, l: W < 520 ? 44 : 58 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = niceMax(Math.max(...porDia.map((d) => d.fisio + d.pilates), 1));
    const n = porDia.length, band = iw / n, bw = Math.max(3, Math.min(22, band * 0.64));
    const y = (v) => m.t + ih - (v / max) * ih;
    const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
    let s = '';
    for (const t of ticks) {
      s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" class="grid${t === 0 ? ' base' : ''}"/>`;
      if (W >= 360 || t === 0 || t === max) s += `<text x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end" class="axis">${t >= 1000 ? `${(t / 1000).toLocaleString('pt-BR')} mil` : t}</text>`;
    }
    const every = W < 520 ? 5 : n > 20 ? 3 : 1;
    porDia.forEach((d, i) => {
      const x = m.l + i * band + (band - bw) / 2;
      const future = d.dia > diaHoje;
      if (future) { s += `<rect x="${x}" y="${y(0) - 2}" width="${bw}" height="2" rx="1" class="future"/>`; }
      else {
        const hf = (d.fisio / max) * ih, hp = (d.pilates / max) * ih;
        const gap = d.fisio && d.pilates ? 2 : 0;
        if (d.fisio) s += bar(x, y(0) - hf, bw, hf, 'fisio', !d.pilates);
        if (d.pilates) s += bar(x, y(0) - hf - hp, bw, Math.max(0, hp - gap), 'pilates', true);
      }
      const nearToday = d.dia !== diaHoje && Math.abs(d.dia - diaHoje) < Math.max(2, Math.ceil(every / 2) + 1);
      if (((d.dia - 1) % every === 0 && !nearToday) || d.dia === diaHoje) s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" class="axis${d.dia === diaHoje ? ' strong' : ''}">${d.dia}</text>`;
      s += `<rect x="${m.l + i * band}" y="${m.t}" width="${band}" height="${ih}" fill="transparent" data-i="${i}" class="hit"/>`;
    });
    svg.innerHTML = s;
    svg.setAttribute('aria-label', `Recebimentos por dia em ${mesLabel}`);
    svg.onpointermove = (ev) => {
      const i = ev.target.dataset?.i;
      if (i == null) return tip(el, 0, 0, null);
      const d = porDia[i];
      if (d.dia > diaHoje) return tip(el, 0, 0, null);
      const x = m.l + i * band + band / 2;
      tip(el, x, y(d.fisio + d.pilates), `<b>Dia ${d.dia}</b><span><i class="tape-dot fisio"></i>Fisioterapia ${esc(money(d.fisio))}</span><span><i class="tape-dot pilates"></i>Pilates ${esc(money(d.pilates))}</span><span class="t-total">Total ${esc(money(d.fisio + d.pilates))}</span>`);
    };
    svg.onpointerleave = () => tip(el, 0, 0, null);
  });
}
function bar(x, y, w, h, cls, roundTop) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  if (!roundTop) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${cls}"/>`;
  return `<path d="M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z" class="${cls}"/>`;
}

/* ---------- Curva de dor (EVA 0 a 10) ---------- */
export function painChart(el, points) {
  figure(el, (svg, W, H) => {
    if (!points.length) { svg.innerHTML = ''; return; }
    const m = { t: 16, r: 34, b: 28, l: 34 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const x = (i) => m.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
    const y = (v) => m.t + ih - (v / 10) * ih;
    let s = `<rect x="${m.l}" y="${y(3)}" width="${iw}" height="${y(0) - y(3)}" class="goalband"/>`;
    s += `<text x="${m.l + 6}" y="${y(3) + 15}" class="axis">meta: até 3</text>`;
    for (const t of [0, 5, 10]) {
      s += `<line x1="${m.l}" x2="${m.l + iw}" y1="${y(t)}" y2="${y(t)}" class="grid${t === 0 ? ' base' : ''}"/><text x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end" class="axis">${t}</text>`;
    }
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
    s += `<path d="${d}" class="painline"/>`;
    points.forEach((p, i) => { s += `<circle cx="${x(i)}" cy="${y(p.v)}" r="${i === 0 ? 5 : 4}" class="${i === 0 ? 'dot-open' : 'dot'}"/>`; });
    const last = points[points.length - 1], first = points[0];
    s += `<text x="${x(points.length - 1) + 10}" y="${y(last.v) + 5}" class="lbl strong">${last.v}</text>`;
    s += `<text x="${x(0)}" y="${H - 8}" class="axis" text-anchor="start">${esc(fmtDate(first.data, 'short'))}</text>`;
    if (points.length > 1) s += `<text x="${x(points.length - 1)}" y="${H - 8}" class="axis" text-anchor="end">${esc(fmtDate(last.data, 'short'))}</text>`;
    s += `<line class="xhair" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" visibility="hidden"/>`;
    s += `<rect x="${m.l - 10}" y="${m.t}" width="${iw + 20}" height="${ih}" fill="transparent" class="hit"/>`;
    svg.innerHTML = s;
    const xh = svg.querySelector('.xhair');
    svg.onpointermove = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ev.clientX - r.left;
      let best = 0;
      points.forEach((p, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
      const p = points[best];
      xh.setAttribute('x1', x(best)); xh.setAttribute('x2', x(best)); xh.setAttribute('visibility', 'visible');
      tip(el, x(best), y(p.v), `<b>Dor ${p.v}/10</b><span>${esc(fmtDate(p.data, 'dow'))}, ${esc(p.tipo)}</span>`);
    };
    svg.onpointerleave = () => { xh.setAttribute('visibility', 'hidden'); tip(el, 0, 0, null); };
  });
}

/* ---------- Arco goniométrico ---------- */
export function goniometer(g, { animate = true } = {}) {
  const meds = g.medidas;
  const ini = meds[0].v, cur = meds[meds.length - 1].v;
  if (g.ref <= 0) {
    return `<div class="gonio-flat"><b>${esc(g.art)}, ${esc(g.mov.toLowerCase())}</b><span>Déficit de extensão: ${Math.abs(ini)}° no início, ${Math.abs(cur)}° hoje</span><div class="meter ${cur >= g.ref ? '' : 'warn'}"><i style="width:${Math.round((1 - Math.abs(cur) / Math.max(1, Math.abs(ini))) * 100)}%"></i></div></div>`;
  }
  const max = g.ref <= 30 ? 30 : g.ref <= 90 ? 90 : g.ref <= 150 ? 150 : 180;
  const W = 260, H = 158, cx = W / 2, cy = 128, r = 98;
  const ang = (v) => Math.PI - (Math.max(0, Math.min(max, v)) / max) * Math.PI;
  const pt = (v, rr = r) => [cx + rr * Math.cos(ang(v)), cy - rr * Math.sin(ang(v))];
  const arc = (a, b, rr = r) => {
    const [x1, y1] = pt(a, rr), [x2, y2] = pt(b, rr);
    return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${rr} ${rr} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };
  const step = max <= 30 ? 5 : max <= 90 ? 15 : 30;
  let ticks = '';
  for (let v = 0; v <= max; v += step) {
    const [a1, b1] = pt(v, r + 9), [a2, b2] = pt(v, r + 15);
    ticks += `<line x1="${a1.toFixed(1)}" y1="${b1.toFixed(1)}" x2="${a2.toFixed(1)}" y2="${b2.toFixed(1)}" class="tick"/>`;
  }
  const len = (Math.PI * r * cur) / max;
  const [rx1, ry1] = pt(g.ref, r - 14), [rx2, ry2] = pt(g.ref, r + 16);
  const [ix, iy] = pt(ini, r);
  const [nx1, ny1] = pt(cur, r - 36), [nx2, ny2] = pt(cur, r - 11);
  const pctRef = Math.round((cur / g.ref) * 100);
  return `<svg class="gonio" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g.art)} ${esc(g.mov)}: ${cur} graus hoje, ${ini} no início, referência ${g.ref}">
    <path d="${arc(0, max)}" class="g-track"/>
    <path d="${arc(0, Math.min(ini, max))}" class="g-ini"/>
    <path d="${arc(0, Math.min(cur, max))}" class="g-cur${animate ? ' sweep' : ''}" style="--len:${len.toFixed(1)}"/>
    ${ticks}
    <line x1="${rx1.toFixed(1)}" y1="${ry1.toFixed(1)}" x2="${rx2.toFixed(1)}" y2="${ry2.toFixed(1)}" class="g-ref"/>
    <circle cx="${ix.toFixed(1)}" cy="${iy.toFixed(1)}" r="5" class="g-inidot"/>
    <line x1="${nx1.toFixed(1)}" y1="${ny1.toFixed(1)}" x2="${nx2.toFixed(1)}" y2="${ny2.toFixed(1)}" class="g-needle"/>
    <text x="${cx}" y="${cy - 8}" text-anchor="middle" class="g-val">${cur}°</text>
    <text x="${cx}" y="${cy + 24}" text-anchor="middle" class="g-sub">${pctRef}% da referência</text>
    <text x="6" y="${cy + 24}" class="g-axis">0°</text>
    <text x="${W - 6}" y="${cy + 24}" text-anchor="end" class="g-axis">${max}°</text>
  </svg>`;
}

/* ---------- Ganho funcional (escala): halteres início → hoje ---------- */
export function scaleGain(e) {
  const meds = e.medidas;
  const a = meds[0].v, b = meds[meds.length - 1].v;
  const melhorou = e.melhor === 'maior' ? b > a : b < a;
  const pos = (v) => `${Math.max(0, Math.min(100, (v / e.max) * 100))}%`;
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const fmt = (v) => `${String(v).replace('.', ',')}${e.unidade}`;
  return `<div class="gain">
    <div class="gain-head"><b>${esc(e.nome)}</b><span class="${melhorou ? 'delta-up' : 'delta-down'}">${esc(fmt(a))} para ${esc(fmt(b))}</span></div>
    <div class="gain-track" role="img" aria-label="${esc(e.nome)}: ${esc(fmt(a))} no início, ${esc(fmt(b))} na última medida. ${e.melhor === 'maior' ? 'Maior é melhor' : 'Menor é melhor'}.">
      <i class="gain-bar ${melhorou ? 'ok' : 'bad'}" style="left:${pos(lo)};width:calc(${pos(hi)} - ${pos(lo)})"></i>
      <i class="gain-dot open" style="left:${pos(a)}"></i><i class="gain-dot" style="left:${pos(b)}"></i>
    </div>
    <div class="gain-foot"><span>0</span><span>${e.melhor === 'maior' ? 'maior é melhor' : 'menor é melhor'}</span><span>${esc(String(e.max))}</span></div>
  </div>`;
}

/* ---------- Mapa de ocupação do estúdio ---------- */
export function heatClass(oc, cap) {
  if (!cap) return 'h0';
  const r = oc / cap;
  if (r === 0) return 'h0';
  if (r <= 0.34) return 'h1';
  if (r <= 0.5) return 'h2';
  if (r < 1) return 'h3';
  return 'h4';
}
export { money0 };
