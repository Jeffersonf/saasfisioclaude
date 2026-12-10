// Peças clínicas reutilizadas na ficha do paciente e na tela de atendimento.
import { html, raw, formData } from '../core/dom.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { fmtDate, fmtStamp, plural, relDay } from '../core/format.js';
import { icon } from './icons.js';
import { springs } from './labels.js';
import { goniometer, scaleGain } from './charts.js';
import { openOverlay, closeOverlay, toast, apiError } from './overlay.js';
import { adendoFlow } from './flows.js';

export function seal(a, { small = false } = {}) {
  if (!a) return html`<div class="seal draft">${icon('pen')}<span><b>Rascunho</b> Ainda não assinado. Pode ser editado até a assinatura.</span></div>`;
  return html`<div class="seal ${small ? 'small' : ''}">${icon('shield')}<span><b>Assinado por ${a.por}</b>, ${a.crefito}, em ${fmtStamp(a.em)}<code title="Código de verificação SHA-256">${a.hash.slice(0, 16)}…</code></span></div>`;
}

export function adendos(list) {
  if (!list?.length) return '';
  return html`<div class="adendos">${list.map((d) => html`<div class="adendo"><b>Adendo</b><p>${d.texto}</p>${seal(d, { small: true })}</div>`)}</div>`;
}

export function evolucaoBody(ev) {
  const c = ev.conteudo;
  if (ev.tipo === 'pilates') {
    return html`
      <table class="t ex"><thead><tr><th>Aparelho</th><th>Exercício</th><th>Molas</th><th>Séries</th></tr></thead><tbody>
        ${c.exercicios.map((e) => html`<tr><td>${e.aparelho}</td><td>${e.nome}</td><td>${springs(e.molas)}</td><td class="num">${e.series}</td></tr>`)}
      </tbody></table>
      <p class="small"><b>Esforço percebido (Borg):</b> ${c.borg}/10. <b>Dor:</b> ${c.eva}/10.</p>
      ${c.obs ? html`<p class="small">${c.obs}</p>` : ''}`;
  }
  return html`<dl class="soap">
    <div><dt>S</dt><dd><span class="sl">Subjetivo</span>${c.s || html`<span class="faint">Não preenchido</span>`}</dd></div>
    <div><dt>O</dt><dd><span class="sl">Objetivo</span>${c.o || html`<span class="faint">Não preenchido</span>`}</dd></div>
    <div><dt>A</dt><dd><span class="sl">Avaliação</span>${c.a || html`<span class="faint">Não preenchido</span>`}</dd></div>
    <div><dt>P</dt><dd><span class="sl">Plano</span>${c.p || html`<span class="faint">Não preenchido</span>`}</dd></div>
  </dl><p class="small"><b>Dor (EVA):</b> ${c.eva}/10</p>`;
}

export function evolucaoCard(ev, { canAdendo = true } = {}) {
  const prof = ref.prof(ev.profId);
  return html`<article class="evo ${ev.tipo} ${ev.status}">
    <header class="row between"><div><b>${fmtDate(ev.data, 'dow')}, ${ev.hora}</b><span class="xs muted block">${ev.tipo === 'pilates' ? 'Pilates' : 'Fisioterapia'} com ${prof.nome}</span></div>
      <span class="tape ${ev.tipo === 'pilates' ? 'pilates' : 'fisio'}">${ev.tipo === 'pilates' ? 'Pilates' : 'Fisio'}</span></header>
    ${evolucaoBody(ev)}
    ${seal(ev.assinatura)}
    ${adendos(ev.adendos)}
    ${ev.status === 'assinada' && canAdendo ? html`<button class="btn sm ghost" data-action="adendo" data-id="${ev.id}">${icon('plus')}Adicionar adendo</button>` : ''}
    ${ev.status === 'rascunho' ? html`<a class="btn sm" href="#atendimento-${ev.ref}">${icon('pen')}Revisar e assinar</a>` : ''}
  </article>`;
}

export function avaliacaoView(av, { compact = false } = {}) {
  if (!av) return '';
  return html`
    <div class="av-grid">
      <section class="stack-m">
        <div><h3>Queixa principal</h3><p>${av.queixa}</p></div>
        <div><h3>História da doença atual</h3><p>${av.hda}</p></div>
        ${compact ? '' : html`<div class="grid-2"><div><h3>Histórico</h3><p>${av.historico}</p></div><div><h3>Medicamentos</h3><p>${av.medicamentos}</p></div></div>`}
        <div><h3>Testes especiais</h3><ul class="tests">${av.testes.map((t) => html`<li><span>${t.nome}</span><b>${t.resultado}</b></li>`)}</ul></div>
        <div><h3>Objetivos</h3><ul class="goals">${av.objetivos.map((o) => html`<li>${icon('check')}<span>${o}</span></li>`)}</ul></div>
        <div><h3>Plano terapêutico</h3><p>${av.plano}</p></div>
      </section>
      <section class="stack-m">
        <div><h3>Dor na avaliação</h3><p class="big-eva">${av.eva}<small>/10</small></p></div>
        ${av.escala ? raw(scaleGain(av.escala)) : ''}
      </section>
    </div>
    <h3 class="mt-l">Amplitude de movimento</h3>
    <div class="gonios">${av.gonio.map((g) => html`<figure class="gon"><figcaption><b>${g.art}</b><span>${g.mov}</span></figcaption>${raw(goniometer(g))}<div class="gon-legend xs"><span><i class="lg-sw fisio"></i>Hoje</span><span><i class="lg-sw ini"></i>Início ${g.medidas[0].v}°</span><span><i class="lg-sw ref"></i>Referência ${g.ref}°</span></div></figure>`)}</div>
    ${seal(av.assinatura)}
    ${adendos(av.adendos)}`;
}

