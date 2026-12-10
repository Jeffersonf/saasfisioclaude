// Prontuário: fila do dia e tela de atendimento (SOAP, Pilates, avaliação inicial).
import { html, raw, esc, formData } from '../core/dom.js';
import { can } from '../core/rbac.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { TODAY, NOW_MIN, toMin, hm, fmtDate, fmtStamp, cap, plural, firstName, idade, relDay, DIAS } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { statusChip, tapes, avatar, alertList, springs, SPRINGS } from '../ui/labels.js';
import { painChart, goniometer, scaleGain } from '../ui/charts.js';
import { seal, adendos, evolucaoBody, orientacaoView, prescreverFlow, clinicalActions, avaliacaoView } from '../ui/clinical.js';
import { signFlow } from '../ui/flows.js';
import { toast, apiError } from '../ui/overlay.js';

const drafts = new Map();
let saveTimer = null;

const CONDUTAS = ['Mobilização articular', 'Liberação miofascial', 'Fortalecimento com faixa', 'Alongamento', 'Treino proprioceptivo', 'Controle motor', 'Crioterapia 10 min', 'TENS para analgesia', 'Ultrassom terapêutico', 'Kinesio taping', 'Orientações para casa revisadas'];
const MOLA_OPTS = [['RRB', '2 vermelhas + 1 azul'], ['RR', '2 vermelhas'], ['RB', '1 vermelha + 1 azul'], ['R', '1 vermelha'], ['GB', '1 verde + 1 azul'], ['B', '1 azul'], ['BY', '1 azul + 1 amarela'], ['Y', '1 amarela'], ['', 'Sem mola']];
const APARELHOS_EX = ['Reformer', 'Cadillac', 'Chair', 'Barrel', 'Solo'];
const EX_SUGEST = ['Footwork', 'Hundred', 'Bridging', 'Long stretch', 'Elephant', 'Knee stretch', 'Feet in straps', 'Side splits', 'Roll down com barra', 'Leg springs', 'Push through', 'Breathing', 'Footwork na chair', 'Pumping unilateral', 'Mountain climb', 'Seated mermaid', 'Swan no barrel', 'Side stretch', 'Ponte com bola', 'Swimming', 'Side kick', 'Spine stretch forward', 'Single leg circles'];

/** Cruza alertas do paciente com condutas e exercícios. */
function contraindicacoes(p) {
  const txt = [...p.alergias, ...p.alertas, ...p.restricoes].join(' ').toLowerCase();
  const out = {};
  if (txt.includes('marcapasso')) { out['TENS para analgesia'] = 'Contraindicado: marcapasso'; out['Ultrassom terapêutico'] = 'Contraindicado: marcapasso'; }
  if (txt.includes('esparadrapo') || txt.includes('adesivo')) out['Kinesio taping'] = 'Alergia a adesivos';
  if (txt.includes('látex')) out['Fortalecimento com faixa'] = 'Usar faixa sem látex';
  if (txt.includes('anticoagulante')) out['Liberação miofascial'] = 'Anticoagulante: pressão leve';
  if (txt.includes('gestante')) { out.Swimming = 'Gestante: evitar decúbito ventral'; out['Swan no barrel'] = 'Gestante: evitar decúbito ventral'; out.Hundred = 'Gestante: evitar decúbito dorsal prolongado'; }
  if (txt.includes('osteopenia') || txt.includes('flexão de tronco com carga') || txt.includes('flexão de coluna')) { out['Spine stretch forward'] = 'Restrição: flexão de coluna'; out['Roll down com barra'] = 'Restrição: flexão de coluna'; }
  if (txt.includes('não flexionar o quadril')) out['Alongamento'] = 'Precaução: flexão de quadril até 90°';
  return out;
}
const blocking = (msg) => /^Contraindicado|^Alergia/.test(msg);

export async function render({ route, role }) {
  if (!route.param) return fila();
  const at = await api.getAtendimento(route.param);
  return at.kind === 'fisio' ? fisioScreen(at) : pilatesScreen(at);
}

