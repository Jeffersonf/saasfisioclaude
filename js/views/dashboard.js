// "Hoje": painel do dia, diferente para gestão, recepção e profissional.
import { html } from '../core/dom.js';
import { can } from '../core/rbac.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { TODAY, NOW_MIN, toMin, hm, fmtDate, cap, money, money0, pct, plural, firstName, addDays, dow, DIAS_CURTOS, MESES, parseKey, minutesUntil, untilLabel, diffDays } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { statusChip, tapes, avatar, alertList } from '../ui/labels.js';
import { receiptsChart, heatClass } from '../ui/charts.js';
import { openAppt, openAula, encaixeFlow, pixFlow, lembretesFlow, waLink } from '../ui/flows.js';
import { toast, apiError } from '../ui/overlay.js';

const H0 = 7, H1 = 21;
const weekStart = () => addDays(TODAY, 1 - dow(TODAY));
const pos = (min) => `${((min - H0 * 60) / ((H1 - H0) * 60)) * 100}%`;
const width = (dur) => `${(dur / ((H1 - H0) * 60)) * 100}%`;

/* ---------- Régua do dia: salas x horas ---------- */
function regua(dia) {
  const rows = [
    ...['b1', 'b2', 'b3'].map((s) => {
      const prof = ref.profs().find((p) => p.sala === s);
      return { label: ref.sala(s).nome, sub: prof.nome, kind: 'fisio', items: dia.fisio.filter((a) => a.sala === s && a.status !== 'desmarcado') };
    }),
    { label: 'Estúdio', sub: '4 aparelhos', kind: 'pilates', items: dia.aulas },
  ];
  const hours = Array.from({ length: H1 - H0 + 1 }, (_, i) => H0 + i);
  return html`
    <div class="scroll"><div class="regua" role="group" aria-label="Ocupação das salas hoje">
      <div class="r-hours" aria-hidden="true"><span></span><div>${hours.map((h) => html`<i style="left:${pos(h * 60)}">${String(h).padStart(2, '0')}h</i>`)}</div></div>
      ${rows.map((r) => html`
        <div class="r-row">
          <div class="r-label"><b>${r.label}</b><span>${r.sub}</span></div>
          <div class="r-track">
            ${hours.map((h) => html`<i class="r-grid" style="left:${pos(h * 60)}"></i>`)}
            ${r.kind === 'fisio' ? r.items.map((a) => html`
              <button class="r-blk fisio st-${a.status}" style="left:${pos(toMin(a.hora))};width:calc(${width(Math.max(60, a.dur))} - 3px)" data-action="appt" data-id="${a.id}" aria-label="${a.hora}, ${a.paciente.nome}, ${a.status.replace('_', ' ')}">
                <b>${firstName(a.paciente.nome)}</b><span>${a.tipo === 'avaliacao' ? 'Avaliação' : a.hora}</span>
              </button>`) : r.items.map((k) => html`
              <button class="r-blk pilates ${toMin(k.hora) + k.dur <= NOW_MIN ? 'st-realizado' : ''} ${k.vagas > 0 && toMin(k.hora) > NOW_MIN ? 'has-free' : ''}" style="left:${pos(toMin(k.hora))};width:calc(${width(Math.max(60, k.dur))} - 3px)" data-action="aula" data-id="${k.id}" aria-label="Pilates ${k.hora}, ${k.ocupados} de ${k.cap}">
                <span class="pips">${Array.from({ length: k.cap }, (_, i) => html`<i class="${i < k.ocupados ? 'on' : ''}"></i>`)}</span><span>${k.ocupados}/${k.cap}</span>
              </button>`)}
          </div>
        </div>`)}
      <div class="r-now" style="left:calc(var(--rl) + (100% - var(--rl)) * ${(NOW_MIN - H0 * 60) / ((H1 - H0) * 60)})"><span>${hm(NOW_MIN)}</span></div>
    </div></div>
    <div class="legend small">
      <span><i class="lg-sw fisio"></i>Fisioterapia</span><span><i class="lg-sw pilates"></i>Pilates (bolinha cheia = aparelho ocupado)</span><span><i class="lg-sw now"></i>Agora</span><span><i class="lg-sw done"></i>Já atendido</span>
    </div>`;
}

