// Ficha do paciente: resumo, avaliação, evoluções, orientações e financeiro.
import { html } from '../core/dom.js';
import { can } from '../core/rbac.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { TODAY, idade, fmtDate, relDay, cap, money, plural, firstName, DIAS, fmtStamp, diffDays } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { tapes, avatar, alertList, statusChip, cobChip, MODALIDADE, METODO } from '../ui/labels.js';
import { painChart } from '../ui/charts.js';
import { openAppt, openAula, pixFlow, reciboFlow, desmarcarFlow, waLink } from '../ui/flows.js';
import { avaliacaoView, evolucaoCard, orientacaoView, prescreverFlow, clinicalActions } from '../ui/clinical.js';
import { toast, apiError } from '../ui/overlay.js';

const TABS = [['resumo', 'Resumo', false], ['avaliacao', 'Avaliação', true], ['evolucoes', 'Evoluções', true], ['orientacoes', 'Orientações', true], ['financeiro', 'Financeiro', false]];

export async function render({ route, role }) {
  const id = route.param;
  const d = await api.getPaciente(id);
  const p = d.p;
  const clin = d.podeClinico;
  const finOk = can(role, 'financeiro:ver');
  let tab = store.ui().pacTab || 'resumo';
  if (tab === 'financeiro' && !finOk) tab = 'resumo';
  const pr = clin ? await api.getProntuario(id) : null;
  const isLocked = (t) => t[2] && !clin;

  let body;
  if (isLocked(TABS.find((t) => t[0] === tab) || TABS[0])) body = lockPanel();
  else if (tab === 'avaliacao') body = pr.avaliacao ? avaliacaoView(pr.avaliacao) : semAvaliacao(p);
  else if (tab === 'evolucoes') body = evolucoesTab(pr);
  else if (tab === 'orientacoes') body = html`<div class="row between mb"><h2>Programa para casa</h2>${can(role, 'orientacoes:prescrever') ? html`<button class="btn primary" data-action="presc">${icon('pen')}${pr.orientacao ? 'Editar orientações' : 'Prescrever orientações'}</button>` : ''}</div>${orientacaoView(pr.orientacao)}`;
  else if (tab === 'financeiro') body = financeiroTab(d, role);
  else body = resumoTab(d, pr, role);

  const condicao = clin && p.condicao ? `${p.condicao.desc} (CID ${p.condicao.cid})` : '';
  return {
    title: p.nome,
    html: html`
      <a class="back" href="#pacientes">${icon('chevL')}Pacientes</a>
      <header class="pt-head">
        ${avatar(p, 'lg')}
        <div class="grow">
          <h1>${p.nome}</h1>
          <p class="muted">${idade(p.nasc)} anos, ${p.tel}${p.convenio !== 'Particular' ? `, ${p.convenio}` : ''}</p>
          <div class="row mt-s">${tapes(p.modalidade)}${condicao ? html`<span class="small">${condicao}</span>` : ''}</div>
        </div>
        <div class="actions row">
          <a class="btn" href="${waLink(p.tel, `Olá, ${firstName(p.nome)}! Aqui é da Arco.`)}" target="_blank" rel="noopener">${icon('chat')}WhatsApp</a>
          ${clin && d.proximos.find((x) => x.data === TODAY) ? html`<a class="btn primary" href="#atendimento-${d.proximos.find((x) => x.data === TODAY).id}">${icon('clipboard')}Atender agora</a>` : ''}
        </div>
      </header>
      ${d.alertas.length ? html`<div class="alertbar">${alertList(d.alertas)}</div>` : ''}
      <nav class="tabs" role="tablist" aria-label="Seções da ficha">
        ${TABS.filter((t) => t[0] !== 'financeiro' || finOk).map((t) => html`<button role="tab" data-action="tab" data-v="${t[0]}" aria-selected="${tab === t[0]}" class="${isLocked(t) ? 'lockd' : ''}">${isLocked(t) ? icon('lock') : ''} ${t[1]}</button>`)}
      </nav>
      <div class="tabpanel">${body}</div>`,
    mount: (root) => { if (tab === 'resumo' && pr?.eva?.length > 1) painChart(root.querySelector('#fig-eva'), pr.eva); },
    actions: {
      ...clinicalActions(),
      tab: (el) => store.setUi({ pacTab: el.dataset.v }),
      presc: () => prescreverFlow(id),
      appt: (el) => openAppt(el.dataset.id),
      aula: (el) => openAula(el.dataset.id),
      pix: (el) => pixFlow(el.dataset.id),
      recibo: (el) => reciboFlow(el.dataset.id),
      desm: (el) => desmarcarFlow(el.dataset.kind === 'fisio' ? { kind: 'fisio', id: el.dataset.id } : { kind: 'pilates', id: el.dataset.id, pacienteId: id }),
      renovar: async (el) => {
        try { const r = await api.renovarPacote(id, Number(el.dataset.n)); toast('Renovação criada. Envie o Pix ao paciente.'); pixFlow(r.cobranca.id); } catch (e) { apiError(e); }
      },
    },
  };
}

