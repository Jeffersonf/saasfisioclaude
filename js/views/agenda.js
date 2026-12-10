// Agenda: dia (salas lado a lado) e semana (mapa de turmas e sessões).
import { html, formData } from '../core/dom.js';
import { can } from '../core/rbac.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { TODAY, NOW_MIN, toMin, hm, fmtDate, cap, plural, firstName, addDays, dow, DIAS_CURTOS, DIAS, parseKey, relDay, diffDays } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { statusChip, avatar } from '../ui/labels.js';
import { heatClass } from '../ui/charts.js';
import { openAppt, openAula } from '../ui/flows.js';
import { openOverlay, closeOverlay, toast, apiError, updateOverlay } from '../ui/overlay.js';

const H0 = 7, H1 = 21, ROW = 64;
const top = (hhmm) => ((toMin(hhmm) - H0 * 60) / 60) * ROW;
const monday = (d) => addDays(d, 1 - (dow(d) === 0 ? 7 : dow(d)));

function cols(filtro) {
  const out = [];
  if (filtro !== 'pilates') for (const s of ['b1', 'b2', 'b3']) { const p = ref.profs().find((x) => x.sala === s); out.push({ id: s, kind: 'fisio', nome: ref.sala(s).nome, sub: p.nome }); }
  if (filtro !== 'fisio') out.push({ id: 'est', kind: 'pilates', nome: 'Estúdio', sub: 'Reformer 1 e 2, Cadillac, Chair' });
  return out;
}

function dayGrid(dia, filtro, mine) {
  const columns = cols(filtro);
  const hours = Array.from({ length: H1 - H0 }, (_, i) => H0 + i);
  const fisio = dia.fisio.filter((a) => a.status !== 'desmarcado' && (!mine || a.profId === mine));
  const aulas = dia.aulas.filter((k) => !mine || k.instrutorId === mine);
  const isToday = dia.date === TODAY;
  return html`
    <div class="scroll ag-wrap">
      <div class="ag-grid" style="--cols:${columns.length};--row:${ROW}px">
        <div class="ag-head"><span></span>${columns.map((c) => html`<div class="ag-colhead ${c.kind}"><b>${c.nome}</b><span>${c.sub}</span></div>`)}</div>
        <div class="ag-body" style="height:${hours.length * ROW}px">
          <div class="ag-hours">${hours.map((h) => html`<span style="top:${(h - H0) * ROW}px">${String(h).padStart(2, '0')}:00</span>`)}</div>
          ${columns.map((c) => html`<div class="ag-col">
            ${hours.map((h) => html`<i class="ag-line" style="top:${(h - H0) * ROW}px"></i>`)}
            ${c.kind === 'fisio' ? fisio.filter((a) => a.sala === c.id).map((a) => html`
              <button class="ag-blk fisio st-${a.status}" style="top:${top(a.hora)}px;height:${(a.dur / 60) * ROW - 4}px" data-action="appt" data-id="${a.id}">
                <span class="ag-t"><b>${a.hora}</b>${a.tipo === 'avaliacao' ? html`<span>Avaliação</span>` : ''}<span class="ag-s">${statusChip(a.status)}</span></span>
                <span class="ag-n">${a.paciente.nome}</span>
              </button>`) : aulas.map((k) => html`
              <button class="ag-blk pilates ${isToday && toMin(k.hora) + k.dur <= NOW_MIN ? 'st-realizado' : ''} ${k.vagas > 0 ? 'has-free' : ''}" style="top:${top(k.hora)}px;height:${(k.dur / 60) * ROW - 4}px" data-action="aula" data-id="${k.id}">
                <span class="ag-t"><b>${k.hora}</b><span>${firstName(k.instrutor.nome)}</span></span>
                <span class="ag-n"><span class="pips">${Array.from({ length: k.cap }, (_, i) => html`<i class="${i < k.ocupados ? 'on' : ''}"></i>`)}</span>${k.vagas > 0 ? plural(k.vagas, 'vaga', 'vagas') : 'Cheia'}</span>
              </button>`)}
          </div>`)}
          ${isToday ? html`<div class="ag-now" style="top:${((NOW_MIN - H0 * 60) / 60) * ROW}px"><span>${hm(NOW_MIN)}</span></div>` : ''}
        </div>
      </div>
    </div>`;
}

