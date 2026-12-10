// Fluxos usados em várias telas: gavetas de agendamento e de turma, desmarcação,
// encaixe de reposição, cobrança Pix, recibo, assinatura e adendo.
import { html, raw, esc, copyText, download, formData, FRAMED } from '../core/dom.js';
import { can } from '../core/rbac.js';
import * as store from '../core/store.js';
import * as api from '../api/client.js';
import { ref } from '../api/client.js';
import { TODAY, fmtDate, relDay, money, extenso, fmtStamp, untilLabel, minutesUntil, plural, diffDays, firstName, cap } from '../core/format.js';
import { qrSvg } from '../core/pix.js';
import { icon } from './icons.js';
import { statusChip, tapes, avatar, alertList, cobChip, METODO } from './labels.js';
import { openOverlay, updateOverlay, closeOverlay, toast, apiError } from './overlay.js';

const role = () => store.role();
export const waLink = (tel, msg) => `https://wa.me/55${tel.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;

/* ============ Agendamento de Fisioterapia ============ */
export function openAppt(id) {
  const draw = () => {
    const a = store.db().agendamentos.find((x) => x.id === id);
    const p = ref.paciente(a.pacienteId), prof = ref.prof(a.profId);
    const pk = store.db().pacotes.filter((k) => k.pacienteId === p.id).sort((x, y) => y.inicio.localeCompare(x.inicio))[0];
    const ev = store.db().evolucoes.find((e) => e.ref === a.id);
    const abertas = store.db().cobrancas.filter((c) => c.pacienteId === p.id && c.status !== 'pago');
    const r = { kind: 'fisio', id: a.id };
    const ativo = !['desmarcado', 'faltou', 'realizado'].includes(a.status);
    const futuro = minutesUntil(a.data, a.hora) > -50;
    const clin = can(role(), 'prontuario:ler');
    const body = html`
      <div class="dr-head">
        ${avatar(p, 'lg')}
        <div class="grow"><h2>${p.nome}</h2><p class="muted">${a.tipo === 'avaliacao' ? 'Avaliação fisioterapêutica' : 'Sessão de fisioterapia'}</p></div>
      </div>
      <div class="dr-when"><b class="nw">${a.hora}</b><span>${cap(relDay(a.data))}, ${fmtDate(a.data, 'dow')}<br>${ref.sala(a.sala).nome} com ${prof.nome}</span>${statusChip(a.status)}</div>
      ${alertList(api.alertasVisiveis(p))}
      ${p.condicao && clin ? html`<p class="small"><b>Diagnóstico:</b> ${p.condicao.desc} <span class="faint">(CID ${p.condicao.cid})</span></p>` : ''}
      ${pk ? html`<div class="pk"><div class="row between"><span class="small strong">${pk.nome}</span><span class="small">${pk.total - pk.usadas} de ${pk.total} restantes</span></div><div class="meter fisio"><i style="width:${(pk.usadas / pk.total) * 100}%"></i></div></div>` : ''}
      ${a.checkinEm && ['chegou', 'em_atendimento'].includes(a.status) ? html`<p class="small muted">${icon('login')} Check-in às ${fmtStamp(a.checkinEm).slice(11)}</p>` : ''}
      ${ev && clin ? html`<p class="small">${ev.status === 'assinada' ? html`${icon('shield')} Evolução assinada por ${ev.assinatura.por}` : html`${icon('pen')} Evolução em rascunho, falta assinar`}</p>` : ''}
      ${abertas.length && can(role(), 'financeiro:cobrar') ? html`<div class="lockline">${icon('wallet')}<span class="grow">${plural(abertas.length, 'cobrança em aberto', 'cobranças em aberto')}, ${money(abertas.reduce((s, c) => s + c.valor, 0))}</span><button class="btn sm" data-action="cobrar" data-id="${abertas[0].id}">Cobrar Pix</button></div>` : ''}
      <div class="dr-actions">
        ${ativo && futuro && ['agendado', 'confirmado'].includes(a.status) && can(role(), 'agenda:operar') ? html`<button class="btn ok lg" data-action="checkin">${icon('login')}Fazer check-in</button>` : ''}
        ${a.status === 'agendado' && can(role(), 'agenda:operar') ? html`<button class="btn" data-action="confirmar">${icon('check')}Confirmar presença</button>` : ''}
        ${clin && ['chegou', 'confirmado', 'agendado', 'em_atendimento'].includes(a.status) && a.data === TODAY ? html`<a class="btn primary lg" href="#atendimento-${a.id}" data-close>${icon('clipboard')}${a.status === 'em_atendimento' ? 'Abrir prontuário' : 'Iniciar atendimento'}</a>` : ''}
        ${clin && a.status === 'realizado' ? html`<a class="btn" href="#atendimento-${a.id}" data-close>${icon('file')}Ver registro</a>` : ''}
        <a class="btn" href="#paciente-${p.id}" data-close>${icon('user')}Ficha do paciente</a>
        <a class="btn" href="${waLink(p.tel, `Olá, ${firstName(p.nome)}! Aqui é da Arco.`)}" target="_blank" rel="noopener">${icon('chat')}WhatsApp</a>
        ${ativo && futuro && can(role(), 'agenda:operar') ? html`<button class="btn danger" data-action="desmarcar">${icon('undo')}Desmarcar</button>` : ''}
        ${ativo && !futuro && can(role(), 'agenda:operar') && a.status !== 'em_atendimento' ? html`<button class="btn danger" data-action="falta">${icon('x')}Registrar falta</button>` : ''}
      </div>`;
    return { body, r };
  };
  const first = draw();
  openOverlay({
    kind: 'drawer', label: 'Detalhes do agendamento', body: first.body,
    actions: {
      checkin: async () => { try { await api.checkIn(first.r); toast(`Check-in feito. ${ref.prof(store.db().agendamentos.find((x) => x.id === id).profId).nome.split(' ')[0]} foi avisada.`); updateOverlay({ body: draw().body }); } catch (e) { apiError(e); } },
      confirmar: async () => { try { await api.confirmar(first.r); toast('Presença confirmada.'); updateOverlay({ body: draw().body }); } catch (e) { apiError(e); } },
      falta: async () => { try { await api.marcarFalta(first.r); toast('Falta registrada. A sessão foi descontada do pacote.'); updateOverlay({ body: draw().body }); } catch (e) { apiError(e); } },
      desmarcar: () => desmarcarFlow(first.r),
      cobrar: (el) => pixFlow(el.dataset.id),
    },
  });
}

/* ============ Turma de Pilates ============ */
export function openAula(aulaId) {
  const draw = () => {
    const k = store.db().aulas.find((x) => x.id === aulaId);
    const lista = api.aulaComAparelhos(k);
    const ativos = lista.filter((x) => x.status !== 'desmarcado');
    const desm = lista.filter((x) => x.status === 'desmarcado');
    const livres = k.cap - ativos.length;
    const futuro = minutesUntil(k.data, k.hora) > -55;
    const op = can(role(), 'agenda:operar');
    const clin = can(role(), 'prontuario:ler');
    const seats = [...ativos, ...Array.from({ length: Math.max(0, livres) }, (_, i) => ({ vaga: true, aparelho: ref.aparelhos[ativos.length + i] || 'Solo' }))];
    const body = html`
      <div class="dr-head pil">
        <div class="seatsbig" aria-hidden="true">${seats.map((s) => html`<i class="${s.vaga ? 'free' : ''}"></i>`)}</div>
        <div class="grow"><h2>${k.nome}, ${k.hora}</h2><p class="muted">${cap(relDay(k.data))}, ${fmtDate(k.data, 'dow')}. Estúdio com ${ref.prof(k.instrutorId).nome}</p></div>
      </div>
      <p class="small"><b>${ativos.length} de ${k.cap}</b> aparelhos ocupados${livres > 0 ? html`, <b class="pil-ink">${plural(livres, 'vaga livre', 'vagas livres')}</b>` : ', turma cheia'}.</p>
      <ul class="seats">
        ${seats.map((s) => s.vaga ? html`
          <li class="seat free"><span class="ap">${s.aparelho}</span><span class="grow muted">Vaga livre</span>${op && futuro ? html`<button class="btn sm pilates" data-action="encaixar">${icon('plus')}Encaixar</button>` : ''}</li>` : html`
          <li class="seat">
            <span class="ap">${s.aparelho}</span>
            <span class="grow"><a href="#paciente-${s.pacienteId}" data-close class="strong">${s.paciente.nome}</a>
              <span class="xs muted">${s.tipo === 'reposicao' ? 'Reposição' : s.tipo === 'avulsa' ? 'Aula avulsa' : 'Horário fixo'}${s.paciente.modalidade === 'hibrido' ? ', também faz fisioterapia' : ''}</span>
              ${clin ? alertList(api.alertasVisiveis(s.paciente), { compact: true }) : (api.alertasVisiveis(s.paciente).length ? html`<span class="xs faint">${icon('lock')} alerta clínico registrado</span>` : '')}
            </span>
            <span class="seat-act">
              ${statusChip(s.status, 'pilates')}
              ${op && futuro && ['agendado', 'confirmado'].includes(s.status) ? html`<button class="btn sm ok" data-action="checkin" data-pid="${s.pacienteId}">Check-in</button>` : ''}
              ${op && futuro && ['agendado', 'confirmado', 'chegou'].includes(s.status) ? html`<button class="btn sm ghost" data-action="desmarcar" data-pid="${s.pacienteId}" aria-label="Desmarcar ${s.paciente.nome}">${icon('undo')}</button>` : ''}
            </span>
          </li>`)}
      </ul>
      ${desm.length ? html`<h3 class="mt">Desmarcaram</h3><ul class="list">${desm.map((s) => {
        const c = s.creditoId ? store.db().creditos.find((x) => x.id === s.creditoId) : null;
        return html`<li><span class="grow"><b class="strike-soft">${s.paciente.nome}</b><span>${c ? `Crédito de reposição gerado, vale até ${fmtDate(c.validade, 'short')}` : s.foraDoPrazo ? 'Fora do prazo, sem crédito' : 'Desmarcado'}</span></span></li>`;
      })}</ul>` : ''}
      <div class="dr-actions">
        ${clin && k.data === TODAY && k.instrutorId === store.db().usuarios.profissional.id ? html`<a class="btn primary lg" href="#atendimento-${k.id}" data-close>${icon('clipboard')}Registrar aula</a>` : ''}
      </div>`;
    return body;
  };
  openOverlay({
    kind: 'drawer', label: 'Turma de Pilates', body: draw(),
    actions: {
      checkin: async (el) => { try { await api.checkIn({ kind: 'pilates', id: aulaId, pacienteId: el.dataset.pid }); toast('Check-in feito.'); updateOverlay({ body: draw() }); } catch (e) { apiError(e); } },
      desmarcar: (el) => desmarcarFlow({ kind: 'pilates', id: aulaId, pacienteId: el.dataset.pid }),
      encaixar: () => encaixeFlow(aulaId),
    },
  });
}

/* ============ Desmarcação (libera vaga + crédito) ============ */
export function desmarcarFlow(r, { onDone } = {}) {
  const pol = api.politicaDesmarcacao(r);
  const isPil = r.kind === 'pilates';
  const pid = r.pacienteId || store.db().agendamentos.find((a) => a.id === r.id)?.pacienteId;
  const p = ref.paciente(pid);
  const src = isPil ? store.db().aulas.find((x) => x.id === r.id) : store.db().agendamentos.find((x) => x.id === r.id);
  const staff = role() !== 'paciente';
  const body = html`
    <div class="policy ${pol.noPrazo ? 'ok' : 'warn'}">
      ${icon(pol.noPrazo ? 'checkCircle' : 'alert', 'lg')}
      <div>
        <b>${isPil ? `Aula de Pilates ${relDay(src.data)} às ${src.hora}` : `Sessão de fisioterapia ${relDay(src.data)} às ${src.hora}`}</b>
        <p>Faltam ${untilLabel(pol.mins).replace('em ', '')}. ${isPil
          ? (pol.noPrazo ? `Dentro do prazo de ${pol.limiteH} horas: a vaga é liberada e ${staff ? `${firstName(p.nome)} recebe` : 'você recebe'} 1 crédito de reposição válido por 30 dias.` : `Fora do prazo de ${pol.limiteH} horas: a vaga é liberada, sem crédito de reposição.`)
          : (pol.noPrazo ? `Com mais de ${pol.limiteH} horas de antecedência a sessão não é descontada do pacote.` : `Com menos de ${pol.limiteH} horas, a sessão é descontada do pacote.`)}</p>
      </div>
    </div>
    <form id="fdesm" class="stack-m" data-submit="ok">
      <label class="field"><span>Motivo</span>
        <select name="motivo"><option>Compromisso de trabalho</option><option>Saúde</option><option>Viagem</option><option>Imprevisto pessoal</option><option>Outro</option></select>
      </label>
      ${staff && isPil && !pol.noPrazo ? html`<label class="check"><input type="checkbox" name="cortesia"><span>Gerar crédito mesmo assim, como cortesia (fica registrado quem autorizou)</span></label>` : ''}
    </form>`;
  openOverlay({
    title: staff ? `Desmarcar ${p.nome}` : 'Desmarcar horário', body,
    foot: html`<button class="btn" data-close>Manter horário</button><button class="btn danger" data-action="ok">${isPil && pol.noPrazo ? 'Desmarcar e gerar crédito' : 'Desmarcar'}</button>`,
    actions: {
      ok: async () => {
        const f = formData(document.getElementById('fdesm'));
        try {
          const res = await api.desmarcar(r, { motivo: f.motivo, cortesia: !!f.cortesia });
          closeOverlay();
          if (res.credito) {
            toast(staff ? `Vaga liberada. ${firstName(p.nome)} ganhou 1 crédito de reposição até ${fmtDate(res.credito.validade, 'short')}.` : `Horário desmarcado. Você ganhou 1 crédito de reposição até ${fmtDate(res.credito.validade, 'short')}.`, staff && isPil ? { action: { label: 'Encaixar alguém', run: () => encaixeFlow(r.id) } } : {});
          } else toast(isPil ? 'Vaga liberada.' : 'Sessão desmarcada.', staff && isPil ? { action: { label: 'Encaixar alguém', run: () => encaixeFlow(r.id) } } : {});
          onDone?.(res);
        } catch (e) { apiError(e); }
      },
    },
  });
}

/* ============ Encaixe de reposição numa vaga ============ */
export async function encaixeFlow(aulaId) {
  const k = store.db().aulas.find((x) => x.id === aulaId);
  let lista;
  try { lista = await api.pacientesComCredito(); } catch (e) { apiError(e); return; }
  lista = lista.filter((x) => !k.participantes.some((y) => y.pacienteId === x.p.id && y.status !== 'desmarcado'));
  const outros = store.db().pacientes.filter((p) => p.plano && !lista.some((x) => x.p.id === p.id) && !k.participantes.some((y) => y.pacienteId === p.id && y.status !== 'desmarcado'));
  const sug = lista[0];
  const render = (q = '') => {
    const nq = q.toLowerCase();
    const l = lista.filter((x) => !nq || x.p.nome.toLowerCase().includes(nq));
    const o = nq ? outros.filter((p) => p.nome.toLowerCase().includes(nq)).slice(0, 5) : [];
    return html`
      ${sug && !nq ? html`<div class="suggest">${icon('sparkle')}<span><b>Sugestão:</b> ${sug.p.nome} tem crédito que vence ${diffDays(TODAY, sug.creditos[0].validade) === 0 ? 'hoje' : `em ${plural(diffDays(TODAY, sug.creditos[0].validade), 'dia', 'dias')}`}.</span></div>` : ''}
      <ul class="list">${l.map((x) => html`<li>${avatar(x.p, 'sm')}<span class="grow"><b>${x.p.nome}</b><span>${plural(x.creditos.length, 'crédito', 'créditos')}, o primeiro vence em ${fmtDate(x.creditos[0].validade, 'short')}</span></span><button class="btn sm pilates" data-action="pick" data-pid="${x.p.id}">Encaixar</button></li>`)}
      ${!l.length ? html`<li class="muted small">Ninguém com crédito encontrado${nq ? ` para “${q}”` : ''}.</li>` : ''}</ul>
      ${o.length ? html`<h3 class="mt">Sem crédito (aula avulsa, R$ 85)</h3><ul class="list">${o.map((p) => html`<li>${avatar(p, 'sm')}<span class="grow"><b>${p.nome}</b><span>Será gerada cobrança avulsa</span></span><button class="btn sm" data-action="pick" data-pid="${p.id}" data-avulsa="1">Encaixar avulso</button></li>`)}</ul>` : ''}`;
  };
  openOverlay({
    title: `Encaixar na turma das ${k.hora}`, sub: `${cap(relDay(k.data))}, ${fmtDate(k.data, 'dow')}. ${plural(api.vagas(k), 'vaga livre', 'vagas livres')}.`,
    body: html`<label class="field"><span class="sr">Buscar aluno</span><input type="search" placeholder="Buscar aluno pelo nome" data-input="q" autocomplete="off"></label><div id="enc-list" class="mt">${render()}</div>`,
    actions: {
      q: (el) => { document.getElementById('enc-list').innerHTML = String(render(el.value)); },
      pick: async (el) => {
        try {
          const avulsa = !!el.dataset.avulsa;
          const res = await api.reporAula(aulaId, el.dataset.pid, { avulsa });
          if (avulsa) await api.criarCobranca({ pacienteId: el.dataset.pid, desc: `Aula avulsa de Pilates ${fmtDate(k.data, 'short')} ${k.hora}`, categoria: 'pilates', valor: '85', venc: k.data });
          closeOverlay();
          const p = ref.paciente(el.dataset.pid);
          toast(`Encaixe feito: ${firstName(p.nome)} às ${k.hora}${res.credito ? ', 1 crédito usado' : ', aula avulsa'}.`, { action: { label: 'Avisar no WhatsApp', href: waLink(p.tel, `Olá, ${firstName(p.nome)}! Sua reposição de Pilates está marcada para ${relDay(k.data)}, às ${k.hora}. Até lá!`) }, ms: 7000 });
        } catch (e) { apiError(e); }
      },
    },
  });
}

/* ============ Cobrança Pix ============ */
export async function pixFlow(cobId, { onPaid } = {}) {
  let data;
  try { data = await api.pixDaCobranca(cobId); } catch (e) { apiError(e); return; }
  const c = data.cobranca, p = c.paciente;
  const staff = role() !== 'paciente';
  const msg = `Olá, ${firstName(p.nome)}! Segue o Pix da Arco para ${c.desc.toLowerCase()} (${money(c.valor)}). Copie o código abaixo e cole no app do seu banco, em Pix Copia e Cola:\n\n${data.payload}`;
  const paidView = (res) => html`
    <div class="paid">
      <div class="paid-ico">${icon('check', 'lg')}</div>
      <h2>Pagamento confirmado</h2>
      <p class="muted">${money(res.cobranca.valor)} recebido via ${METODO[res.cobranca.metodo]} às ${fmtStamp(res.cobranca.pagoEm).slice(11)}. Recibo nº ${res.recibo.numero} emitido.</p>
    </div>`;
  const valor = () => html`<div><span class="small muted">Valor</span><div class="pixval">${money(c.valor)}</div><span class="small ${c.st === 'vencido' ? 'delta-down' : 'muted'}">${c.st === 'vencido' ? `Venceu em ${fmtDate(c.venc, 'full')}` : `Vence ${relDay(c.venc) === 'hoje' ? 'hoje' : `em ${fmtDate(c.venc, 'full')}`}`}</span></div>`;
  const recebedor = () => html`<p class="xs muted">Recebedor: ${data.chave.nome}, chave ${data.chave.tipo} ${store.db().clinica.cnpj}. Identificador ${c.txid}.</p>`;
  const pay = async (metodo) => {
    try {
      const res = await api.registrarPagamento(cobId, metodo);
      updateOverlay({ body: paidView(res), foot: html`<button class="btn" data-close>Fechar</button><button class="btn primary" data-action="recibo" data-id="${res.recibo.id}">${icon('receipt')}Ver recibo</button>` });
      onPaid?.(res);
    } catch (e) { apiError(e); }
  };
  openOverlay({
    title: staff ? `Cobrar ${p.nome}` : 'Pagar com Pix', sub: c.desc, wide: staff,
    body: staff ? html`
      <div class="pixbox">
        <div class="qr">${raw(qrSvg(data.payload, 208))}<span class="xs muted">Aponte a câmera do app do banco</span></div>
        <div class="stack-m">
          ${valor()}
          <label class="field"><span>Pix Copia e Cola</span><textarea class="code" readonly rows="4" id="pixcode">${data.payload}</textarea></label>
          <div class="row">
            <button class="btn primary" data-action="copy" autofocus>${icon('copy')}Copiar código</button>
            <a class="btn" href="${waLink(p.tel, msg)}" target="_blank" rel="noopener">${icon('chat')}Enviar no WhatsApp</a>
          </div>
          ${recebedor()}
        </div>
      </div>` : html`
      <div class="stack-m">
        ${valor()}
        <p class="small">Copie o código, abra o app do seu banco e escolha <b>Pix Copia e Cola</b>.</p>
        <button class="btn primary lg block" data-action="copy" autofocus>${icon('copy')}Copiar código Pix</button>
        <label class="field"><span class="sr">Código Pix Copia e Cola</span><textarea class="code" readonly rows="3" id="pixcode">${data.payload}</textarea></label>
        <details class="qrmore"><summary>Pagar com QR Code em outro aparelho</summary><div class="qr">${raw(qrSvg(data.payload, 184))}</div></details>
        ${recebedor()}
      </div>`,
    foot: staff
      ? html`<button class="btn ghost" data-action="manual" data-m="dinheiro">${icon('cash')}Recebi em dinheiro</button><button class="btn ghost" data-action="manual" data-m="cartao">${icon('card')}Recebi no cartão</button><button class="btn ok" data-action="webhook" title="Em produção, a confirmação chega sozinha pelo banco">${icon('pix')}Simular confirmação do banco</button>`
      : html`<button class="btn ok block" data-action="webhook">${icon('check')}Já paguei</button>`,
    actions: {
      copy: async () => { const ok = await copyText(data.payload); toast(ok ? 'Código Pix copiado.' : 'Selecione o código e copie manualmente.', { type: ok ? 'ok' : 'err' }); },
      manual: (el) => pay(el.dataset.m),
      webhook: () => {
        if (!staff) updateOverlay({ body: html`<div class="paid"><div class="paid-ico wait">${icon('clock', 'lg')}</div><h2>Aguardando o banco</h2><p class="muted">A confirmação costuma levar poucos segundos.</p></div>`, foot: '' });
        setTimeout(() => pay('pix-webhook'), staff ? 0 : 1400);
      },
      recibo: (el) => reciboFlow(el.dataset.id),
    },
  });
}

/* ============ Recibo ============ */
export function reciboText(r) {
  const c = r.clinica;
  return `RECIBO Nº ${r.numero}\n\nRecebi de ${r.paciente.nome}, CPF ${r.paciente.cpf}, a importância de ${money(r.valor)} (${extenso(r.valor)}), referente a ${r.desc.toLowerCase()}, paga via ${METODO[r.metodo] || 'Pix'} em ${fmtStamp(r.emitidoEm)}.\n\n${c.razao}\nCNPJ ${c.cnpj}\n${c.endereco}\nResponsável técnica: ${c.responsavelTecnico}`;
}
export async function reciboFlow(id) {
  let r;
  try { r = await api.getRecibo(id); } catch (e) { apiError(e); return; }
  const c = r.clinica;
  const paper = html`
    <article class="receipt" aria-label="Recibo ${r.numero}">
      <header><div><b>${c.razao}</b><span>CNPJ ${c.cnpj}</span><span>${c.endereco}</span></div><div class="rnum"><span>Recibo nº</span><b>${r.numero}</b></div></header>
      <div class="ramount">${money(r.valor)}</div>
      <p>Recebi de <b>${r.paciente.nome}</b>, CPF ${r.paciente.cpf}, a importância de <b>${money(r.valor)}</b> (${extenso(r.valor)}), referente a ${r.desc.toLowerCase()}, paga via ${METODO[r.metodo] || 'Pix'} em ${fmtStamp(r.emitidoEm)}.</p>
      <footer><div class="sigline"></div><span>${c.razao}</span><span class="xs">Responsável técnica: ${c.responsavelTecnico}</span></footer>
    </article>`;
  const docHtml = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo ${esc(r.numero)}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#1c1a33}h1{font-size:22px}.v{font-size:32px;font-weight:800}</style></head><body><h1>Recibo nº ${esc(r.numero)}</h1><p><b>${esc(c.razao)}</b><br>CNPJ ${esc(c.cnpj)}<br>${esc(c.endereco)}</p><p class="v">${esc(money(r.valor))}</p><p>Recebi de <b>${esc(r.paciente.nome)}</b>, CPF ${esc(r.paciente.cpf)}, a importância de ${esc(money(r.valor))} (${esc(extenso(r.valor))}), referente a ${esc(r.desc.toLowerCase())}, paga via ${esc(METODO[r.metodo] || 'Pix')} em ${esc(fmtStamp(r.emitidoEm))}.</p><p style="margin-top:60px;border-top:1px solid #999;padding-top:6px;width:280px">${esc(c.razao)}<br><small>Responsável técnica: ${esc(c.responsavelTecnico)}</small></p></body></html>`;
  openOverlay({
    title: `Recibo nº ${r.numero}`, body: paper,
    foot: html`<button class="btn${FRAMED ? ' primary' : ''}" data-action="copy">${icon('copy')}Copiar texto</button>${role() !== 'paciente' ? html`<a class="btn" href="${waLink(r.paciente.tel, reciboText(r))}" target="_blank" rel="noopener">${icon('chat')}Enviar no WhatsApp</a>` : ''}${FRAMED ? '' : html`<button class="btn primary" data-action="dl">${icon('download')}Baixar recibo</button>`}`,
    actions: {
      copy: async () => { const ok = await copyText(reciboText(r)); toast(ok ? 'Texto do recibo copiado.' : 'Não foi possível copiar.', { type: ok ? 'ok' : 'err' }); },
      dl: () => { download(`recibo-${r.numero.replace('/', '-')}.html`, docHtml); toast('Download do recibo iniciado. Se nada aparecer, use Copiar texto.'); },
    },
  });
}

