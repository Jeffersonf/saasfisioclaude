// Portal do paciente (mobile). No computador aparece dentro de uma moldura de celular.
import { html } from '../core/dom.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { TODAY, NOW_MIN, hm, fmtDate, fmtStamp, cap, relDay, money, plural, firstName, DIAS, DIAS_CURTOS, dow, addDays, parseKey, diffDays, minutesUntil, untilLabel } from '../core/format.js';
import { icon, brandMark } from '../ui/icons.js';
import { statusChip, METODO } from '../ui/labels.js';
import { desmarcarFlow, pixFlow, reciboFlow } from '../ui/flows.js';
import { openOverlay, closeOverlay, updateOverlay, toast, apiError } from '../ui/overlay.js';

const TABS = [['inicio', 'Início', 'home'], ['agenda', 'Horários', 'calendar'], ['exercicios', 'Exercícios', 'body'], ['pagamentos', 'Pagamentos', 'wallet']];

export async function render() {
  const d = await api.portal();
  const tab = store.ui().portalTab || 'inicio';
  const body = { inicio, agenda, exercicios, pagamentos }[tab](d);
  return {
    title: 'Meu portal',
    html: html`
      <div class="portal-stage">
        <div class="phone" aria-label="Portal do paciente no celular">
          <div class="screen">
            <div class="statusbar" aria-hidden="true"><b>${hm(NOW_MIN)}</b><span class="island"></span><span class="sb-icons"><i></i><i></i><i></i></span></div>
            <div class="pscroll" id="pscroll">${body}</div>
            <nav class="ptabs" aria-label="Seções do portal">${TABS.map(([k, l, ic]) => html`<button data-action="tab" data-v="${k}" aria-current="${tab === k ? 'page' : 'false'}">${icon(ic)}<span>${l}</span></button>`)}</nav>
            <div class="ovhost" data-ovhost></div>
          </div>
        </div>
        <aside class="portal-note">
          <h2>Portal do paciente</h2>
          <p>É o que ${firstName(d.p.nome)} vê no celular, instalado como app pelo navegador. Ela só acessa os próprios horários, pagamentos e orientações para casa; evoluções e alertas clínicos não aparecem aqui.</p>
          <ul>
            <li>${icon('check')}<span>Confirma presença e desmarca dentro do prazo</span></li>
            <li>${icon('check')}<span>Escolhe um horário livre para repor aula de Pilates</span></li>
            <li>${icon('check')}<span>Acompanha o saldo do pacote</span></li>
            <li>${icon('check')}<span>Paga com Pix Copia e Cola e baixa recibos</span></li>
          </ul>
        </aside>
      </div>`,
    actions: {
      tab: (el) => { store.setUi({ portalTab: el.dataset.v }); },
      confirmar: async (el) => { try { await api.confirmar(refOf(el)); toast('Presença confirmada. Até lá!'); } catch (e) { apiError(e); } },
      desmarcar: (el) => desmarcarFlow(refOf(el)),
      repor: () => reporFlow(d),
      pagar: (el) => pixFlow(el.dataset.id),
      recibo: (el) => reciboFlow(el.dataset.id),
      feito: async (el) => { try { await api.marcarExercicio(el.dataset.o, el.dataset.e, el.getAttribute('aria-pressed') !== 'true'); } catch (e) { apiError(e); } },
    },
  };
}

const refOf = (el) => (el.dataset.kind === 'fisio' ? { kind: 'fisio', id: el.dataset.id } : { kind: 'pilates', id: el.dataset.id, pacienteId: store.db().usuarios.paciente.id });
const whenLabel = (x) => { const r = relDay(x.data); return ['hoje', 'amanhã'].includes(r) ? cap(r) : cap(fmtDate(x.data, 'dow')); };
const whatLabel = (x) => (x.kind === 'fisio' ? `Fisioterapia com ${x.prof.nome.split(' ')[0]}` : `Pilates com ${x.prof.nome.split(' ')[0]}${x.tipo === 'reposicao' ? ', reposição' : ''}`);