/* =================== Fila do dia =================== */
async function fila() {
  const meu = ref.usuario('profissional').id;
  const f = await api.filaClinica(meu);
  const meusPac = store.db().pacientes.filter((p) => p.fisio?.prof === meu || store.db().turmas.some((t) => t.instrutorId === meu && t.alunos.includes(p.id))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return {
    title: 'Prontuário',
    html: html`
      <header class="page-head"><div><h1>Prontuário</h1><p class="lede">Atendimentos de hoje, registros para assinar e seus pacientes.</p></div></header>
      <div class="grid-main">
        <section class="panel">
          <div class="panel-head"><h2>Hoje</h2></div>
          <ol class="hang">${f.itens.map((i) => html`<li><time>${i.hora}</time><ul><li><a class="ag-card ${i.kind}" href="#atendimento-${i.id}">
            <span class="grow"><b>${i.kind === 'fisio' ? i.paciente.nome : `${i.nome}, ${i.lista.filter((x) => x.status !== 'desmarcado').length} alunos`}</b><span class="xs muted block">${i.kind === 'fisio' ? (i.tipo === 'avaliacao' ? 'Avaliação inicial' : i.paciente.condicao?.desc) : 'Estúdio'}</span></span>
            ${i.kind === 'fisio' ? statusChip(i.status) : html`<span class="tape pilates">Pilates</span>`}
          </a></li></ul></li>`)}</ol>
        </section>
        <div class="stack-l">
          <section class="panel">
            <div class="panel-head"><h2>Para assinar</h2></div>
            <ul class="list">${f.pendentes.map((e) => html`<li>${icon('pen')}<span class="grow"><b>${e.paciente.nome}</b><span>${fmtDate(e.data, 'dow')} ${e.hora}</span></span><a class="btn sm" href="#atendimento-${e.ref}">Revisar</a></li>`)}</ul>
            ${!f.pendentes.length ? html`<p class="small muted">Nada pendente.</p>` : ''}
          </section>
          <section class="panel">
            <div class="panel-head"><h2>Seus pacientes</h2><p>${meusPac.length}</p></div>
            <ul class="list scrolly">${meusPac.map((p) => html`<li>${avatar(p, 'sm')}<a class="grow strong" href="#paciente-${p.id}">${p.nome}</a>${tapes(p.modalidade)}</li>`)}</ul>
          </section>
        </div>
      </div>`,
  };
}

/* =================== Faixa do dia (troca rápida) =================== */
function dayStrip(currentRef) {
  const meu = ref.usuario('profissional').id;
  const db = store.db();
  const items = [
    ...db.agendamentos.filter((a) => a.data === TODAY && a.profId === meu && a.status !== 'desmarcado').map((a) => ({ id: a.id, hora: a.hora, label: firstName(ref.paciente(a.pacienteId).nome), st: a.status, ev: db.evolucoes.find((e) => e.ref === a.id), kind: 'fisio' })),
    ...db.aulas.filter((k) => k.data === TODAY && k.instrutorId === meu).map((k) => ({ id: k.id, hora: k.hora, label: 'Pilates', st: toMin(k.hora) + k.dur <= NOW_MIN ? 'realizado' : toMin(k.hora) <= NOW_MIN ? 'em_atendimento' : 'agendado', kind: 'pilates' })),
  ].sort((a, b) => a.hora.localeCompare(b.hora));
  return html`<nav class="strip" aria-label="Atendimentos de hoje">${items.map((i) => html`<a href="#atendimento-${i.id}" class="${i.kind} st-${i.st} ${i.id === currentRef ? 'on' : ''}" ${i.id === currentRef ? 'aria-current="page"' : ''}>
    <b>${i.hora}</b><span>${i.label}</span>${i.ev ? (i.ev.status === 'assinada' ? icon('shield') : icon('pen')) : i.st === 'chegou' ? icon('login') : ''}
  </a>`)}</nav>`;
}

/* =================== Fisioterapia =================== */
async function fisioScreen(at) {
  const a = at.item, p = a.paciente;
  const pr = await api.getProntuario(p.id);
  const isAval = a.tipo === 'avaliacao' && !pr.avaliacao;
  const ev = at.evolucao;
  const k = `${a.id}|${p.id}`;
  if (!drafts.has(k)) drafts.set(k, ev ? { ...ev.conteudo } : { s: '', o: '', a: '', p: '', eva: null });
  const d = drafts.get(k);
  const last = api.ultimaEvolucao(p.id, 'fisio', ev?.id);
  const ci = contraindicacoes(p);
  const pk = pr.pacote;
  const sessN = pk ? Math.min(pk.total, pk.usadas + (ev?.status === 'assinada' ? 0 : 1)) : null;
  const signed = ev?.status === 'assinada';
  const startable = ['agendado', 'confirmado', 'chegou'].includes(a.status);

  const composer = signed ? html`
    <section class="panel">
      <div class="panel-head"><h2>Evolução desta sessão</h2><span class="chip ok">${icon('shield')}Assinada</span></div>
      ${evolucaoBody(ev)}
      ${seal(ev.assinatura)}
      ${adendos(ev.adendos)}
      <div class="row mt"><button class="btn" data-action="adendo" data-id="${ev.id}">${icon('plus')}Adicionar adendo</button><span class="small muted">O registro assinado não pode ser editado.</span></div>
    </section>` : isAval ? avaliacaoForm(a, p) : html`
    <section class="panel composer">
      <div class="panel-head"><h2>Evolução SOAP</h2><span class="small muted" id="savestate">${ev?.salvoEm ? `Rascunho salvo às ${fmtStamp(ev.salvoEm).slice(11)}` : 'Salvo automaticamente enquanto você escreve'}</span></div>
      <div class="eva">
        <div class="row between"><span class="strong">Dor agora (EVA)</span>${last ? html`<span class="small muted">Na última sessão: ${last.conteudo.eva}</span>` : ''}</div>
        <div class="eva-scale" role="radiogroup" aria-label="Dor de 0 a 10">${Array.from({ length: 11 }, (_, n) => html`<button type="button" role="radio" class="${n <= 3 ? 'z1' : n <= 6 ? 'z2' : 'z3'}" aria-checked="${d.eva === n}" aria-pressed="${d.eva === n}" data-action="eva" data-v="${n}">${n}</button>`)}</div>
        <div class="eva-legend"><span>sem dor</span><span>dor máxima</span></div>
      </div>
      ${[['s', 'Subjetivo', 'O que o paciente relata: dor, sono, atividades, adesão aos exercícios'], ['o', 'Objetivo', 'Medidas e achados: ADM, força, testes, edema, marcha'], ['a', 'Avaliação', 'Sua leitura da evolução'], ['p', 'Plano', 'Condutas desta sessão e da próxima']].map(([key, label, ph]) => html`
        <label class="field soapf"><span><b class="soapk">${key.toUpperCase()}</b>${label}</span><textarea data-input="soap" data-k="${key}" id="soap-${key}" rows="${key === 'p' ? 3 : 2}" placeholder="${ph}">${d[key]}</textarea></label>
        ${key === 'p' ? html`<div class="condutas" aria-label="Condutas rápidas">${CONDUTAS.map((c) => {
          const why = ci[c];
          return html`<button type="button" class="cchip ${why ? (blocking(why) ? 'blocked' : 'caution') : ''}" data-action="conduta" data-v="${c}" ${why && blocking(why) ? 'aria-disabled="true"' : ''} title="${why || 'Adicionar ao plano'}">${why ? icon('alert') : icon('plus')}${c}${why ? html`<small>${why}</small>` : ''}</button>`;
        })}</div>` : ''}`)}
      <div class="row between mt">
        <div class="row">${last ? html`<button type="button" class="btn ghost" data-action="copylast">${icon('repeat')}Trazer avaliação e plano da última sessão</button>` : ''}</div>
        <div class="row"><button type="button" class="btn" data-action="save">Salvar rascunho</button><button type="button" class="btn primary" data-action="sign">${icon('pen')}Assinar evolução</button></div>
      </div>
    </section>`;

  return {
    title: `Atendimento de ${p.nome}`,
    html: html`
      ${dayStrip(a.id)}
      <header class="at-head">
        ${avatar(p, 'lg')}
        <div class="grow">
          <h1>${p.nome}</h1>
          <p class="muted">${idade(p.nasc)} anos. ${p.condicao ? `${p.condicao.desc}, CID ${p.condicao.cid}` : 'Primeira consulta'}</p>
          <div class="row mt-s">${tapes(p.modalidade)}${statusChip(a.status)}${pk ? html`<span class="chip line">Sessão ${sessN} de ${pk.total}</span>` : ''}${a.tipo === 'avaliacao' ? html`<span class="chip fisio">Avaliação inicial</span>` : ''}</div>
        </div>
        <div class="row">${startable && a.data === TODAY ? html`<button class="btn primary lg" data-action="start">${icon('play')}Iniciar atendimento</button>` : ''}<a class="btn" href="#paciente-${p.id}">${icon('user')}Ficha completa</a></div>
      </header>
      <div class="alertbar sticky" aria-label="Alertas do paciente">${pr.alertas.length ? alertList(pr.alertas) : html`<span class="small muted">${icon('checkCircle')} Sem alergias, alertas ou restrições registradas.</span>`}</div>
      <div class="at-grid">
        <div class="stack-l">${composer}</div>
        <aside class="stack-l">
          ${pr.eva.length > 1 ? html`<section class="panel"><div class="panel-head"><h2>Dor por sessão</h2><p>${pr.eva[0].v} na avaliação, ${pr.eva[pr.eva.length - 1].v} na última</p></div><div class="fig" id="fig-eva" style="min-height:190px"><svg role="img" aria-label="Curva de dor"></svg></div></section>` : ''}
          ${pr.avaliacao ? html`<section class="panel">
            <div class="panel-head"><h2>Amplitude e função</h2><p>Medidas da avaliação e reavaliações</p></div>
            <div class="gonios side">${pr.avaliacao.gonio.map((g) => html`<figure class="gon"><figcaption><b>${g.art}</b><span>${g.mov}</span></figcaption>${raw(goniometer(g))}</figure>`)}</div>
            ${pr.avaliacao.escala ? raw(scaleGain(pr.avaliacao.escala)) : ''}
          </section>` : ''}
          ${last ? html`<section class="panel tint"><div class="panel-head"><h2>Última sessão</h2><p>${fmtDate(last.data, 'dow')}, ${ref.prof(last.profId).nome.split(' ')[0]}</p></div>${evolucaoBody(last)}</section>` : ''}
          <section class="panel"><div class="panel-head"><h2>Orientações para casa</h2><button class="btn sm" data-action="presc">${icon('pen')}${pr.orientacao ? 'Editar' : 'Prescrever'}</button></div>${orientacaoView(pr.orientacao)}</section>
        </aside>
      </div>`,
    mount: (root) => { if (pr.eva.length > 1) painChart(root.querySelector('#fig-eva'), pr.eva); },
    actions: {
      ...clinicalActions(),
      start: async () => { try { await api.iniciarAtendimento({ kind: 'fisio', id: a.id }); toast('Atendimento iniciado.'); } catch (e) { apiError(e); } },
      presc: () => prescreverFlow(p.id),
      eva: (el) => {
        d.eva = Number(el.dataset.v);
        for (const b of el.parentElement.children) { const on = b === el; b.setAttribute('aria-pressed', on); b.setAttribute('aria-checked', on); }
        autosave(a.id, p.id, 'fisio', d, ev?.id);
      },
      soap: (el) => { d[el.dataset.k] = el.value; autosave(a.id, p.id, 'fisio', d, ev?.id); },
      conduta: (el) => {
        const why = ci[el.dataset.v];
        if (why && blocking(why)) { toast(`${el.dataset.v}: ${why}.`, { type: 'err' }); return; }
        const ta = document.getElementById('soap-p');
        ta.value = ta.value ? `${ta.value.replace(/[.\s]*$/, '')}, ${el.dataset.v.toLowerCase()}.` : `${el.dataset.v}.`;
        d.p = ta.value; autosave(a.id, p.id, 'fisio', d, ev?.id);
        if (why) toast(`${el.dataset.v}: ${why}.`);
      },
      copylast: () => {
        d.a = last.conteudo.a; d.p = last.conteudo.p;
        document.getElementById('soap-a').value = d.a; document.getElementById('soap-p').value = d.p;
        autosave(a.id, p.id, 'fisio', d, ev?.id);
        toast('Avaliação e plano copiados. Revise antes de assinar.');
      },
      save: async () => { try { await api.salvarEvolucao({ id: ev?.id, pacienteId: p.id, refId: a.id, tipo: 'fisio', conteudo: { ...d } }); toast('Rascunho salvo.'); } catch (e) { apiError(e); } },
      sign: async () => {
        const falta = [d.eva == null && 'dor (EVA)', !d.s && 'subjetivo', !d.o && 'objetivo', !d.p && 'plano'].filter(Boolean);
        if (falta.length) { toast(`Preencha antes de assinar: ${falta.join(', ')}.`, { type: 'err' }); return; }
        try {
          const saved = await api.salvarEvolucao({ id: ev?.id, pacienteId: p.id, refId: a.id, tipo: 'fisio', conteudo: { ...d } }, { quiet: true });
          signFlow({ titulo: 'Assinar evolução', resumo: `${p.nome}, sessão de ${fmtDate(a.data, 'dow')} às ${a.hora}. Dor ${d.eva}/10.`, onSign: async (pin) => { await api.assinarEvolucao(saved.id, pin); drafts.delete(k); toast('Evolução assinada. Sessão descontada do pacote e liberada para o repasse.'); } });
        } catch (e) { apiError(e); }
      },
      ...avalActions(a, p),
    },
  };
}

function autosave(refId, pid, tipo, conteudo, id) {
  const st = document.getElementById('savestate');
  if (st) st.textContent = 'Salvando…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const ev = await api.salvarEvolucao({ id, pacienteId: pid, refId, tipo, conteudo: JSON.parse(JSON.stringify(conteudo)) }, { quiet: true });
      const s2 = document.getElementById('savestate');
      if (s2) s2.textContent = `Rascunho salvo às ${fmtStamp(ev.salvoEm).slice(11)}`;
    } catch (e) { apiError(e); }
  }, 700);
}