function lockPanel() {
  return html`<div class="lockpanel">
    <div class="lockart">${icon('lock', 'lg')}</div>
    <div><h2>Conteúdo clínico restrito</h2><p class="muted">Avaliações, evoluções e orientações só aparecem para fisioterapeutas e instrutores. A recepção e a gestão veem cadastro, agenda e financeiro.</p></div>
  </div>`;
}

function semAvaliacao(p) {
  const hoje = store.db().agendamentos.find((a) => a.pacienteId === p.id && a.data === TODAY && a.tipo === 'avaliacao');
  return html`<div class="empty"><b>Ainda sem avaliação inicial.</b>${hoje ? html`A avaliação está marcada para hoje às ${hoje.hora}.<div class="mt"><a class="btn primary" href="#atendimento-${hoje.id}">${icon('clipboard')}Iniciar avaliação</a></div>` : 'Agende uma avaliação para começar o tratamento.'}</div>`;
}

function evolucoesTab(pr) {
  const list = pr.evolucoes;
  const f = list.filter((e) => e.tipo === 'fisio').length, pl = list.length - f;
  return html`<p class="small muted mb">${plural(list.length, 'registro', 'registros')}: ${f} de fisioterapia e ${pl} de Pilates. Registros assinados não podem ser editados; correções entram como adendo.</p>
    <div class="evos">${list.slice(0, 20).map((e) => evolucaoCard(e))}</div>
    ${list.length > 20 ? html`<p class="small muted mt">Mostrando os 20 mais recentes.</p>` : ''}
    ${!list.length ? html`<div class="empty"><b>Nenhuma evolução registrada.</b></div>` : ''}`;
}

function resumoTab(d, pr, role) {
  const p = d.p;
  const op = can(role, 'agenda:operar');
  return html`<div class="grid-main">
    <div class="stack-l">
      <section class="panel">
        <div class="panel-head"><h2>Plano de cuidado</h2></div>
        <div class="care">
          ${p.fisio || d.pacote ? html`<div class="care-row fisio">
            <span class="tape fisio">Fisio</span>
            <div class="grow">
              ${d.pacote ? html`<b>${d.pacote.nome}</b><div class="meter fisio"><i style="width:${(d.pacote.usadas / d.pacote.total) * 100}%"></i></div><span class="small"><b>${d.restantes}</b> de ${d.pacote.total} sessões restantes, válido até ${fmtDate(d.pacote.validade, 'full')}</span>` : ''}
              ${p.fisio ? html`<span class="small block muted">${p.fisio.dias.map((x) => DIAS[x]).join(', ')}, às ${p.fisio.hora}, com ${ref.prof(p.fisio.prof).nome}</span>` : ''}
            </div>
            ${d.pacote && d.restantes <= 2 && can(role, 'financeiro:cobrar') ? html`<button class="btn sm" data-action="renovar" data-n="${d.pacote.total}">${icon('repeat')}Renovar pacote</button>` : ''}
          </div>` : ''}
          ${p.plano ? html`<div class="care-row pilates">
            <span class="tape pilates">Pilates</span>
            <div class="grow">
              <b>Plano ${p.plano.freq}x por semana</b>
              <span class="small block muted">${d.turmasFixas.map((t) => `${DIAS[t.dia]} ${t.hora}`).join(', ')}, vencimento todo dia ${p.plano.venc}</span>
              <span class="small block">${d.creditosDisp.length ? html`<b class="pil-ink">${plural(d.creditosDisp.length, 'crédito de reposição', 'créditos de reposição')}</b>, ${d.creditosDisp.map((c) => `vence ${fmtDate(c.validade, 'short')}`).join(', ')}` : 'Sem créditos de reposição'}</span>
            </div>
          </div>` : ''}
          ${p.modalidade === 'hibrido' ? html`<p class="small muted">Paciente híbrido: a mensalidade de Pilates tem 10% de desconto enquanto o pacote de fisioterapia estiver ativo.</p>` : ''}
          ${!p.fisio && !p.plano && !d.pacote ? html`<p class="muted">Sem plano ativo. ${p.novo ? 'Paciente novo, aguardando avaliação.' : ''}</p>` : ''}
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Próximos horários</h2><p>${d.presencas} presenças e ${d.faltas} faltas no período</p></div>
        <ul class="list">${d.proximos.map((x) => html`<li>
          <b class="hour">${x.hora}</b>
          <span class="grow"><b>${cap(relDay(x.data))}${['hoje', 'amanhã'].includes(relDay(x.data)) ? '' : ''}</b><span>${x.kind === 'fisio' ? `Fisioterapia com ${ref.prof(x.profId).nome}` : `Pilates com ${ref.prof(x.profId).nome}${x.tipo === 'reposicao' ? ', reposição' : ''}`}</span></span>
          ${statusChip(x.status, x.kind)}
          <button class="btn sm ghost" data-action="${x.kind === 'fisio' ? 'appt' : 'aula'}" data-id="${x.id}" aria-label="Detalhes">${icon('chevR')}</button>
        </li>`)}</ul>
        ${!d.proximos.length ? html`<p class="muted small">Nenhum horário nos próximos 21 dias.</p>` : ''}
      </section>
      ${pr && pr.eva.length > 1 ? html`<section class="panel">
        <div class="panel-head"><h2>Dor ao longo do tratamento</h2><p>Escala visual analógica, 0 a 10</p></div>
        <div class="fig" id="fig-eva" style="min-height:200px"><svg role="img" aria-label="Dor por sessão"></svg></div>
      </section>` : ''}
    </div>
    <div class="stack-l">
      <section class="panel">
        <div class="panel-head"><h2>Cadastro</h2></div>
        <dl class="kv">
          <dt>Nascimento</dt><dd>${fmtDate(p.nasc, 'full')}</dd>
          <dt>CPF</dt><dd>${p.cpf || 'Não informado'}</dd>
          <dt>Celular</dt><dd>${p.tel}</dd>
          <dt>E-mail</dt><dd class="wrap">${p.email || 'Não informado'}</dd>
          <dt>Atendimento</dt><dd>${p.convenio}</dd>
          <dt>Veio por</dt><dd>${p.origem}</dd>
          <dt>Objetivo</dt><dd>${p.objetivo || 'A definir na avaliação'}</dd>
          <dt>Cliente desde</dt><dd>${fmtDate(p.criadoEm, 'month')}</dd>
        </dl>
      </section>
      ${pr ? html`<section class="panel tint">
        <div class="panel-head"><h2>Última evolução</h2></div>
        ${pr.evolucoes[0] ? html`<p class="small"><b>${fmtDate(pr.evolucoes[0].data, 'dow')}</b>, ${pr.evolucoes[0].tipo === 'fisio' ? pr.evolucoes[0].conteudo.s || pr.evolucoes[0].conteudo.a : pr.evolucoes[0].conteudo.obs}</p>` : html`<p class="muted small">Sem evoluções.</p>`}
        <button class="btn sm mt" data-action="tab" data-v="evolucoes">Ver todas</button>
      </section>` : ''}
    </div>
  </div>`;
}