function dayList(dia, filtro, mine) {
  const items = [
    ...(filtro !== 'pilates' ? dia.fisio.filter((a) => a.status !== 'desmarcado' && (!mine || a.profId === mine)).map((a) => ({ hora: a.hora, kind: 'fisio', a })) : []),
    ...(filtro !== 'fisio' ? dia.aulas.filter((k) => !mine || k.instrutorId === mine).map((k) => ({ hora: k.hora, kind: 'pilates', k })) : []),
  ].sort((x, y) => x.hora.localeCompare(y.hora));
  const hours = [...new Set(items.map((i) => i.hora))];
  return html`<ol class="hang ag-list">${hours.map((h) => html`<li><time>${h}</time><ul>${items.filter((i) => i.hora === h).map((i) => i.kind === 'fisio' ? html`
    <li><button class="ag-card fisio" data-action="appt" data-id="${i.a.id}"><span class="grow"><b>${i.a.paciente.nome}</b><span class="xs muted block">${ref.sala(i.a.sala).nome}, ${firstName(i.a.prof.nome)}${i.a.tipo === 'avaliacao' ? ', avaliação' : ''}</span></span>${statusChip(i.a.status)}</button></li>` : html`
    <li><button class="ag-card pilates" data-action="aula" data-id="${i.k.id}"><span class="grow"><b>Pilates, ${i.k.ocupados} de ${i.k.cap}</b><span class="xs muted block">Estúdio, ${firstName(i.k.instrutor.nome)}</span></span><span class="pips">${Array.from({ length: i.k.cap }, (_, n) => html`<i class="${n < i.k.ocupados ? 'on' : ''}"></i>`)}</span></button></li>`)}</ul></li>`)}</ol>
    ${!items.length ? html`<div class="empty"><b>Nada marcado neste dia.</b>Use “Novo agendamento” para marcar uma sessão.</div>` : ''}`;
}

function weekGrid(week, filtro, mine) {
  const horas = [...new Set(week.flatMap((d) => [...d.fisio.map((a) => a.hora), ...d.aulas.map((k) => k.hora)]))].sort();
  return html`
    <div class="scroll"><table class="wk">
      <thead><tr><th></th>${week.map((d) => html`<th class="${d.date === TODAY ? 'today' : ''}"><button class="linkish" data-action="goday" data-d="${d.date}">${cap(DIAS_CURTOS[dow(d.date)])} ${parseKey(d.date).getDate()}</button></th>`)}</tr></thead>
      <tbody>${horas.map((h) => html`<tr><th class="num">${h}</th>${week.map((d) => {
        const k = filtro !== 'fisio' ? d.aulas.find((x) => x.hora === h && (!mine || x.instrutorId === mine)) : null;
        const f = filtro !== 'pilates' ? d.fisio.filter((a) => a.hora === h && (!mine || a.profId === mine)) : [];
        return html`<td class="${d.date === TODAY ? 'today' : ''}">
          ${k ? html`<button class="wk-pil hc ${heatClass(k.ocupados, k.cap)}" data-action="aula" data-id="${k.id}" aria-label="Pilates ${h}: ${k.ocupados} de ${k.cap}">${k.ocupados}/${k.cap}</button>` : ''}
          ${f.length ? html`<button class="wk-fis" data-action="goday" data-d="${d.date}" title="${f.map((a) => a.paciente.nome).join(', ')}">${f.length} fisio</button>` : ''}
        </td>`;
      })}</tr>`)}</tbody>
    </table></div>
    <div class="heat-legend small mt"><span>Pilates</span><i class="hc h1"></i><span>até 1/3</span><i class="hc h2"></i><span>metade</span><i class="hc h3"></i><span>quase cheia</span><i class="hc h4"></i><span>cheia</span><span class="sep"></span><span class="wk-fis demo">3 fisio</span><span>sessões nos boxes</span></div>`;
}

