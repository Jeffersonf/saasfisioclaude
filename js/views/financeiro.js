// Financeiro: cobranças Pix, pacotes e planos, recibos e repasses.
import { html, formData, copyText } from '../core/dom.js';
import { can } from '../core/rbac.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { TODAY, fmtDate, fmtStamp, money, money0, plural, MESES, parseKey, cap, relDay, diffDays } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { cobChip, avatar, tapes, METODO } from '../ui/labels.js';
import { receiptsChart } from '../ui/charts.js';
import { pixFlow, reciboFlow } from '../ui/flows.js';
import { openOverlay, closeOverlay, toast, apiError } from '../ui/overlay.js';

const mesNome = (mk) => MESES[Number(mk.slice(5)) - 1];

export async function render({ role }) {
  const full = can(role, 'financeiro:ver');
  const tabs = full
    ? [['cobrancas', 'Cobranças'], ['pacotes', 'Pacotes e planos'], ['recibos', 'Recibos'], ...(can(role, 'financeiro:repasses') ? [['repasses', 'Repasses']] : [])]
    : [['repasses', 'Meu repasse']];
  let tab = store.ui().finTab || tabs[0][0];
  if (!tabs.some((t) => t[0] === tab)) tab = tabs[0][0];

  let body = '', mount = null, lede = '';
  if (full) {
    const fin = await api.resumoFinanceiro();
    lede = `${money0(fin.recebido)} recebidos em ${mesNome(fin.mes)}. ${money0(fin.aReceber)} em aberto, sendo ${money0(fin.vencido)} vencidos.`;
    if (tab === 'cobrancas') ({ body, mount } = await cobrancasTab(fin));
  } else lede = 'Seu repasse do mês, com as regras de cálculo de cada modalidade.';
  if (tab === 'pacotes') body = await pacotesTab(role);
  if (tab === 'recibos') body = await recibosTab();
  if (tab === 'repasses') body = await repassesTab(role);

  return {
    title: 'Financeiro',
    html: html`
      <header class="page-head">
        <div><h1>Financeiro</h1><p class="lede">${lede}</p></div>
        <div class="actions">${can(role, 'financeiro:cobrar') ? html`<button class="btn primary" data-action="nova">${icon('plus')}Nova cobrança</button>` : ''}</div>
      </header>
      <nav class="tabs" role="tablist">${tabs.map(([k, l]) => html`<button role="tab" aria-selected="${tab === k}" data-action="tab" data-v="${k}">${l}</button>`)}</nav>
      ${body}`,
    mount,
    actions: {
      tab: (el) => store.setUi({ finTab: el.dataset.v, finShow: 60 }),
      st: (el) => store.setUi({ finSt: el.dataset.v, finShow: 60 }),
      cat: (el) => store.setUi({ finCat: el.dataset.v, finShow: 60 }),
      more: () => store.setUi({ finShow: (store.ui().finShow || 60) + 60 }),
      q: (el) => { const q = el.value.toLowerCase(); for (const tr of document.querySelectorAll('table.cobs tbody tr')) tr.hidden = !!q && !tr.dataset.s.includes(q); },
      pix: (el) => pixFlow(el.dataset.id),
      recibo: (el) => reciboFlow(el.dataset.id),
      nova: () => novaCobranca(),
      renovar: async (el) => { try { const r = await api.renovarPacote(el.dataset.pid, Number(el.dataset.n)); pixFlow(r.cobranca.id); } catch (e) { apiError(e); } },
      mes: (el) => store.setUi({ repMes: el.dataset.v }),
      fechar: (el) => fecharFlow(el.dataset.mes),
      csv: async (el) => {
        const r = await api.repasses(el.dataset.mes);
        const lines = ['Profissional;CREFITO;Sessões fisio;Avaliações;Valor fisio;Turmas Pilates;Alunos presentes;Valor Pilates;Retido;Total', ...r.itens.map((x) => [x.prof.nome, x.prof.crefito, x.fisioSessoes, x.fisioAvaliacoes, x.fisio.toFixed(2).replace('.', ','), x.pilTurmas, x.pilAlunos, x.pilates.toFixed(2).replace('.', ','), x.retidoValor.toFixed(2).replace('.', ','), x.total.toFixed(2).replace('.', ',')].join(';'))];
        const ok = await copyText(lines.join('\n'));
        toast(ok ? 'Planilha copiada. Cole no Excel ou no Google Planilhas.' : 'Não foi possível copiar.', { type: ok ? 'ok' : 'err' });
      },
    },
  };
}