function financeiroTab(d, role) {
  const abertas = d.cobrancas.filter((c) => c.st !== 'pago');
  return html`<div class="grid-main">
    <section class="panel flush">
      <div class="panel-head pad"><h2>Cobranças</h2><p>${abertas.length ? `${money(abertas.reduce((s, c) => s + c.valor, 0))} em aberto` : 'Tudo pago'}</p></div>
      <div class="scroll"><table class="t stack">
        <thead><tr><th>Descrição</th><th>Vencimento</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead>
        <tbody>${d.cobrancas.map((c) => html`<tr>
          <td class="who-cell"><b>${c.desc}</b>${c.st === 'pago' ? html`<span class="xs muted block">Pago via ${METODO[c.metodo]} em ${fmtStamp(c.pagoEm).slice(0, 10)}</span>` : ''}</td>
          <td data-l="Vencimento" class="nw">${fmtDate(c.venc, 'full')}</td>
          <td data-l="Valor" class="r num strong nw">${money(c.valor)}</td>
          <td data-l="Situação">${cobChip(c.st)}</td>
          <td data-l="">${c.st !== 'pago' && can(role, 'financeiro:cobrar') ? html`<button class="btn sm" data-action="pix" data-id="${c.id}">${icon('pix')}Cobrar Pix</button>` : c.reciboId ? html`<button class="btn sm ghost" data-action="recibo" data-id="${c.reciboId}">${icon('receipt')}Recibo</button>` : ''}</td>
        </tr>`)}</tbody>
      </table></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Créditos de reposição</h2></div>
      <ul class="list">${d.creditos.map((c) => html`<li><span class="grow"><b>${c.status === 'disponivel' ? 'Disponível' : c.status === 'usado' ? 'Usado' : 'Expirado'}</b><span>Da aula de ${fmtDate(c.origemDesc.split('|')[0], 'short')} ${c.origemDesc.split('|')[1]}${c.status === 'disponivel' ? `, vale até ${fmtDate(c.validade, 'short')}` : ''}</span></span><span class="chip ${c.status === 'disponivel' ? 'pilates' : c.status === 'expirado' ? 'line' : ''}">${c.status === 'disponivel' ? 'Disponível' : c.status === 'usado' ? 'Reposto' : 'Expirou'}</span></li>`)}</ul>
      ${!d.creditos.length ? html`<p class="small muted">Nenhum crédito registrado.</p>` : ''}
    </section>
  </div>`;
}