export async function render({ role }) {
  const ui = store.ui();
  const date = ui.agendaDate || TODAY;
  const view = ui.agendaView || 'dia';
  const filtro = ui.agendaFiltro || 'todos';
  const meuId = role === 'profissional' ? ref.usuario('profissional').id : null;
  const mine = role === 'profissional' && ui.agendaMine !== false ? meuId : null;
  const start = monday(date);
  const data = view === 'dia' ? await api.agendaDia(date) : await api.agendaSemana(start);
  let resumo = '';
  if (view === 'dia') {
    const f = data.fisio.filter((a) => a.status !== 'desmarcado' && (!mine || a.profId === mine));
    const ks = data.aulas.filter((k) => !mine || k.instrutorId === mine);
    resumo = `${plural(f.length, 'sessão de fisioterapia', 'sessões de fisioterapia')}, ${plural(ks.length, 'turma de Pilates', 'turmas de Pilates')} com ${ks.reduce((s, k) => s + k.ocupados, 0)} de ${ks.reduce((s, k) => s + k.cap, 0)} vagas ocupadas`;
  } else {
    const ks = data.flatMap((d) => d.aulas);
    resumo = `${fmtDate(start, 'short')} a ${fmtDate(addDays(start, 5), 'short')}: ${ks.reduce((s, k) => s + k.vagas, 0)} vagas livres no estúdio`;
  }
  const title = view === 'dia' ? `${cap(relDay(date))}${['hoje', 'amanhã', 'ontem'].includes(relDay(date)) ? `, ${fmtDate(date, 'dow')}` : ''}` : `Semana de ${fmtDate(start, 'short')}`;
  return {
    title: 'Agenda',
    html: html`
      <header class="page-head">
        <div><h1>Agenda</h1><p class="lede">${title}. ${resumo}.</p></div>
        <div class="actions">${can(role, 'agenda:operar') && role !== 'profissional' ? html`<button class="btn primary" data-action="novo">${icon('plus')}Novo agendamento</button>` : ''}</div>
      </header>
      <div class="toolbar">
        <div class="row">
          <button class="iconbtn" data-action="prev" aria-label="${view === 'dia' ? 'Dia anterior' : 'Semana anterior'}">${icon('chevL')}</button>
          <button class="btn" data-action="hoje" ${date === TODAY ? 'disabled' : ''}>Hoje</button>
          <button class="iconbtn" data-action="next" aria-label="${view === 'dia' ? 'Próximo dia' : 'Próxima semana'}">${icon('chevR')}</button>
          <label class="sr" for="agdate">Data</label><input id="agdate" class="input datein" type="date" value="${date}" data-change="date">
        </div>
        <div class="row">
          <div class="seg" role="group" aria-label="Modalidade">${[['todos', 'Tudo'], ['fisio', 'Fisioterapia'], ['pilates', 'Pilates']].map(([k, l]) => html`<button data-action="filtro" data-v="${k}" aria-pressed="${filtro === k}">${l}</button>`)}</div>
          ${role === 'profissional' ? html`<div class="seg" role="group" aria-label="De quem">${[['me', 'Minha agenda'], ['all', 'Clínica toda']].map(([k, l]) => html`<button data-action="mine" data-v="${k}" aria-pressed="${(k === 'me') === !!mine}">${l}</button>`)}</div>` : ''}
          <div class="seg" role="group" aria-label="Visualização">${[['dia', 'Dia'], ['semana', 'Semana']].map(([k, l]) => html`<button data-action="view" data-v="${k}" aria-pressed="${view === k}">${l}</button>`)}</div>
        </div>
      </div>
      <section class="panel flush">
        ${view === 'dia' ? html`<div class="only-wide">${dayGrid(data, filtro, mine)}</div><div class="only-narrow">${dayList(data, filtro, mine)}</div>` : weekGrid(data, filtro, mine)}
      </section>
      <p class="small muted mt">Desmarcações de Pilates com ${ref.politica.pilatesAntecedenciaH} horas ou mais de antecedência liberam a vaga e geram crédito de reposição válido por ${ref.politica.creditoValidadeDias} dias. Na fisioterapia, desmarcar com menos de ${ref.politica.fisioAntecedenciaH} horas desconta a sessão do pacote.</p>`,
    actions: {
      appt: (el) => openAppt(el.dataset.id),
      aula: (el) => openAula(el.dataset.id),
      prev: () => store.setUi({ agendaDate: addDays(date, view === 'dia' ? (dow(date) === 1 ? -2 : -1) : -7) }),
      next: () => store.setUi({ agendaDate: addDays(date, view === 'dia' ? (dow(date) === 6 ? 2 : 1) : 7) }),
      hoje: () => store.setUi({ agendaDate: TODAY }),
      date: (el) => { if (el.value) store.setUi({ agendaDate: el.value }); },
      filtro: (el) => store.setUi({ agendaFiltro: el.dataset.v }),
      view: (el) => store.setUi({ agendaView: el.dataset.v }),
      mine: (el) => store.setUi({ agendaMine: el.dataset.v === 'me' }),
      goday: (el) => store.setUi({ agendaDate: el.dataset.d, agendaView: 'dia' }),
      novo: () => novoAgendamento(date),
    },
  };
}