async function cobrancasTab(fin) {
  const ui = store.ui();
  const st = ui.finSt || 'abertas', cat = ui.finCat || 'todas', show = ui.finShow || 60;
  const all = await api.listCobrancas({ categoria: cat });
  const list = all.filter((c) => st === 'todas' || (st === 'abertas' ? c.st !== 'pago' : c.st === st));
  const n = (s) => all.filter((c) => s === 'todas' || (s === 'abertas' ? c.st !== 'pago' : c.st === s)).length;
  const body = html`
    <section class="kpis">
      <div class="kpi"><span class="k-label">Recebido em ${mesNome(fin.mes)}</span><span class="k-value">${money0(fin.recebido)}</span><div class="meter thin"><i style="width:${(fin.recebido / fin.previsto) * 100}%"></i></div><span class="k-note">${Math.round((fin.recebido / fin.previsto) * 100)}% de ${money0(fin.previsto)} previstos no mês</span></div>
      <div class="kpi"><span class="k-label">Vence hoje</span><span class="k-value">${money0(fin.venceHoje)}</span><span class="k-note">${plural(fin.nHoje, 'cobrança', 'cobranças')}</span></div>
      <div class="kpi"><span class="k-label">Em aberto</span><span class="k-value">${money0(fin.aReceber)}</span><span class="k-note">${plural(fin.nAbertas, 'cobrança', 'cobranças')}</span></div>
      <div class="kpi"><span class="k-label">Vencido</span><span class="k-value delta-down">${money0(fin.vencido)}</span><span class="k-note">${plural(fin.nVencidas, 'cobrança', 'cobranças')}</span></div>
    </section>
    <section class="panel mb-l">
      <div class="panel-head"><h2>Recebimentos por dia em ${mesNome(fin.mes)}</h2><div class="legend small"><span><i class="lg-sw fisio"></i>Fisioterapia e avaliações</span><span><i class="lg-sw pilates"></i>Pilates</span></div></div>
      <div class="fig" id="fig-rec2" style="min-height:200px"><svg role="img"></svg></div>
    </section>
    <div class="toolbar">
      <div class="filters nomb" role="group" aria-label="Situação">${[['abertas', 'Em aberto'], ['vencido', 'Vencidas'], ['pago', 'Pagas'], ['todas', 'Todas']].map(([k, l]) => html`<button class="fchip" data-action="st" data-v="${k}" aria-pressed="${st === k}">${l} <span class="n">${n(k)}</span></button>`)}</div>
      <div class="row"><div class="seg" role="group" aria-label="Modalidade">${[['todas', 'Tudo'], ['fisio', 'Fisioterapia'], ['pilates', 'Pilates']].map(([k, l]) => html`<button data-action="cat" data-v="${k}" aria-pressed="${cat === k}">${l}</button>`)}</div>
      <label class="field"><span class="sr">Buscar</span><input type="search" placeholder="Buscar paciente" data-input="q"></label></div>
    </div>
    <section class="panel flush">
      <div class="scroll"><table class="t stack cobs">
        <thead><tr><th>Paciente</th><th>Descrição</th><th>Vencimento</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead>
        <tbody>${list.slice(0, show).map((c) => html`<tr data-s="${c.paciente.nome.toLowerCase()} ${c.desc.toLowerCase()}">
          <td class="who-cell"><div class="who">${avatar(c.paciente, 'sm')}<div><a class="strong" href="#paciente-${c.pacienteId}">${c.paciente.nome}</a><span>${c.paciente.tel}</span></div></div></td>
          <td data-l="Descrição">${c.desc}</td>
          <td data-l="Vencimento" class="nw">${c.st === 'pago' ? html`<span class="muted">pago ${fmtStamp(c.pagoEm).slice(0, 5)}, ${METODO[c.metodo]}</span>` : relDay(c.venc) === 'hoje' ? html`<b>hoje</b>` : fmtDate(c.venc, 'full')}</td>
          <td data-l="Valor" class="r num strong nw">${money(c.valor)}</td>
          <td data-l="Situação">${cobChip(c.st)}</td>
          <td data-l="">${c.st !== 'pago' ? html`<button class="btn sm" data-action="pix" data-id="${c.id}">${icon('pix')}Cobrar Pix</button>` : c.reciboId ? html`<button class="btn sm ghost" data-action="recibo" data-id="${c.reciboId}">${icon('receipt')}Recibo</button>` : ''}</td>
        </tr>`)}</tbody>
      </table></div>
      ${!list.length ? html`<div class="empty"><b>Nenhuma cobrança neste filtro.</b></div>` : ''}
      ${list.length > show ? html`<div class="pad"><button class="btn ghost" data-action="more">Mostrar mais ${Math.min(60, list.length - show)} de ${list.length - show}</button></div>` : ''}
    </section>`;
  return { body, mount: (root) => receiptsChart(root.querySelector('#fig-rec2'), { porDia: fin.porDia, diaHoje: fin.diaHoje, mesLabel: mesNome(fin.mes) }) };
}