/* =================== Avaliação inicial =================== */
const avalState = new Map();
function avalDraft(pid) {
  if (!avalState.has(pid)) {
    avalState.set(pid, {
      gonio: [{ art: 'Ombro D', mov: 'Flexão', v: '', ref: 180 }, { art: 'Ombro D', mov: 'Abdução', v: '', ref: 180 }, { art: 'Ombro D', mov: 'Rotação externa', v: '', ref: 90 }],
      testes: [{ nome: 'Neer', resultado: '' }, { nome: 'Hawkins-Kennedy', resultado: '' }, { nome: 'Arco doloroso', resultado: '' }],
      eva: null,
      fields: {},
    });
  }
  return avalState.get(pid);
}
function gonioRows(s) {
  return html`${s.gonio.map((g, i) => html`<div class="rowf"><input aria-label="Articulação" value="${g.art}" data-input="avg" data-i="${i}" data-k="art" placeholder="Articulação"><input aria-label="Movimento" value="${g.mov}" data-input="avg" data-i="${i}" data-k="mov" placeholder="Movimento"><label class="unit"><input aria-label="Medida em graus" inputmode="numeric" value="${g.v}" data-input="avg" data-i="${i}" data-k="v" placeholder="0"><span>°</span></label><label class="unit"><input aria-label="Referência em graus" inputmode="numeric" value="${g.ref}" data-input="avg" data-i="${i}" data-k="ref"><span>ref.</span></label></div>`)}`;
}
function avaliacaoForm(a, p) {
  const s = avalDraft(p.id);
  const v = (name, dflt = '') => s.fields[name] ?? dflt;
  return html`<section class="panel composer">
    <div class="panel-head"><h2>Avaliação inicial</h2><p>Queixa trazida na recepção: ${p.objetivo || 'não informada'}</p></div>
    <form id="faval" class="stack-m" data-submit="avsign" data-input="avf" data-change="avf">
      <div class="form-grid">
        <label class="field full"><span>Queixa principal</span><textarea name="queixa" rows="2" required placeholder="Nas palavras do paciente">${v('queixa', p.objetivo ? `${p.objetivo}.` : '')}</textarea></label>
        <label class="field full"><span>História da doença atual</span><textarea name="hda" rows="3" placeholder="Início, mecanismo, evolução, o que melhora e piora">${v('hda')}</textarea></label>
        <label class="field"><span>Comorbidades e histórico</span><input name="historico" placeholder="Nega comorbidades" value="${v('historico')}"></label>
        <label class="field"><span>Medicamentos</span><input name="medicamentos" placeholder="Nenhum de uso contínuo" value="${v('medicamentos')}"></label>
      </div>
      <div class="eva">
        <span class="strong">Dor na avaliação (EVA)</span>
        <div class="eva-scale" role="radiogroup" aria-label="Dor de 0 a 10">${Array.from({ length: 11 }, (_, n) => html`<button type="button" class="${n <= 3 ? 'z1' : n <= 6 ? 'z2' : 'z3'}" aria-pressed="${s.eva === n}" data-action="aveva" data-v="${n}">${n}</button>`)}</div>
      </div>
      <div><h3 class="mb-s">Goniometria</h3>
        <div class="rows" id="av-gonio">${gonioRows(s)}</div>
        <button type="button" class="btn sm ghost" data-action="avaddg">${icon('plus')}Medida</button>
      </div>
      <div><h3 class="mb-s">Testes especiais</h3>
        <div class="rows">${s.testes.map((t, i) => html`<div class="rowf two"><input aria-label="Teste" value="${t.nome}" data-input="avt" data-i="${i}" data-k="nome"><select aria-label="Resultado" data-change="avt" data-i="${i}" data-k="resultado"><option value="">Resultado</option>${['Positivo', 'Negativo', 'Positivo com dor', 'Inconclusivo'].map((o) => html`<option ${t.resultado === o ? 'selected' : ''}>${o}</option>`)}</select></div>`)}</div>
      </div>
      <div class="form-grid">
        <label class="field"><span>Diagnóstico cinético-funcional</span><input name="diagnostico" placeholder="Ex.: síndrome do impacto do ombro direito" value="${v('diagnostico')}"></label>
        <label class="field"><span>CID-10</span><input name="cid" placeholder="M75.4" value="${v('cid')}"></label>
        <label class="field full"><span>Objetivos <span class="hint">um por linha</span></span><textarea name="objetivos" rows="3">${v('objetivos', 'Reduzir a dor para até 3/10\nRecuperar a elevação completa do braço\nVoltar ao trabalho com os braços elevados sem dor')}</textarea></label>
        <label class="field"><span>Frequência</span><select name="freq"><option>2x por semana</option><option>3x por semana</option><option>1x por semana</option></select></label>
        <label class="field"><span>Pacote sugerido</span><select name="pacote"><option>10 sessões</option><option>20 sessões</option></select></label>
      </div>
      <div class="row between"><span class="small muted">A avaliação é assinada com seu CREFITO e vira a linha de base das medidas.</span><button type="submit" class="btn primary">${icon('pen')}Assinar avaliação</button></div>
    </form>
  </section>`;
}
function avalActions(a, p) {
  const s = avalDraft(p.id);
  return {
    aveva: (el) => { s.eva = Number(el.dataset.v); for (const b of el.parentElement.children) b.setAttribute('aria-pressed', b === el); },
    avg: (el) => { s.gonio[Number(el.dataset.i)][el.dataset.k] = el.value; },
    avt: (el) => { s.testes[Number(el.dataset.i)][el.dataset.k] = el.value; },
    avaddg: () => { s.gonio.push({ art: '', mov: '', v: '', ref: '' }); document.getElementById('av-gonio').innerHTML = String(gonioRows(s)); document.querySelector('#av-gonio .rowf:last-child input')?.focus(); },
    avf: (el) => { if (el.name) s.fields[el.name] = el.value; },
    avsign: (form) => {
      const f = formData(form);
      if (s.eva == null) { toast('Marque a dor na avaliação (EVA).', { type: 'err' }); return; }
      if (!f.queixa) { toast('Preencha a queixa principal.', { type: 'err' }); return; }
      const gonio = s.gonio.filter((g) => g.art && g.mov && g.v !== '').map((g) => ({ art: g.art, mov: g.mov, v: Number(g.v), ref: Number(g.ref) || 180 }));
      const dados = { ...f, eva: s.eva, hora: a.hora, gonio, testes: s.testes.filter((t) => t.nome && t.resultado), objetivos: f.objetivos.split('\n').map((x) => x.trim()).filter(Boolean), plano: `${f.freq}, pacote de ${f.pacote}, reavaliação a cada 10 sessões.` };
      signFlow({ titulo: 'Assinar avaliação inicial', resumo: `${p.nome}, ${fmtDate(a.data, 'dow')}.`, onSign: async (pin) => { await api.salvarAvaliacao(p.id, a.id, dados, pin); avalState.delete(p.id); toast('Avaliação assinada. Ela vira a linha de base do tratamento.'); } });
    },
  };
}