function heatmap(oc) {
  return html`
    <div class="heat" style="--cols:${oc.days.length}" role="table" aria-label="Ocupação do estúdio por horário nesta semana">
      <div class="heat-row head" role="row"><span role="columnheader"></span>${oc.days.map((d) => html`<span role="columnheader" class="${d === TODAY ? 'today' : ''}">${DIAS_CURTOS[dow(d)]} ${parseKey(d).getDate()}</span>`)}</div>
      ${oc.grid.map((r) => html`<div class="heat-row" role="row"><span role="rowheader">${r.hora}</span>${r.cells.map((c) => c ? html`<button role="cell" class="hc ${heatClass(c.oc, c.cap)} ${c.data === TODAY ? 'today' : ''}" data-action="aula" data-id="${c.id}" aria-label="${c.data} ${r.hora}: ${c.oc} de ${c.cap}">${c.oc}/${c.cap}</button>` : html`<span role="cell" class="hc none"></span>`)}</div>`)}
    </div>
    <div class="heat-legend small"><span>Ocupação</span><i class="hc h1"></i><span>até 1/3</span><i class="hc h2"></i><span>metade</span><i class="hc h3"></i><span>quase cheia</span><i class="hc h4"></i><span>cheia</span></div>`;
}

/* ---------- Gestor ---------- */
async function gestor() {
  const [dia, fin, oc, pac, rep, repAtual, pend] = await Promise.all([
    api.agendaDia(TODAY), api.resumoFinanceiro(), api.ocupacaoSemana(weekStart()), api.listPacotes(),
    api.repasses(ref.meta().mesAnt), api.repasses(ref.meta().mesAtual), api.pendenciasAssinatura(),
  ]);
  const seats = dia.aulas.reduce((s, k) => s + k.cap, 0), used = dia.aulas.reduce((s, k) => s + k.ocupados, 0);
  const livresNoite = dia.aulas.filter((k) => toMin(k.hora) > NOW_MIN).reduce((s, k) => s + k.vagas, 0);
  const fisioTot = dia.fisio.filter((a) => a.status !== 'desmarcado').length, fisioDone = dia.fisio.filter((a) => a.status === 'realizado').length;
  const acabando = pac.pacotes.filter((k) => k.restantes <= 2 || k.venceEm <= 15);
  const mesNome = MESES[parseKey(TODAY).getMonth()];
  const retidas = pend.filter((e) => e.tipo === 'fisio').length;
  const lede = `Estúdio com ${pct(used / seats)} dos aparelhos ocupados hoje e ${plural(livresNoite, 'vaga livre', 'vagas livres')} até o fim do dia. ${money0(fin.recebido)} recebidos em ${mesNome}, ${pct(fin.recebido / fin.previsto)} do previsto para o mês.`;
  return {
    title: 'Hoje',
    html: html`
      <header class="page-head">
        <div><h1>${cap(fmtDate(TODAY, 'dowlong'))}</h1><p class="lede">${lede}</p></div>
        <div class="actions"><a class="btn" href="#agenda">${icon('calendar')}Agenda</a><a class="btn primary" href="#financeiro">${icon('wallet')}Financeiro</a></div>
      </header>
      <section class="kpis" aria-label="Indicadores de hoje">
        <div class="kpi"><span class="k-label">Ocupação do estúdio hoje</span><span class="k-value">${pct(used / seats)} <small>${used} de ${seats}</small></span><div class="meter pilates thin"><i style="width:${(used / seats) * 100}%"></i></div></div>
        <div class="kpi"><span class="k-label">Fisioterapia hoje</span><span class="k-value">${fisioDone} <small>de ${fisioTot} atendimentos</small></span><div class="meter fisio thin"><i style="width:${(fisioDone / Math.max(1, fisioTot)) * 100}%"></i></div></div>
        <div class="kpi"><span class="k-label">Recebido em ${mesNome}</span><span class="k-value">${money0(fin.recebido)}</span><div class="meter thin"><i style="width:${(fin.recebido / fin.previsto) * 100}%"></i></div><span class="k-note">${pct(fin.recebido / fin.previsto)} de ${money0(fin.previsto)} previstos</span></div>
        <div class="kpi"><span class="k-label">A receber</span><span class="k-value">${money0(fin.aReceber)}</span><span class="k-note"><span class="delta-down">${money0(fin.vencido)} vencidos</span> em ${plural(fin.nVencidas, 'cobrança', 'cobranças')}</span></div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Salas e estúdio hoje</h2><p>Toque num bloco para ver o atendimento ou a turma.</p></div>
        ${regua(dia)}
      </section>
      <div class="grid-2 mt-l">
        <section class="panel">
          <div class="panel-head"><h2>Recebimentos por dia em ${mesNome}</h2><div class="legend small"><span><i class="lg-sw fisio"></i>Fisioterapia e avaliações</span><span><i class="lg-sw pilates"></i>Pilates</span></div></div>
          <div class="fig" id="fig-rec" style="min-height:300px"><svg role="img"></svg></div>
          <details class="tableview"><summary>Ver em tabela</summary><div class="scroll"><table class="t"><thead><tr><th>Dia</th><th class="r">Fisioterapia</th><th class="r">Pilates</th><th class="r">Total</th></tr></thead><tbody>${fin.porDia.filter((d) => d.dia <= fin.diaHoje).map((d) => html`<tr><td>${d.dia}</td><td class="r num">${money(d.fisio)}</td><td class="r num">${money(d.pilates)}</td><td class="r num strong">${money(d.fisio + d.pilates)}</td></tr>`)}</tbody></table></div></details>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Ocupação do estúdio na semana</h2><p>${pct(oc.oc / oc.cap)} das vagas preenchidas, ${oc.cap - oc.oc} livres</p></div>
          ${heatmap(oc)}
        </section>
      </div>
      <div class="grid-2 mt-l">
        <section class="panel">
          <div class="panel-head"><h2>Pacotes terminando</h2><p>${plural(acabando.length, 'paciente', 'pacientes')} com 2 sessões ou menos, ou validade em até 15 dias</p></div>
          <ul class="list">${acabando.slice(0, 7).map((k) => html`
            <li>${avatar(k.paciente, 'sm')}
              <span class="grow"><a class="strong" href="#paciente-${k.pacienteId}">${k.paciente.nome}</a><span>${k.restantes === 0 ? `Pacote de ${k.total} concluído` : `${plural(k.restantes, 'sessão restante', 'sessões restantes')} de ${k.total}`}${k.venceEm <= 15 ? `, vence em ${fmtDate(k.validade, 'short')}` : ''}</span></span>
              <span class="pk-mini" aria-hidden="true"><span class="meter fisio thin"><i style="width:${(k.usadas / k.total) * 100}%"></i></span></span>
              <a class="btn sm" href="${waLink(k.paciente.tel, `Olá, ${firstName(k.paciente.nome)}! Seu pacote de fisioterapia na Arco está terminando (${k.restantes} ${k.restantes === 1 ? 'sessão' : 'sessões'}). Quer que eu já deixe a renovação pronta para o Pix?`)}" target="_blank" rel="noopener">${icon('chat')}Oferecer renovação</a>
            </li>`)}</ul>
          ${acabando.length > 7 ? html`<a class="btn ghost sm mt" href="#financeiro" data-action="fin-tab" data-tab="pacotes">Ver os ${acabando.length}</a>` : ''}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Repasses</h2><p>Regras diferentes para Fisioterapia e Pilates</p></div>
          <div class="rep-sum">
            <div><span class="small muted">${cap(MESES[Number(rep.mes.slice(5)) - 1])}</span><b class="big">${money0(rep.total)}</b><span class="chip ${rep.status === 'fechado' ? 'ok' : 'warn'}">${rep.status === 'fechado' ? 'Fechado' : 'Aguardando fechamento'}</span></div>
            <div><span class="small muted">${cap(mesNome)} até hoje</span><b class="big muted-num">${money0(repAtual.total)}</b><span class="chip line">Em aberto</span></div>
          </div>
          <table class="t mt"><tbody>${rep.itens.map((x) => html`<tr><td><b>${x.prof.nome}</b><span class="block xs muted">${x.fisioSessoes ? `${x.fisioSessoes} sessões` : ''}${x.fisioSessoes && x.pilTurmas ? ', ' : ''}${x.pilTurmas ? `${x.pilTurmas} turmas` : ''}${x.retidas ? html`, <span class="delta-down">${x.retidas} retidas sem assinatura</span>` : ''}</span></td><td class="r num strong">${money(x.total)}</td></tr>`)}</tbody></table>
          ${retidas ? html`<div class="lockline mt">${icon('pen')}<span>${plural(retidas, 'evolução de fisioterapia aguarda', 'evoluções de fisioterapia aguardam')} assinatura e ${retidas === 1 ? 'fica retida' : 'ficam retidas'} no repasse. O conteúdo clínico não aparece para a gestão.</span></div>` : ''}
          <a class="btn primary mt" href="#financeiro" data-action="fin-tab" data-tab="repasses">${icon('wallet')}Conferir e fechar repasse</a>
        </section>
      </div>`,
    mount: (root) => receiptsChart(root.querySelector('#fig-rec'), { porDia: fin.porDia, diaHoje: fin.diaHoje, mesLabel: mesNome }),
    actions: common(),
  };
}