async function pacotesTab(role) {
  const { pacotes, planos } = await api.listPacotes();
  const pend = planos.filter((x) => x.mensalidade && x.mensalidade.st !== 'pago');
  return html`
    <section class="panel flush mb-l">
      <div class="panel-head pad"><h2>Pacotes de fisioterapia</h2><p>${plural(pacotes.filter((k) => k.restantes <= 2).length, 'pacote com 2 sessões ou menos', 'pacotes com 2 sessões ou menos')}</p></div>
      <div class="scroll"><table class="t stack">
        <thead><tr><th>Paciente</th><th>Pacote</th><th>Uso</th><th>Validade</th><th>Pagamento</th><th></th></tr></thead>
        <tbody>${pacotes.map((k) => html`<tr>
          <td class="who-cell"><div class="who">${avatar(k.paciente, 'sm')}<div><a class="strong" href="#paciente-${k.pacienteId}">${k.paciente.nome}</a><span>${tapes(k.paciente.modalidade)}</span></div></div></td>
          <td data-l="Pacote">${k.nome}<span class="block xs muted">${money(k.valor)}</span></td>
          <td data-l="Uso"><div class="pkcell"><span class="xs"><b>${k.restantes}</b> de ${k.total} restantes</span><span class="meter ${k.restantes <= 2 ? 'warn' : 'fisio'} thin"><i style="width:${(k.usadas / k.total) * 100}%"></i></span></div></td>
          <td data-l="Validade" class="nw ${k.venceEm <= 15 ? 'delta-down' : ''}">${fmtDate(k.validade, 'full')}</td>
          <td data-l="Pagamento">${k.cob ? cobChip(api.cobStatus(k.cob)) : ''}</td>
          <td data-l="">${k.restantes <= 2 && can(role, 'financeiro:cobrar') ? html`<button class="btn sm" data-action="renovar" data-pid="${k.pacienteId}" data-n="${k.total}">${icon('repeat')}Renovar</button>` : k.cob && api.cobStatus(k.cob) !== 'pago' ? html`<button class="btn sm" data-action="pix" data-id="${k.cob.id}">${icon('pix')}Cobrar</button>` : ''}</td>
        </tr>`)}</tbody>
      </table></div>
    </section>
    <section class="panel flush">
      <div class="panel-head pad"><h2>Planos de Pilates</h2><p>${plural(planos.length, 'aluno', 'alunos')}, ${plural(pend.length, 'mensalidade em aberto', 'mensalidades em aberto')} em ${mesNome(ref.meta().mesAtual)}</p></div>
      <div class="scroll"><table class="t stack">
        <thead><tr><th>Aluno</th><th>Plano</th><th class="r">Mensalidade</th><th>Vencimento</th><th>Situação</th><th>Créditos</th><th></th></tr></thead>
        <tbody>${planos.map((x) => html`<tr>
          <td class="who-cell"><div class="who">${avatar(x.p, 'sm')}<div><a class="strong" href="#paciente-${x.p.id}">${x.p.nome}</a><span>${x.p.modalidade === 'hibrido' ? 'Híbrido, 10% de desconto' : ''}</span></div></div></td>
          <td data-l="Plano">${x.plano.freq}x por semana</td>
          <td data-l="Mensalidade" class="r num nw">${x.mensalidade ? money(x.mensalidade.valor) : ''}</td>
          <td data-l="Vencimento" class="nw">dia ${x.plano.venc}</td>
          <td data-l="Situação">${x.mensalidade ? cobChip(x.mensalidade.st) : ''}</td>
          <td data-l="Créditos">${x.creditos ? html`<span class="chip pilates">${x.creditos}</span>` : html`<span class="faint">0</span>`}</td>
          <td data-l="">${x.mensalidade && x.mensalidade.st !== 'pago' ? html`<button class="btn sm" data-action="pix" data-id="${x.mensalidade.id}">${icon('pix')}Cobrar</button>` : ''}</td>
        </tr>`)}</tbody>
      </table></div>
    </section>`;
}