function apptCard(x, big = false) {
  const can = ['agendado', 'confirmado'].includes(x.status) && x.mins > 0;
  return html`<article class="pcard appt ${x.kind} ${big ? 'big' : ''}">
    <div class="row between top"><div><span class="pc-when">${whenLabel(x)}</span><b class="pc-time">${x.hora}</b></div><span class="tape ${x.kind === 'fisio' ? 'fisio' : 'pilates'}">${x.kind === 'fisio' ? 'Fisio' : 'Pilates'}</span></div>
    <p class="pc-what">${whatLabel(x)}${x.kind === 'fisio' ? `, ${ref.sala(x.sala).nome}` : ', no estúdio'}</p>
    ${x.status === 'confirmado' ? html`<p class="pc-ok">${icon('checkCircle')}Presença confirmada</p>` : ''}
    ${x.status === 'chegou' || x.status === 'em_atendimento' ? html`<p class="pc-ok">${icon('checkCircle')}Você já fez check-in</p>` : ''}
    ${can ? html`<div class="row">
      ${x.status === 'agendado' ? html`<button class="btn ok" data-action="confirmar" data-kind="${x.kind}" data-id="${x.id}">${icon('check')}Confirmar presença</button>` : ''}
      <button class="btn ${x.status === 'agendado' ? 'ghost' : ''}" data-action="desmarcar" data-kind="${x.kind}" data-id="${x.id}">Não vou poder ir</button>
    </div>` : ''}
  </article>`;
}

function inicio(d) {
  const next = d.proximos.filter((x) => x.mins > -50);
  const first = next[0];
  const pk = d.pacote;
  const aberta = d.abertas[0];
  return html`
    <header class="phead"><div class="row">${brandMark(30)}<b>arco</b></div><span class="pavatar">${d.p.nome.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span></header>
    <h1 class="phello">Oi, ${firstName(d.p.nome)}</h1>
    ${first ? html`<p class="psub">Seu próximo horário é ${relDay(first.data)} às ${first.hora}.</p>${apptCard(first, true)}` : html`<p class="psub">Nenhum horário marcado nos próximos dias.</p>`}
    ${d.creditos.length ? html`<article class="pcard credit">
      <div class="row between top"><div><b>${plural(d.creditos.length, 'aula para repor', 'aulas para repor')}</b><span class="block small">Crédito vale até ${fmtDate(d.creditos[0].validade, 'full')}</span></div>${icon('ticket', 'lg')}</div>
      <button class="btn pilates block" data-action="repor">${icon('calendar')}Escolher horário de reposição</button>
    </article>` : ''}
    ${pk ? html`<article class="pcard">
      <div class="row between"><b>${pk.nome}</b><span class="small">${pk.total - pk.usadas} de ${pk.total}</span></div>
      <div class="pk-tape" role="img" aria-label="${pk.usadas} sessões usadas de ${pk.total}">${Array.from({ length: pk.total }, (_, i) => html`<i class="${i < pk.usadas ? 'used' : ''}"></i>`)}</div>
      <p class="small muted">${pk.total - pk.usadas === 0 ? 'Pacote concluído. Fale com a recepção para renovar.' : `${plural(pk.total - pk.usadas, 'sessão restante', 'sessões restantes')}, válido até ${fmtDate(pk.validade, 'full')}.`}</p>
    </article>` : ''}
    ${aberta ? html`<article class="pcard pay ${aberta.st}">
      <div class="row between top"><div><b>${aberta.desc}</b><span class="block small">${aberta.st === 'vencido' ? `Venceu em ${fmtDate(aberta.venc, 'full')}` : relDay(aberta.venc) === 'hoje' ? 'Vence hoje' : `Vence em ${fmtDate(aberta.venc, 'full')}`}</span></div><b class="pval">${money(aberta.valor)}</b></div>
      <button class="btn primary block" data-action="pagar" data-id="${aberta.id}">${icon('pix')}Pagar com Pix</button>
    </article>` : ''}
    ${next.length > 1 ? html`<h2 class="psec">Depois</h2><ul class="plist">${next.slice(1, 4).map((x) => html`<li><b>${x.hora}</b><span><b>${whenLabel(x)}</b>${whatLabel(x)}</span>${x.status === 'confirmado' ? icon('checkCircle') : ''}</li>`)}</ul>` : ''}
    ${d.orientacao ? html`<article class="pcard ex-mini" data-action="tab" data-v="exercicios" role="button" tabindex="0"><div class="row between"><b>Exercícios de hoje</b><span class="small">${d.orientacao.itens.filter((i) => i.feito).length} de ${d.orientacao.itens.length} feitos</span></div><div class="meter fisio"><i style="width:${(d.orientacao.itens.filter((i) => i.feito).length / d.orientacao.itens.length) * 100}%"></i></div></article>` : ''}`;
}