function novoAgendamento(date) {
  const fisioProfs = ref.profs().filter((p) => p.modalidades.includes('fisio'));
  const dataIni = diffDays(TODAY, date) >= 0 && dow(date) !== 0 && dow(date) !== 6 ? date : TODAY;
  const slots = (profId, d) => api.horariosLivres(profId, d);
  const pacs = store.db().pacientes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const slotHtml = (profId, d) => {
    const s = slots(profId, d);
    return s.length ? html`<div class="slots" role="radiogroup" aria-label="Horários livres">${s.map((h, i) => html`<label class="slot-pill"><input type="radio" name="hora" value="${h}" ${i === 0 ? 'checked' : ''}><span>${h}</span></label>`)}</div>` : html`<p class="small muted">Sem horários livres neste dia. Tente outra data ou profissional.</p>`;
  };
  openOverlay({
    title: 'Novo agendamento de fisioterapia', sub: 'Turmas de Pilates são marcadas pelo plano do aluno ou como reposição, pela agenda do estúdio.',
    body: html`<form id="fnovo" class="form-grid" data-submit="ok">
      <label class="field full"><span>Paciente</span><select name="pacienteId" required><option value="">Escolha</option>${pacs.map((p) => html`<option value="${p.id}">${p.nome}</option>`)}</select></label>
      <label class="field"><span>Tipo</span><select name="tipo"><option value="sessao">Sessão</option><option value="avaliacao">Avaliação inicial (60 min)</option></select></label>
      <label class="field"><span>Profissional</span><select name="profId" data-change="re">${fisioProfs.map((p) => html`<option value="${p.id}">${p.nome}</option>`)}</select></label>
      <label class="field full"><span>Data</span><input type="date" name="data" value="${dataIni}" min="${TODAY}" data-change="re"></label>
      <div class="field full"><span>Horário livre</span><div id="slotbox">${slotHtml(fisioProfs[0].id, dataIni)}</div></div>
    </form>`,
    foot: html`<button class="btn" data-close>Cancelar</button><button class="btn primary" data-action="ok">${icon('check')}Agendar</button>`,
    actions: {
      re: () => { const f = formData(document.getElementById('fnovo')); document.getElementById('slotbox').innerHTML = String(slotHtml(f.profId, f.data)); },
      ok: async () => {
        const f = formData(document.getElementById('fnovo'));
        try {
          const a = await api.criarAgendamento(f);
          closeOverlay();
          store.setUi({ agendaDate: a.data, agendaView: 'dia' });
          toast(`${ref.paciente(a.pacienteId).nome} agendado para ${relDay(a.data)} às ${a.hora}.`);
        } catch (e) { apiError(e); }
      },
    },
  });
}