/* ============ Assinatura e adendo ============ */
export function signFlow({ titulo, resumo, onSign }) {
  const prof = ref.prof(store.db().usuarios.profissional.id);
  openOverlay({
    title: titulo || 'Assinar evolução',
    body: html`
      <div class="signcard">
        ${icon('shield', 'lg')}
        <div><b>${prof.nome}</b><span>${prof.crefito}</span></div>
      </div>
      ${resumo ? html`<p class="small muted mt">${resumo}</p>` : ''}
      <form id="fsign" class="stack-m mt" data-submit="ok">
        <label class="field"><span>PIN de assinatura <span class="hint">No protótipo, use 1234</span></span><input name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required autofocus></label>
        <label class="check"><input type="checkbox" name="ciente" required><span>Revisei o registro. Depois de assinado, ele fica bloqueado com data, hora e código de verificação; correções só por adendo.</span></label>
      </form>`,
    foot: html`<button class="btn" data-close>Voltar</button><button class="btn primary" data-action="ok">${icon('pen')}Assinar</button>`,
    actions: {
      ok: async () => {
        const f = formData(document.getElementById('fsign'));
        if (!f.ciente) { toast('Marque a confirmação de revisão para assinar.', { type: 'err' }); return; }
        try { await onSign(f.pin); closeOverlay(); } catch (e) { apiError(e); }
      },
    },
  });
}