function agenda(d) {
  return html`
    <header class="phead"><h1 class="ptitle">Horários</h1></header>
    ${d.creditos.length ? html`<button class="btn pilates block mb" data-action="repor">${icon('ticket')}Repor aula (${plural(d.creditos.length, 'crédito', 'créditos')})</button>` : ''}
    <div class="stack-m">${d.proximos.filter((x) => x.mins > -50).map((x) => apptCard(x))}</div>
    <h2 class="psec">Horários fixos</h2>
    <ul class="plist">
      ${d.turmas.map((t) => html`<li><b>${t.hora}</b><span><b>${cap(DIAS[t.dia])}</b>Pilates com ${t.instrutor.nome.split(' ')[0]}</span></li>`)}
      ${d.fisioFixo ? d.fisioFixo.dias.map((dd) => html`<li><b>${d.fisioFixo.hora}</b><span><b>${cap(DIAS[dd])}</b>Fisioterapia com ${d.fisioFixo.prof.nome.split(' ')[0]}</span></li>`) : ''}
    </ul>
    <p class="pnote">Para não perder a aula, desmarque com pelo menos ${ref.politica.pilatesAntecedenciaH} horas de antecedência: você ganha um crédito para repor em até ${ref.politica.creditoValidadeDias} dias. Na fisioterapia, desmarque com ${ref.politica.fisioAntecedenciaH} horas para a sessão não ser descontada.</p>`;
}

function exercicios(d) {
  const o = d.orientacao;
  if (!o) return html`<header class="phead"><h1 class="ptitle">Exercícios</h1></header><p class="psub">Sua fisioterapeuta ainda não passou exercícios para casa.</p>`;
  const feitos = o.itens.filter((i) => i.feito).length;
  return html`
    <header class="phead"><h1 class="ptitle">Exercícios para casa</h1></header>
    <p class="psub">Passados por ${o.prof.nome} em ${fmtStamp(o.criadoEm).slice(0, 5)}. Hoje: ${feitos} de ${o.itens.length} feitos.</p>
    <div class="stack-m">${o.itens.map((it, i) => html`<article class="pcard exc ${it.feito ? 'done' : ''}">
      <div class="row between top"><b>${i + 1}. ${it.ex.nome}</b></div>
      <p class="small">${it.ex.descricao}</p>
      <p class="exdose"><b>${it.series} x ${it.reps}</b><span>${it.freq}</span></p>
      ${it.obs ? html`<p class="small pnote-in">${icon('info')}${it.obs}</p>` : ''}
      <button class="btn ${it.feito ? 'ok' : ''} block" data-action="feito" data-o="${o.id}" data-e="${it.exId}" aria-pressed="${it.feito}">${it.feito ? html`${icon('check')}Feito hoje` : 'Marcar como feito'}</button>
    </article>`)}</div>
    <p class="pnote">Se sentir dor acima de 5 numa escala de 0 a 10, pare e avise a clínica pelo WhatsApp ${ref.clinica().whatsapp}.</p>`;
}