/* ---------- Recepção ---------- */
async function recepcao() {
  const [dia, fin, lemb, vagasList, cobs] = await Promise.all([api.agendaDia(TODAY), api.resumoFinanceiro(), api.lembretesAmanha(), api.vagasLivres({ dias: 0 }), api.listCobrancas({})]);
  const chegadas = [
    ...dia.fisio.filter((a) => a.status !== 'desmarcado').map((a) => ({ kind: 'fisio', id: a.id, hora: a.hora, p: a.paciente, status: a.status, sub: `${a.tipo === 'avaliacao' ? 'Avaliação' : 'Fisioterapia'}, ${ref.sala(a.sala).nome} com ${firstName(a.prof.nome)}` })),
    ...dia.aulas.flatMap((k) => k.lista.filter((x) => x.status !== 'desmarcado').map((x) => ({ kind: 'pilates', id: k.id, pid: x.pacienteId, hora: k.hora, p: x.paciente, status: x.status, sub: `Pilates, ${x.aparelho}${x.tipo === 'reposicao' ? ', reposição' : ''}` }))),
  ].filter((c) => { const m = toMin(c.hora) - NOW_MIN; return (m >= -15 && m <= 150) || c.status === 'chegou'; })
    .sort((a, b) => a.hora.localeCompare(b.hora) || a.p.nome.localeCompare(b.p.nome));
  const esperando = chegadas.filter((c) => c.status === 'chegou').length;
  const pendentes = lemb.items.filter((i) => !i.enviado).length;
  const cobrar = cobs.filter((c) => c.st === 'vencido' || (c.st === 'pendente' && c.venc === TODAY)).slice(0, 6);
  const vagasHoje = vagasList.filter((v) => v.data === TODAY);
  const proxHora = chegadas.filter((c) => c.status !== 'chegou' && toMin(c.hora) - NOW_MIN <= 60 && toMin(c.hora) > NOW_MIN).length;
  const groups = [...new Set(chegadas.map((c) => c.hora))];
  return {
    title: 'Hoje',
    html: html`
      <header class="page-head">
        <div><h1>Recepção, ${fmtDate(TODAY, 'dow')}</h1><p class="lede">${esperando ? `${plural(esperando, 'paciente aguarda', 'pacientes aguardam')} atendimento. ` : ''}${proxHora ? `${plural(proxHora, 'chegada prevista', 'chegadas previstas')} na próxima hora` : 'Ninguém mais previsto para a próxima hora'}, ${plural(vagasHoje.reduce((s, v) => s + v.vagas, 0), 'vaga livre', 'vagas livres')} no estúdio hoje e ${plural(pendentes, 'lembrete', 'lembretes')} de amanhã por enviar.</p></div>
        <div class="actions"><button class="btn" data-action="lembretes">${icon('chat')}Lembretes de amanhã${pendentes ? html` <span class="pill">${pendentes}</span>` : ''}</button><a class="btn primary" href="#agenda">${icon('calendar')}Agenda</a></div>
      </header>
      <div class="grid-main">
        <section class="panel">
          <div class="panel-head"><h2>Chegadas</h2><p>Das ${hm(NOW_MIN - 15)} às ${hm(NOW_MIN + 150)}</p></div>
          <ol class="hang">${groups.map((h) => html`
            <li><time class="${toMin(h) <= NOW_MIN ? 'past' : ''}">${h}</time>
              <ul>${chegadas.filter((c) => c.hora === h).map((c) => html`
                <li class="arr ${c.status}">
                  ${avatar(c.p, 'sm')}
                  <span class="grow"><button class="linkish" data-action="${c.kind === 'fisio' ? 'appt' : 'aula'}" data-id="${c.id}">${c.p.nome}</button><span class="xs muted block">${c.sub}</span></span>
                  ${api.alertasVisiveis(c.p).length ? html`<span class="faint" title="Há alerta clínico, visível à equipe clínica">${icon('lock')}</span>` : ''}
                  ${statusChip(c.status, c.kind)}
                  ${['agendado', 'confirmado'].includes(c.status) ? html`<button class="btn ok" data-action="checkin" data-kind="${c.kind}" data-id="${c.id}" data-pid="${c.pid || ''}">${icon('login')}Check-in</button>` : html`<span class="ck-spacer"></span>`}
                </li>`)}</ul>
            </li>`)}</ol>
          ${!chegadas.length ? html`<div class="empty"><b>Ninguém previsto para as próximas horas.</b>Bom momento para enviar os lembretes de amanhã.</div>` : ''}
        </section>
        <div class="stack-l">
          <section class="panel">
            <div class="panel-head"><h2>Vagas no estúdio hoje</h2><p>Para encaixar reposições</p></div>
            <ul class="list">${vagasHoje.map((v) => html`<li><b class="hour">${v.hora}</b><span class="grow"><b>${plural(v.vagas, 'vaga', 'vagas')}</b><span>${v.nome} com ${firstName(v.instrutor.nome)}</span></span><button class="btn sm pilates" data-action="encaixar" data-id="${v.id}">${icon('plus')}Encaixar</button></li>`)}</ul>
            ${!vagasHoje.length ? html`<p class="muted small">Todas as turmas de hoje estão cheias.</p>` : ''}
          </section>
          <section class="panel">
            <div class="panel-head"><h2>Cobranças para hoje</h2><p>${money0(fin.venceHoje)} vencem hoje, ${money0(fin.vencido)} vencidos</p></div>
            <ul class="list">${cobrar.map((c) => html`<li><span class="grow"><b>${c.paciente.nome}</b><span>${c.desc}${c.st === 'vencido' ? html`, <span class="delta-down">venceu ${fmtDate(c.venc, 'short')}</span>` : ''}</span></span><span class="amt"><b class="num nw">${money(c.valor)}</b><button class="btn sm" data-action="pix" data-id="${c.id}">${icon('pix')}Cobrar</button></span></li>`)}</ul>
            <a class="btn ghost sm mt" href="#financeiro">Ver todas as cobranças</a>
          </section>
        </div>
      </div>
      <section class="panel mt-l">
        <div class="panel-head"><h2>Salas e estúdio hoje</h2></div>
        ${regua(dia)}
      </section>`,
    actions: {
      ...common(),
      checkin: async (el) => {
        try {
          const r = el.dataset.kind === 'fisio' ? { kind: 'fisio', id: el.dataset.id } : { kind: 'pilates', id: el.dataset.id, pacienteId: el.dataset.pid };
          await api.checkIn(r);
          toast('Check-in feito. O profissional já vê a chegada.');
        } catch (e) { apiError(e); }
      },
      lembretes: () => lembretesFlow(),
      encaixar: (el) => encaixeFlow(el.dataset.id),
      pix: (el) => pixFlow(el.dataset.id),
    },
  };
}