/* =================== Pilates =================== */
async function pilatesScreen(at) {
  const k = at.item;
  const ativos = k.lista.filter((x) => x.status !== 'desmarcado');
  const sel = ativos.find((x) => x.pacienteId === store.ui().atSel) || ativos[0];
  const ended = k.data < TODAY || (k.data === TODAY && toMin(k.hora) + k.dur <= NOW_MIN);
  if (!sel) {
    return { title: 'Pilates', html: html`${dayStrip(k.id)}<div class="empty"><b>Nenhum aluno nesta turma.</b></div>` };
  }
  const p = sel.paciente;
  const pr = await api.getProntuario(p.id);
  const ev = sel.evolucao;
  const key = `${k.id}|${p.id}`;
  const lastP = api.ultimaEvolucao(p.id, 'pilates', ev?.id);
  if (!drafts.has(key)) drafts.set(key, ev ? JSON.parse(JSON.stringify(ev.conteudo)) : { exercicios: [{ aparelho: 'Reformer', nome: 'Footwork', molas: 'RRB', series: '2x10' }], borg: null, eva: 0, obs: '' });
  const d = drafts.get(key);
  const ci = contraindicacoes(p);
  const signed = ev?.status === 'assinada';
  const outrasFisio = p.modalidade === 'hibrido' ? store.db().pacotes.filter((x) => x.pacienteId === p.id).sort((a, b) => b.inicio.localeCompare(a.inicio))[0] : null;

  const rows = () => html`${d.exercicios.map((e, i) => html`<div class="pexrow ${ci[e.nome] ? 'warnrow' : ''}">
    <select aria-label="Aparelho" data-change="pex" data-i="${i}" data-k="aparelho">${APARELHOS_EX.map((x) => html`<option ${e.aparelho === x ? 'selected' : ''}>${x}</option>`)}</select>
    <input aria-label="Exercício" list="exlist" value="${e.nome}" data-input="pex" data-change="pexre" data-i="${i}" data-k="nome">
    <select aria-label="Molas" data-change="pex" data-i="${i}" data-k="molas">${MOLA_OPTS.map(([c, l]) => html`<option value="${c}" ${e.molas === c ? 'selected' : ''}>${l}</option>`)}</select>
    <span class="sprview" aria-hidden="true">${springs(e.molas)}</span>
    <input aria-label="Séries e repetições" value="${e.series}" data-input="pex" data-i="${i}" data-k="series" class="short">
    <button type="button" class="iconbtn sm" data-action="pexdel" data-i="${i}" aria-label="Remover exercício">${icon('x')}</button>
    ${ci[e.nome] ? html`<span class="rowwarn">${icon('alert')}${ci[e.nome]}</span>` : ''}
  </div>`)}`;

  return {
    title: `Pilates ${k.hora}`,
    html: html`
      ${dayStrip(k.id)}
      <header class="at-head">
        <div class="seatsbig" aria-hidden="true">${Array.from({ length: k.cap }, (_, i) => html`<i class="${i < ativos.length ? '' : 'free'}"></i>`)}</div>
        <div class="grow"><h1>${k.nome}, ${k.hora}</h1><p class="muted">${cap(relDay(k.data))}, estúdio com ${k.instrutor.nome}. ${ativos.length} de ${k.cap} aparelhos.</p></div>
      </header>
      <div class="roster" role="tablist" aria-label="Alunos da turma">${ativos.map((x) => html`<button role="tab" aria-selected="${x.pacienteId === p.id}" data-action="selp" data-id="${x.pacienteId}">
        <span class="ap xs">${x.aparelho}</span><b>${x.paciente.nome}</b>
        <span class="row xs">${api.alertasVisiveis(x.paciente).length ? html`<span class="delta-down">${icon('alert')}alerta</span>` : ''}${x.evolucao ? (x.evolucao.status === 'assinada' ? html`<span class="delta-up">${icon('shield')}assinado</span>` : html`<span>${icon('pen')}rascunho</span>`) : html`<span class="muted">sem registro</span>`}</span>
      </button>`)}</div>
      <div class="alertbar sticky">${pr.alertas.length ? alertList(pr.alertas) : html`<span class="small muted">${icon('checkCircle')} ${p.nome} não tem alertas ou restrições registradas.</span>`}</div>
      <div class="at-grid">
        <div class="stack-l">
          ${signed ? html`<section class="panel"><div class="panel-head"><h2>Registro de ${firstName(p.nome)}</h2><span class="chip ok">${icon('shield')}Assinado</span></div>${evolucaoBody(ev)}${seal(ev.assinatura)}${adendos(ev.adendos)}<button class="btn mt" data-action="adendo" data-id="${ev.id}">${icon('plus')}Adicionar adendo</button></section>` : html`
          <section class="panel composer">
            <div class="panel-head"><h2>Aparelhos e carga de ${firstName(p.nome)}</h2><span class="small muted" id="savestate">${ev?.salvoEm ? `Rascunho salvo às ${fmtStamp(ev.salvoEm).slice(11)}` : 'Salvo automaticamente'}</span></div>
            <datalist id="exlist">${EX_SUGEST.map((x) => html`<option value="${x}">`)}</datalist>
            <div class="pexhead xs muted" aria-hidden="true"><span>Aparelho</span><span>Exercício</span><span>Molas</span><span></span><span>Séries</span><span></span></div>
            <div id="pex-rows">${rows()}</div>
            <div class="row mt-s"><button type="button" class="btn sm" data-action="pexadd">${icon('plus')}Exercício</button>${lastP ? html`<button type="button" class="btn sm ghost" data-action="pexlast">${icon('repeat')}Repetir aula anterior (${fmtDate(lastP.data, 'short')})</button>` : ''}</div>
            <div class="stack-m mt">
              <div class="eva"><span class="strong">Esforço percebido (Borg 0 a 10)</span><div class="eva-scale" role="radiogroup">${Array.from({ length: 11 }, (_, n) => html`<button type="button" aria-pressed="${d.borg === n}" data-action="borg" data-v="${n}">${n}</button>`)}</div></div>
              <div class="eva"><span class="strong">Dor durante a aula</span><div class="eva-scale" role="radiogroup">${Array.from({ length: 11 }, (_, n) => html`<button type="button" class="${n <= 3 ? 'z1' : n <= 6 ? 'z2' : 'z3'}" aria-pressed="${d.eva === n}" data-action="peva" data-v="${n}">${n}</button>`)}</div></div>
            </div>
            <label class="field mt"><span>Observações</span><textarea rows="2" data-input="pobs" placeholder="Execução, ajustes, queixas">${d.obs}</textarea></label>
            <div class="row between mt"><span class="small muted">${ended ? 'Aula encerrada: registre e assine.' : 'Você pode registrar durante a aula.'}</span><div class="row"><button type="button" class="btn" data-action="psave">Salvar rascunho</button><button type="button" class="btn primary" data-action="psign">${icon('pen')}Assinar registro</button></div></div>
          </section>`}
        </div>
        <aside class="stack-l">
          <section class="panel">
            <div class="panel-head"><h2>${p.nome}</h2></div>
            <p class="small">${idade(p.nasc)} anos. Objetivo: ${p.objetivo || 'não informado'}.</p>
            ${p.plano ? html`<p class="small mt-s">Plano ${p.plano.freq}x por semana${sel.tipo === 'reposicao' ? ', hoje como reposição' : ''}.</p>` : ''}
            ${outrasFisio ? html`<div class="lockline mt">${icon('activity')}<span>Também faz fisioterapia: ${p.condicao?.desc}. ${outrasFisio.total - outrasFisio.usadas} sessões restantes.</span></div>` : ''}
          </section>
          ${lastP ? html`<section class="panel tint"><div class="panel-head"><h2>Aula anterior</h2><p>${fmtDate(lastP.data, 'dow')}</p></div>${evolucaoBody(lastP)}</section>` : ''}
        </aside>
      </div>`,
    actions: {
      ...clinicalActions(),
      selp: (el) => store.setUi({ atSel: el.dataset.id }),
      pex: (el) => {
        d.exercicios[Number(el.dataset.i)][el.dataset.k] = el.value;
        if (el.tagName === 'SELECT') document.getElementById('pex-rows').innerHTML = String(rows());
        autosave(k.id, p.id, 'pilates', d, ev?.id);
      },
      pexre: () => { document.getElementById('pex-rows').innerHTML = String(rows()); },
      pexadd: () => { d.exercicios.push({ aparelho: 'Reformer', nome: '', molas: 'B', series: '2x10' }); document.getElementById('pex-rows').innerHTML = String(rows()); },
      pexdel: (el) => { d.exercicios.splice(Number(el.dataset.i), 1); document.getElementById('pex-rows').innerHTML = String(rows()); autosave(k.id, p.id, 'pilates', d, ev?.id); },
      pexlast: () => { d.exercicios = JSON.parse(JSON.stringify(lastP.conteudo.exercicios)); document.getElementById('pex-rows').innerHTML = String(rows()); autosave(k.id, p.id, 'pilates', d, ev?.id); toast('Exercícios da aula anterior copiados. Ajuste a carga se precisar.'); },
      borg: (el) => { d.borg = Number(el.dataset.v); for (const b of el.parentElement.children) b.setAttribute('aria-pressed', b === el); autosave(k.id, p.id, 'pilates', d, ev?.id); },
      peva: (el) => { d.eva = Number(el.dataset.v); for (const b of el.parentElement.children) b.setAttribute('aria-pressed', b === el); autosave(k.id, p.id, 'pilates', d, ev?.id); },
      pobs: (el) => { d.obs = el.value; autosave(k.id, p.id, 'pilates', d, ev?.id); },
      psave: async () => { try { await api.salvarEvolucao({ id: ev?.id, pacienteId: p.id, refId: k.id, tipo: 'pilates', conteudo: JSON.parse(JSON.stringify(d)) }); toast('Rascunho salvo.'); } catch (e) { apiError(e); } },
      psign: async () => {
        const exs = d.exercicios.filter((e) => e.nome);
        if (!exs.length || d.borg == null) { toast('Registre ao menos um exercício e o esforço percebido.', { type: 'err' }); return; }
        d.exercicios = exs;
        try {
          const saved = await api.salvarEvolucao({ id: ev?.id, pacienteId: p.id, refId: k.id, tipo: 'pilates', conteudo: JSON.parse(JSON.stringify(d)) }, { quiet: true });
          const next = ativos.find((x) => x.pacienteId !== p.id && x.evolucao?.status !== 'assinada');
          signFlow({ titulo: `Assinar registro de ${firstName(p.nome)}`, resumo: `${exs.length} exercícios, Borg ${d.borg}.`, onSign: async (pin) => { await api.assinarEvolucao(saved.id, pin); drafts.delete(key); toast(next ? `Registro assinado. Próximo aluno: ${firstName(next.paciente.nome)}.` : 'Registro assinado. Turma completa.'); if (next) store.setUi({ atSel: next.pacienteId }); } });
        } catch (e) { apiError(e); }
      },
    },
  };
}