function pagamentos(d) {
  return html`
    <header class="phead"><h1 class="ptitle">Pagamentos</h1></header>
    ${d.abertas.length ? html`<div class="stack-m">${d.abertas.map((c) => html`<article class="pcard pay ${c.st}">
      <div class="row between top"><div><b>${c.desc}</b><span class="block small">${c.st === 'vencido' ? `Venceu em ${fmtDate(c.venc, 'full')}` : relDay(c.venc) === 'hoje' ? 'Vence hoje' : `Vence em ${fmtDate(c.venc, 'full')}`}</span></div><b class="pval">${money(c.valor)}</b></div>
      <button class="btn primary block" data-action="pagar" data-id="${c.id}">${icon('pix')}Pagar com Pix</button>
    </article>`)}</div>` : html`<article class="pcard"><b>Tudo em dia</b><p class="small muted">Nenhum pagamento em aberto.</p></article>`}
    ${d.p.plano ? html`<p class="pnote">Plano de Pilates ${d.p.plano.freq}x por semana com vencimento todo dia ${d.p.plano.venc}${d.p.modalidade === 'hibrido' ? '. Você tem 10% de desconto enquanto faz fisioterapia' : ''}.</p>` : ''}
    <h2 class="psec">Recibos</h2>
    <ul class="plist rec">${d.recibos.map((r) => html`<li><span><b>${r.desc}</b>${fmtStamp(r.emitidoEm).slice(0, 10)}, ${METODO[r.metodo] || 'Pix'}</span><b class="nw">${money(r.valor)}</b><button class="iconbtn" data-action="recibo" data-id="${r.id}" aria-label="Abrir recibo ${r.numero}">${icon('download')}</button></li>`)}</ul>`;
}

/* ---------- Reposição: escolher horário livre ---------- */
async function reporFlow(d) {
  let vagas;
  try { vagas = await api.vagasLivres({ dias: 14, excetoPaciente: d.p.id }); } catch (e) { apiError(e); return; }
  const cred = d.creditos[0];
  vagas = vagas.filter((v) => diffDays(v.data, cred.validade) >= 0);
  const days = [...new Set(vagas.map((v) => v.data))];
  let sel = days[0];
  const dayChips = () => html`<div class="daychips" role="tablist" aria-label="Dia">${days.map((k) => html`<button role="tab" data-action="day" data-d="${k}" aria-selected="${k === sel}"><span>${DIAS_CURTOS[dow(k)]}</span><b>${parseKey(k).getDate()}</b></button>`)}</div>`;
  const slots = () => html`<ul class="slotlist">${vagas.filter((v) => v.data === sel).map((v) => html`<li><button data-action="pick" data-id="${v.id}"><b>${v.hora}</b><span>Pilates com ${v.instrutor.nome.split(' ')[0]}</span><em>${plural(v.vagas, 'vaga', 'vagas')}</em></button></li>`)}</ul>`;
  const body = () => html`<p class="small muted">Seu crédito vale até ${fmtDate(cred.validade, 'full')}. Mostramos só turmas com aparelho livre.</p>${dayChips()}${slots()}`;
  openOverlay({
    title: 'Repor aula', body: days.length ? body() : html`<p>Nenhuma vaga livre até o vencimento do crédito. Fale com a recepção pelo WhatsApp ${ref.clinica().whatsapp}.</p>`,
    actions: {
      day: (el) => { sel = el.dataset.d; updateOverlay({ body: body() }); },
      pick: (el) => {
        const v = vagas.find((x) => x.id === el.dataset.id);
        updateOverlay({
          body: html`<div class="confirmbox"><span class="pc-when">${cap(relDay(v.data))}, ${fmtDate(v.data, 'dow')}</span><b class="pc-time">${v.hora}</b><p>Pilates com ${v.instrutor.nome}, no estúdio. Usa 1 crédito de reposição.</p></div>`,
          foot: html`<button class="btn" data-action="back">Voltar</button><button class="btn pilates" data-action="ok" data-id="${v.id}">${icon('check')}Confirmar reposição</button>`,
        });
      },
      back: () => updateOverlay({ body: body(), foot: '' }),
      ok: async (el) => {
        try {
          const r = await api.reporAula(el.dataset.id, d.p.id);
          closeOverlay();
          toast(`Reposição marcada para ${relDay(r.aula.data)} às ${r.aula.hora}.`);
        } catch (e) { apiError(e); }
      },
    },
  });
}