async function recibosTab() {
  const list = await api.listRecibos();
  const show = store.ui().finShow || 60;
  return html`<section class="panel flush">
    <div class="panel-head pad"><h2>Recibos emitidos</h2><p>Gerados automaticamente quando o pagamento é confirmado</p></div>
    <div class="scroll"><table class="t stack">
      <thead><tr><th>Número</th><th>Paciente</th><th>Referente a</th><th>Pago em</th><th class="r">Valor</th><th></th></tr></thead>
      <tbody>${list.slice(0, show).map((r) => html`<tr>
        <td class="who-cell num"><b>${r.numero}</b></td>
        <td data-l="Paciente">${r.paciente.nome}</td>
        <td data-l="Referente a">${r.desc}</td>
        <td data-l="Pago em" class="nw">${fmtStamp(r.emitidoEm).slice(0, 10)}, ${METODO[r.metodo] || 'Pix'}</td>
        <td data-l="Valor" class="r num strong nw">${money(r.valor)}</td>
        <td data-l=""><button class="btn sm ghost" data-action="recibo" data-id="${r.id}">${icon('receipt')}Ver</button></td>
      </tr>`)}</tbody>
    </table></div>
    ${list.length > show ? html`<div class="pad"><button class="btn ghost" data-action="more">Mostrar mais</button></div>` : ''}
  </section>`;
}

async function repassesTab(role) {
  const meta = ref.meta();
  const mes = store.ui().repMes || meta.mesAnt;
  const r = await api.repasses(mes);
  const gestor = can(role, 'financeiro:repasses');
  const R = r.regras;
  const retidas = r.itens.reduce((s, x) => s + x.retidas, 0);
  return html`
    <div class="toolbar">
      <div class="seg" role="group" aria-label="Período">${[[meta.mesAnt, cap(mesNome(meta.mesAnt))], [meta.mesAtual, `${cap(mesNome(meta.mesAtual))}, parcial`]].map(([k, l]) => html`<button data-action="mes" data-v="${k}" aria-pressed="${mes === k}">${l}</button>`)}</div>
      <div class="row">${r.status === 'fechado' ? html`<span class="chip ok">${icon('checkCircle')}Fechado em ${fmtStamp(r.fechadoEm).slice(0, 10)} por ${r.por}</span>` : r.status === 'aberto' ? html`<span class="chip line">Mês em andamento</span>` : html`<span class="chip warn">${icon('clock')}Aguardando fechamento</span>`}</div>
    </div>
    <div class="rules">
      <div class="rule fisio"><span class="tape fisio">Fisioterapia</span><p><b>${Math.round(R.fisio.sessao * 100)}% da sessão</b> (referência ${money(ref.precos.sessaoFisio)}) e <b>${Math.round(R.fisio.avaliacao * 100)}% da avaliação</b> (${money(ref.precos.avaliacao)}). Só contam atendimentos com evolução assinada.</p></div>
      <div class="rule pilates"><span class="tape pilates">Pilates</span><p><b>${money(R.pilates.porTurma)} por turma</b> ministrada e <b>${money(R.pilates.porAluno)} por aluno presente</b>, reposições incluídas.</p></div>
    </div>
    <section class="panel flush">
      <div class="scroll"><table class="t rep">
        <thead><tr><th>Profissional</th><th class="r">Sessões</th><th class="r">Avaliações</th><th class="r">Fisio</th><th class="r">Turmas</th><th class="r">Alunos</th><th class="r">Pilates</th><th class="r">Retido</th><th class="r">Total</th></tr></thead>
        <tbody>${r.itens.map((x) => html`<tr>
          <td><b>${x.prof.nome}</b><span class="block xs muted">${x.prof.crefito}</span></td>
          <td class="r num">${x.fisioSessoes}</td><td class="r num">${x.fisioAvaliacoes}</td><td class="r num nw">${money(x.fisio)}</td>
          <td class="r num">${x.pilTurmas}</td><td class="r num">${x.pilAlunos}</td><td class="r num nw">${money(x.pilates)}</td>
          <td class="r num nw ${x.retidas ? 'delta-down' : 'faint'}">${x.retidas ? html`${money(x.retidoValor)}<span class="block xs">${plural(x.retidas, 'sem assinatura', 'sem assinatura')}</span>` : '-'}</td>
          <td class="r num nw strong">${money(x.total)}</td>
        </tr>`)}</tbody>
        ${r.itens.length > 1 ? html`<tfoot><tr><td><b>Total</b></td><td class="r num">${r.itens.reduce((s, x) => s + x.fisioSessoes, 0)}</td><td class="r num">${r.itens.reduce((s, x) => s + x.fisioAvaliacoes, 0)}</td><td class="r num nw">${money(r.itens.reduce((s, x) => s + x.fisio, 0))}</td><td class="r num">${r.itens.reduce((s, x) => s + x.pilTurmas, 0)}</td><td class="r num">${r.itens.reduce((s, x) => s + x.pilAlunos, 0)}</td><td class="r num nw">${money(r.itens.reduce((s, x) => s + x.pilates, 0))}</td><td class="r num nw">${money(r.itens.reduce((s, x) => s + x.retidoValor, 0))}</td><td class="r num nw strong">${money(r.total)}</td></tr></tfoot>` : ''}
      </table></div>
    </section>
    ${retidas ? html`<p class="small muted mt">${plural(retidas, 'sessão está retida', 'sessões estão retidas')} até o profissional assinar a evolução. O valor entra no repasse do mês em que for assinada.</p>` : ''}
    <div class="row mt">
      <button class="btn" data-action="csv" data-mes="${mes}">${icon('copy')}Copiar planilha</button>
      ${gestor && r.status === 'aguardando' ? html`<button class="btn primary" data-action="fechar" data-mes="${mes}">${icon('check')}Fechar repasse de ${mesNome(mes)}</button>` : ''}
    </div>`;
}

