// Lista de pacientes e cadastro rápido.
import { html, formData } from '../core/dom.js';
import { can } from '../core/rbac.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { idade, fmtDate, relDay, plural } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { tapes, avatar } from '../ui/labels.js';
import { openOverlay, closeOverlay, toast, apiError } from '../ui/overlay.js';

const FILTROS = [
  ['todos', 'Todos'], ['fisio', 'Fisioterapia'], ['pilates', 'Pilates'], ['hibrido', 'Fisio + Pilates'],
  ['acabando', 'Pacote terminando'], ['credito', 'Com crédito de reposição'], ['vencido', 'Pagamento vencido'],
];

export async function render({ role }) {
  const filtro = store.ui().pacFiltro || 'todos';
  const { list, counts } = await api.listPacientes({ filtro });
  const lede = `${plural(counts.todos, 'paciente ativo', 'pacientes ativos')}: ${counts.fisio} só na fisioterapia, ${counts.pilates} só no Pilates e ${counts.hibrido} nos dois.`;
  return {
    title: 'Pacientes',
    html: html`
      <header class="page-head">
        <div><h1>Pacientes</h1><p class="lede">${lede}</p></div>
        <div class="actions">${can(role, 'pacientes:cadastro') ? html`<button class="btn primary" data-action="novo">${icon('plus')}Novo paciente</button>` : ''}</div>
      </header>
      <div class="filters" role="group" aria-label="Filtrar">
        ${FILTROS.map(([k, l]) => html`<button class="fchip" data-action="f" data-v="${k}" aria-pressed="${filtro === k}">${l} <span class="n">${counts[k]}</span></button>`)}
      </div>
      <div class="row mb">
        <label class="field grow" style="max-width:420px"><span class="sr">Buscar na lista</span><input type="search" placeholder="Filtrar por nome ou telefone" data-input="q" autocomplete="off"></label>
        <span class="small muted" id="pac-count">${plural(list.length, 'paciente', 'pacientes')}</span>
      </div>
      <section class="panel flush">
        <div class="scroll"><table class="t stack pac">
          <thead><tr><th>Paciente</th><th>Modalidade</th><th>Pacote ou plano</th><th>Próximo horário</th><th>Situação</th></tr></thead>
          <tbody>${list.map((r) => html`
            <tr class="click" data-action="open" data-id="${r.p.id}" tabindex="0" role="button" data-name="${r.p.nome.toLowerCase()} ${r.p.tel}">
              <td class="who-cell"><div class="who">${avatar(r.p)}<div><b>${r.p.nome}</b><span>${idade(r.p.nasc)} anos, ${r.p.tel}</span></div>${r.alerta ? html`<span class="faint" title="${can(role, 'prontuario:ler') ? 'Possui alertas clínicos' : 'Alerta clínico visível à equipe clínica'}">${icon(can(role, 'prontuario:ler') ? 'alert' : 'lock')}</span>` : ''}</div></td>
              <td data-l="Modalidade">${tapes(r.p.modalidade)}</td>
              <td data-l="Pacote ou plano">${planCell(r)}</td>
              <td data-l="Próximo">${r.proximo ? html`<span class="nw">${relDay(r.proximo.data) === 'hoje' || relDay(r.proximo.data) === 'amanhã' ? relDay(r.proximo.data) : fmtDate(r.proximo.data, 'dow')}, ${r.proximo.hora}</span>` : html`<span class="faint">Sem horário</span>`}</td>
              <td data-l="Situação"><div class="row">${r.financeiro === 'vencido' ? html`<span class="chip crit">${icon('alert')}Vencido</span>` : r.financeiro === 'pendente' ? html`<span class="chip warn">Em aberto</span>` : html`<span class="chip ok">Em dia</span>`}${r.creditos ? html`<span class="chip pilates">${plural(r.creditos, 'crédito', 'créditos')}</span>` : ''}</div></td>
            </tr>`)}</tbody>
        </table></div>
        ${!list.length ? html`<div class="empty"><b>Nenhum paciente neste filtro.</b></div>` : ''}
      </section>`,
    actions: {
      f: (el) => store.setUi({ pacFiltro: el.dataset.v }),
      open: (el) => { location.hash = `paciente-${el.dataset.id}`; },
      q: (el) => {
        const q = el.value.toLowerCase().trim();
        let n = 0;
        for (const tr of document.querySelectorAll('table.pac tbody tr')) { const show = !q || tr.dataset.name.includes(q); tr.hidden = !show; if (show) n++; }
        document.getElementById('pac-count').textContent = plural(n, 'paciente', 'pacientes');
      },
      novo: () => novoPaciente(),
    },
  };
}

function planCell(r) {
  const parts = [];
  if (r.pacote) {
    const pct = (r.pacote.usadas / r.pacote.total) * 100;
    parts.push(html`<div class="pkcell"><span class="xs"><b>${r.restantes}</b> de ${r.pacote.total} sessões${r.acabando ? html` <span class="delta-down">terminando</span>` : ''}</span><span class="meter fisio thin"><i style="width:${pct}%"></i></span></div>`);
  }
  if (r.p.plano) parts.push(html`<span class="xs block">Pilates ${r.p.plano.freq}x por semana</span>`);
  return parts.length ? parts : html`<span class="faint">Avaliação</span>`;
}

export function novoPaciente() {
  openOverlay({
    title: 'Novo paciente', sub: 'Cadastro feito pela recepção. Dados clínicos ficam para a avaliação com o profissional.',
    body: html`<form id="fpac" class="form-grid" data-submit="ok">
      <label class="field full"><span>Nome completo</span><input name="nome" required autocomplete="off" autofocus></label>
      <label class="field"><span>Celular com WhatsApp</span><input name="tel" inputmode="tel" placeholder="(11) 95555-0199" required></label>
      <label class="field"><span>Data de nascimento</span><input name="nasc" type="date"></label>
      <label class="field"><span>E-mail</span><input name="email" type="email" autocomplete="off"></label>
      <label class="field"><span>CPF <span class="hint">para recibos</span></span><input name="cpf" inputmode="numeric"></label>
      <label class="field"><span>Vai começar por</span><select name="modalidade"><option value="fisio">Fisioterapia (avaliação)</option><option value="pilates">Pilates (aula experimental)</option><option value="hibrido">Os dois</option></select></label>
      <label class="field"><span>Como conheceu a clínica</span><select name="origem"><option>Indicação</option><option>Google</option><option>Instagram</option><option>Médico</option><option>Convênio de reembolso</option></select></label>
      <label class="field full"><span>Alergias conhecidas <span class="hint">vira alerta para a equipe clínica</span></span><input name="alergias" placeholder="Ex.: látex, esparadrapo"></label>
      <label class="field full"><span>O que a pessoa quer resolver</span><input name="objetivo" placeholder="Ex.: dor no joelho ao subir escada"></label>
    </form>`,
    foot: html`<button class="btn" data-close>Cancelar</button><button class="btn primary" data-action="ok">${icon('check')}Cadastrar</button>`,
    actions: {
      ok: async () => {
        const f = formData(document.getElementById('fpac'));
        try { const p = await api.createPaciente(f); closeOverlay(); toast(`${p.nome} cadastrado.`); location.hash = `paciente-${p.id}`; } catch (e) { apiError(e); }
      },
    },
  });
}