/* ---------- Profissional ---------- */
async function profissional() {
  const meu = ref.usuario('profissional');
  const prof = ref.prof(meu.id);
  const [fila, rep] = await Promise.all([api.filaClinica(meu.id), api.repasses(ref.meta().mesAtual)]);
  const atual = fila.itens.find((i) => i.kind === 'fisio' && i.status === 'em_atendimento');
  const prox = fila.itens.filter((i) => toMin(i.hora) > NOW_MIN || (i.kind === 'fisio' && i.status === 'chegou'))[0];
  const reav = store.db().pacotes.filter((k) => { const p = ref.paciente(k.pacienteId); return p.fisio?.prof === meu.id && k.usadas >= 9 && k.usadas <= k.total; });
  const meuRep = rep.itens[0];
  const proxNome = prox ? (prox.kind === 'fisio' ? prox.paciente.nome : `turma de Pilates das ${prox.hora}`) : null;
  const lede = [
    atual ? `Você está com ${atual.paciente.nome} desde ${atual.hora}.` : 'Nenhum atendimento em andamento.',
    prox ? `Próximo: ${proxNome}${prox.kind === 'fisio' ? ` às ${prox.hora}${prox.status === 'chegou' ? ', já chegou' : ''}` : ''}.` : '',
    fila.pendentes.length ? `${plural(fila.pendentes.length, 'evolução para assinar', 'evoluções para assinar')}.` : 'Nenhuma evolução pendente.',
  ].join(' ');
  return {
    title: 'Hoje',
    html: html`
      <header class="page-head">
        <div><h1>Bom dia, ${firstName(prof.nome)}</h1><p class="lede">${lede}</p></div>
        <div class="actions"><a class="btn primary" href="#atendimento">${icon('clipboard')}Prontuário</a></div>
      </header>
      <div class="grid-main">
        <section class="panel">
          <div class="panel-head"><h2>Sua ${fmtDate(TODAY, 'dowlong').split(',')[0]}</h2><p>${plural(fila.itens.length, 'compromisso', 'compromissos')}</p></div>
          <ol class="hang day">${fila.itens.map((i) => {
            const past = toMin(i.hora) + (i.dur || 50) <= NOW_MIN;
            if (i.kind === 'fisio') {
              const al = api.alertasVisiveis(i.paciente);
              return html`<li class="${past ? 'is-past' : ''} ${i.status === 'em_atendimento' ? 'is-now' : ''}"><time>${i.hora}</time>
                <div class="slot">
                  <div class="row between top"><div><a class="strong" href="#atendimento-${i.id}">${i.paciente.nome}</a><span class="block xs muted">${i.tipo === 'avaliacao' ? 'Avaliação inicial' : i.paciente.condicao?.desc || 'Sessão'}</span></div><div class="row">${tapes(i.paciente.modalidade)}${statusChip(i.status)}</div></div>
                  ${al.length ? alertList(al, { compact: true }) : ''}
                  <div class="row">
                    ${i.evolucao ? (i.evolucao.status === 'assinada' ? html`<span class="chip ok">${icon('shield')}Assinada</span>` : html`<span class="chip warn">${icon('pen')}Rascunho, falta assinar</span>`) : ''}
                    <a class="btn sm ${i.status === 'em_atendimento' || i.status === 'chegou' ? 'primary' : ''}" href="#atendimento-${i.id}">${i.status === 'realizado' ? 'Ver registro' : i.status === 'em_atendimento' ? 'Continuar' : 'Abrir'}</a>
                  </div>
                </div></li>`;
            }
            const at = i.lista.filter((x) => x.status !== 'desmarcado');
            const reg = at.filter((x) => x.evolucao?.status === 'assinada').length;
            return html`<li class="${past ? 'is-past' : ''}"><time>${i.hora}</time>
              <div class="slot pil">
                <div class="row between top"><div><a class="strong" href="#atendimento-${i.id}">${i.nome}, estúdio</a><span class="block xs muted">${at.length} de ${i.cap} alunos${past ? `, ${reg} registros assinados` : ''}</span></div><span class="tape pilates">Pilates</span></div>
                <ul class="mini-roster">${at.map((x) => html`<li><span class="ap xs">${x.aparelho}</span><span>${x.paciente.nome}</span>${api.alertasVisiveis(x.paciente).length ? html`<span class="alert-dot" title="${api.alertasVisiveis(x.paciente).map((a) => a.texto).join(' | ')}">${icon('alert')}</span>` : ''}</li>`)}${i.cap - at.length > 0 ? html`<li class="muted"><span class="ap xs">livre</span><span>${plural(i.cap - at.length, 'vaga', 'vagas')}</span></li>` : ''}</ul>
                <div class="row"><a class="btn sm" href="#atendimento-${i.id}">${past ? 'Registrar aula' : 'Abrir turma'}</a></div>
              </div></li>`;
          })}</ol>
        </section>
        <div class="stack-l">
          ${atual ? html`<section class="panel now-card">
            <div class="panel-head"><h2>Agora</h2><span class="chip ink">${icon('activity')}Em atendimento</span></div>
            <div class="row top">${avatar(atual.paciente, 'lg')}<div class="grow"><b class="ttl block">${atual.paciente.nome}</b><span class="block small muted">${atual.paciente.condicao?.desc}</span></div></div>
            <div class="mt">${alertList(api.alertasVisiveis(atual.paciente))}</div>
            <a class="btn primary lg block mt" href="#atendimento-${atual.id}">${icon('clipboard')}Abrir prontuário</a>
          </section>` : ''}
          <section class="panel">
            <div class="panel-head"><h2>Para assinar</h2><p>Evoluções sem assinatura não entram no repasse</p></div>
            <ul class="list">${fila.pendentes.map((e) => html`<li>${icon('pen')}<span class="grow"><b>${e.paciente.nome}</b><span>${e.tipo === 'fisio' ? 'Fisioterapia' : 'Pilates'}, ${fmtDate(e.data, 'dow')} ${e.hora}</span></span><a class="btn sm" href="#atendimento-${e.ref}">Revisar</a></li>`)}</ul>
            ${!fila.pendentes.length ? html`<p class="muted small">Tudo assinado.</p>` : ''}
          </section>
          ${reav.length ? html`<section class="panel">
            <div class="panel-head"><h2>Reavaliações</h2><p>Pacotes perto da 10ª sessão</p></div>
            <ul class="list">${reav.map((k) => html`<li><span class="grow"><a class="strong" href="#paciente-${k.pacienteId}">${ref.paciente(k.pacienteId).nome}</a><span>${k.usadas} de ${k.total} sessões feitas</span></span></li>`)}</ul>
          </section>` : ''}
          <section class="panel tint">
            <div class="panel-head"><h2>Seu repasse em ${MESES[parseKey(TODAY).getMonth()]}</h2></div>
            <b class="big">${money(meuRep.total)}</b>
            <p class="small muted">${meuRep.fisioSessoes} sessões de fisioterapia assinadas, ${meuRep.fisioAvaliacoes} avaliações, ${meuRep.pilTurmas} turmas de Pilates com ${meuRep.pilAlunos} alunos presentes.</p>
            ${meuRep.retidas ? html`<p class="small delta-down mt">${money(meuRep.retidoValor)} retidos por falta de assinatura.</p>` : ''}
          </section>
        </div>
      </div>`,
    actions: common(),
  };
}

function common() {
  return {
    appt: (el) => openAppt(el.dataset.id),
    aula: (el) => openAula(el.dataset.id),
    'fin-tab': (el) => { store.setUi({ finTab: el.dataset.tab }, false); location.hash = 'financeiro'; },
  };
}

export async function render({ role }) {
  if (role === 'gestor') return gestor();
  if (role === 'recepcao') return recepcao();
  return profissional();
}