function fecharFlow(mes) {
  openOverlay({
    title: `Fechar repasse de ${mesNome(mes)}`, sub: 'Depois de fechado, os valores ficam travados e seguem para pagamento. Sessões retidas entram no mês em que forem assinadas.',
    body: html`<label class="check"><input type="checkbox" id="ck-fech"><span>Conferi as sessões, as turmas e as retenções de cada profissional.</span></label>`,
    foot: html`<button class="btn" data-close>Cancelar</button><button class="btn primary" data-action="ok">${icon('check')}Fechar repasse</button>`,
    actions: {
      ok: async () => {
        if (!document.getElementById('ck-fech').checked) { toast('Confirme a conferência para fechar.', { type: 'err' }); return; }
        try { await api.fecharRepasse(mes); closeOverlay(); toast(`Repasse de ${mesNome(mes)} fechado.`); } catch (e) { apiError(e); }
      },
    },
  });
}

function novaCobranca() {
  const pacs = store.db().pacientes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const P = ref.precos;
  const presets = [
    ['Fisioterapia, 10 sessões', 'fisio', P.pacote[10]], ['Fisioterapia, 20 sessões', 'fisio', P.pacote[20]], ['Avaliação fisioterapêutica', 'avaliacao', P.avaliacao],
    ['Sessão avulsa de fisioterapia', 'fisio', 170], ['Aula avulsa de Pilates', 'pilates', P.aulaAvulsa], ['Mensalidade Pilates 1x por semana', 'pilates', P.pilates[1]],
    ['Mensalidade Pilates 2x por semana', 'pilates', P.pilates[2]], ['Mensalidade Pilates 3x por semana', 'pilates', P.pilates[3]],
  ];
  openOverlay({
    title: 'Nova cobrança', sub: 'Gera um Pix Copia e Cola para enviar ao paciente.',
    body: html`<form id="fcob" class="form-grid" data-submit="ok">
      <label class="field full"><span>Paciente</span><select name="pacienteId" required><option value="">Escolha</option>${pacs.map((p) => html`<option value="${p.id}">${p.nome}</option>`)}</select></label>
      <label class="field full"><span>Referente a</span><select name="preset" data-change="preset">${presets.map(([d], i) => html`<option value="${i}">${d}</option>`)}</select></label>
      <label class="field"><span>Valor (R$)</span><input name="valor" inputmode="decimal" value="${String(presets[0][2]).replace('.', ',')}" required></label>
      <label class="field"><span>Vencimento</span><input type="date" name="venc" value="${TODAY}" min="${TODAY}"></label>
    </form>`,
    foot: html`<button class="btn" data-close>Cancelar</button><button class="btn primary" data-action="ok">${icon('pix')}Gerar Pix</button>`,
    actions: {
      preset: (el) => { document.querySelector('#fcob [name=valor]').value = String(presets[Number(el.value)][2]).replace('.', ','); },
      ok: async () => {
        const f = formData(document.getElementById('fcob'));
        const pr = presets[Number(f.preset)];
        try { const c = await api.criarCobranca({ pacienteId: f.pacienteId, desc: pr[0], categoria: pr[1], valor: f.valor, venc: f.venc }); closeOverlay(); pixFlow(c.id); } catch (e) { apiError(e); }
      },
    },
  });
}