/* ---------- Prescrição de orientações para casa ---------- */
export function prescreverFlow(pacienteId, { onDone } = {}) {
  const atual = store.db().orientacoes.find((o) => o.pacienteId === pacienteId && o.status === 'ativa');
  let sel = atual ? atual.itens.map((i) => ({ ...i })) : [];
  const p = ref.paciente(pacienteId);
  const regiao = p.condicao?.regiao;
  const lib = ref.exercicios();
  let filtro = regiao && lib.some((e) => e.regiao === regiao) ? regiao : 'todas';
  const regioes = [...new Set(lib.map((e) => e.regiao))];
  const libHtml = () => html`
    <div class="seg wrap" role="group" aria-label="Região">${['todas', ...regioes].map((r) => html`<button type="button" data-action="reg" data-v="${r}" aria-pressed="${filtro === r}">${r === 'todas' ? 'Todas' : r[0].toUpperCase() + r.slice(1)}</button>`)}</div>
    <ul class="list exlib">${lib.filter((e) => filtro === 'todas' || e.regiao === filtro).map((e) => {
      const on = sel.some((s) => s.exId === e.id);
      return html`<li><span class="grow"><b>${e.nome}</b><span>${e.descricao}</span></span><button type="button" class="btn sm ${on ? 'ok' : ''}" data-action="tog" data-id="${e.id}" aria-pressed="${on}">${on ? html`${icon('check')}Na lista` : html`${icon('plus')}Adicionar`}</button></li>`;
    })}</ul>`;
  const selHtml = () => sel.length ? html`<ol class="selex">${sel.map((s, i) => { const e = ref.exercicio(s.exId); return html`<li>
      <div class="row between"><b>${i + 1}. ${e.nome}</b><button type="button" class="btn sm ghost" data-action="tog" data-id="${e.id}" aria-label="Remover ${e.nome}">${icon('x')}</button></div>
      <div class="selex-f">
        <label class="field"><span class="xs">Séries</span><input data-input="f" data-i="${i}" data-k="series" value="${s.series}" inputmode="numeric"></label>
        <label class="field"><span class="xs">Repetições</span><input data-input="f" data-i="${i}" data-k="reps" value="${s.reps}"></label>
        <label class="field"><span class="xs">Frequência</span><input data-input="f" data-i="${i}" data-k="freq" value="${s.freq}"></label>
      </div>
      <label class="field"><span class="xs">Observação para o paciente</span><input data-input="f" data-i="${i}" data-k="obs" value="${s.obs}" placeholder="Ex.: parar se a dor passar de 5"></label>
    </li>`; })}</ol>` : html`<div class="empty"><b>Nenhum exercício escolhido.</b>Adicione da biblioteca ao lado.</div>`;
  const redraw = () => {
    document.getElementById('px-lib').innerHTML = String(libHtml());
    document.getElementById('px-sel').innerHTML = String(selHtml());
    document.getElementById('px-n').textContent = plural(sel.length, 'exercício', 'exercícios');
  };
  openOverlay({
    title: `Orientações para casa de ${p.nome}`, sub: 'O paciente vê só esta lista no portal, com os textos escritos para ele. Restrições clínicas não aparecem.', wide: true,
    body: html`<div class="presc">
      <section><h3>Biblioteca</h3><div id="px-lib">${libHtml()}</div></section>
      <section><h3>Programa do paciente, <span id="px-n">${plural(sel.length, 'exercício', 'exercícios')}</span></h3><div id="px-sel">${selHtml()}</div></section>
    </div>`,
    foot: html`<button class="btn" data-close>Cancelar</button><button class="btn primary" data-action="ok">${icon('phone')}Enviar ao portal do paciente</button>`,
    actions: {
      reg: (el) => { filtro = el.dataset.v; redraw(); },
      tog: (el) => {
        const id = el.dataset.id;
        if (sel.some((s) => s.exId === id)) sel = sel.filter((s) => s.exId !== id);
        else { const e = ref.exercicio(id); sel.push({ exId: id, series: e.series, reps: e.reps, freq: e.freq, obs: '' }); }
        redraw();
      },
      f: (el) => { sel[Number(el.dataset.i)][el.dataset.k] = el.value; },
      ok: async () => {
        if (!sel.length) { toast('Adicione ao menos um exercício.', { type: 'err' }); return; }
        try { await api.prescrever(pacienteId, sel); closeOverlay(); toast(`Orientações enviadas. ${p.nome.split(' ')[0]} já vê no portal.`); onDone?.(); } catch (e) { apiError(e); }
      },
    },
  });
}

export function orientacaoView(o) {
  if (!o) return html`<div class="empty"><b>Sem orientações para casa.</b>Prescreva exercícios para o paciente acompanhar pelo celular.</div>`;
  return html`<p class="small muted">Prescritas por ${ref.prof(o.profId).nome} em ${fmtStamp(o.criadoEm).slice(0, 10)}.</p>
    <ol class="homeex">${o.itens.map((it, i) => { const e = ref.exercicio(it.exId); return html`<li><span class="n">${i + 1}</span><div><b>${e.nome}</b><p class="small">${e.descricao}</p><p class="small"><b>${it.series} séries de ${it.reps}</b>, ${it.freq}${it.obs ? `. ${it.obs}` : ''}</p></div></li>`; })}</ol>`;
}

export const clinicalActions = (onChange) => ({
  adendo: (el) => adendoFlow(el.dataset.id, { onDone: onChange }),
});