export function adendoFlow(regId, { onDone } = {}) {
  openOverlay({
    title: 'Adicionar adendo', sub: 'O registro original continua como foi assinado. O adendo é assinado e fica abaixo dele.',
    body: html`<form id="fad" class="stack-m" data-submit="ok">
      <label class="field"><span>Texto do adendo</span><textarea name="texto" rows="4" required placeholder="Ex.: Corrigindo a ADM de rotação externa registrada: o valor correto é 44°." autofocus></textarea></label>
      <label class="field"><span>PIN de assinatura <span class="hint">No protótipo, use 1234</span></span><input name="pin" type="password" inputmode="numeric" maxlength="6" required></label>
    </form>`,
    foot: html`<button class="btn" data-close>Cancelar</button><button class="btn primary" data-action="ok">${icon('pen')}Assinar adendo</button>`,
    actions: {
      ok: async () => {
        const f = formData(document.getElementById('fad'));
        try { await api.adicionarAdendo(regId, f.texto, f.pin); closeOverlay(); toast('Adendo assinado e anexado ao registro.'); onDone?.(); } catch (e) { apiError(e); }
      },
    },
  });
}

/* ============ Lembretes de WhatsApp ============ */
export async function lembretesFlow() {
  let data;
  try { data = await api.lembretesAmanha(); } catch (e) { apiError(e); return; }
  const pend = data.items.filter((i) => !i.enviado);
  openOverlay({
    title: `Lembretes para ${relDay(data.data)}`, sub: `${plural(data.items.length, 'horário ainda sem confirmação', 'horários ainda sem confirmação')}, ${fmtDate(data.data, 'dow')}.`, wide: true,
    body: html`<ul class="list rem">${data.items.map((it) => html`
      <li>
        <label class="check grow"><input type="checkbox" name="k" value="${it.key}" ${it.enviado ? 'disabled' : 'checked'}><span><b>${it.hora}</b> ${it.paciente.nome} ${it.kind === 'pilates' ? html`<span class="tape pilates">Pilates</span>` : html`<span class="tape fisio">Fisio</span>`}<span class="block xs muted">${it.enviado ? `Enviado às ${fmtStamp(it.enviado).slice(11)}` : it.msg}</span></span></label>
        <a class="btn sm ghost" href="${waLink(it.paciente.tel, it.msg)}" target="_blank" rel="noopener" aria-label="Abrir conversa com ${it.paciente.nome}">${icon('ext')}</a>
      </li>`)}${!data.items.length ? html`<li class="muted">Todos os horários de ${relDay(data.data)} já estão confirmados.</li>` : ''}</ul>
      <p class="xs muted mt">Envio automático pela API oficial do WhatsApp Business. As respostas 1 e 2 confirmam ou desmarcam o horário sozinhas.</p>`,
    foot: html`<button class="btn" data-close>Fechar</button><button class="btn primary" data-action="send" ${pend.length ? '' : 'disabled'}>${icon('chat')}Enviar ${pend.length ? plural(pend.length, 'lembrete', 'lembretes') : ''}</button>`,
    actions: {
      send: async () => {
        const keys = [...document.querySelectorAll('#overlay input[name=k]:checked:not(:disabled)')].map((x) => x.value);
        if (!keys.length) { toast('Selecione ao menos um paciente.', { type: 'err' }); return; }
        try { await api.enviarLembretes(keys); closeOverlay(); toast(`${plural(keys.length, 'lembrete enviado', 'lembretes enviados')} pelo WhatsApp.`); } catch (e) { apiError(e); }
      },
    },
  });
}
