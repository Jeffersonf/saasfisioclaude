// Camada de acesso a dados.
// Hoje cada função lê e grava no banco simulado (seed.js + localStorage) e aplica as
// mesmas regras de permissão que o servidor aplicaria. Para ligar à API real, troque o
// corpo de cada função por uma chamada fetch, mantendo nomes, parâmetros e formato de retorno:
//
//   async agendaDia(date) { return http('GET', `/agenda?data=${date}`); }
//
// Toda função é assíncrona de propósito, para que as telas já tratem espera e erro.

import * as store from '../core/store.js';
import { can } from '../core/rbac.js';
import { TODAY, NOW_MIN, toMin, addDays, diffDays, stamp, monthKey, minutesUntil, dow, parseKey, dateKey, isoAt, stampKey } from '../core/format.js';
import { PRECOS, REGRAS_REPASSE, POLITICA, APARELHOS, EXERCICIOS } from './seed.js';
import { pixPayload } from '../core/pix.js';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const DEMO_PIN = '1234';
const db = () => store.db();
const role = () => store.role();
const delay = (v) => new Promise((res) => setTimeout(() => res(v), 0));
const done = (v) => { store.commit(); return delay(v); };

function guard(...perms) {
  if (!perms.some((p) => can(role(), p))) throw new ApiError(403, 'Este perfil não tem acesso a esta informação.');
}
const meId = () => db().usuarios[role()]?.id;
function guardOwn(pacienteId, ...perms) {
  if (role() === 'paciente') { if (pacienteId !== meId()) throw new ApiError(403, 'Você só pode alterar os seus próprios horários.'); return; }
  guard(...perms);
}

/* ---------------- Referências (dados quase estáticos, ficariam em cache) ---------------- */
export const ref = {
  clinica: () => db().clinica,
  paciente: (id) => db().pacientes.find((p) => p.id === id),
  prof: (id) => db().profissionais.find((p) => p.id === id),
  profs: () => db().profissionais,
  sala: (id) => db().salas.find((s) => s.id === id),
  salas: () => db().salas,
  exercicio: (id) => EXERCICIOS.find((e) => e.id === id),
  exercicios: () => EXERCICIOS,
  usuario: (r = role()) => db().usuarios[r],
  meta: () => db().meta,
  precos: PRECOS, regras: REGRAS_REPASSE, politica: POLITICA, aparelhos: APARELHOS,
};

/* ---------------- Auxiliares de domínio ---------------- */
const isAtivo = (x) => x.status !== 'desmarcado';
export const ativos = (aula) => aula.participantes.filter(isAtivo);
export const vagas = (aula) => aula.cap - ativos(aula).length;
const pacoteDe = (pid) => db().pacotes.filter((k) => k.pacienteId === pid).sort((a, b) => b.inicio.localeCompare(a.inicio))[0] || null;
const creditosDe = (pid) => db().creditos.filter((c) => c.pacienteId === pid);
const creditosDisp = (pid) => creditosDe(pid).filter((c) => c.status === 'disponivel' && diffDays(TODAY, c.validade) >= 0).sort((a, b) => a.validade.localeCompare(b.validade));
export function cobStatus(c) {
  if (c.status === 'pago') return 'pago';
  return diffDays(c.venc, TODAY) > 0 ? 'vencido' : 'pendente';
}
export function aulaComAparelhos(aula) {
  let i = 0;
  return aula.participantes.map((x) => ({ ...x, aparelho: isAtivo(x) ? APARELHOS[i++] || 'Solo' : null, paciente: ref.paciente(x.pacienteId) }));
}
function hasClinicalAlert(p) { return p.alergias.length + p.restricoes.length + p.alertas.length > 0; }

/** Alertas visíveis conforme o perfil: profissionais veem o conteúdo; recepção e gestão só sabem que existe. */
const ALERTA_GRAVE = /marcapasso|anticoagul|gestante|epileps|convuls|trombose|cardíac|insulina/i;
export function alertasVisiveis(p) {
  if (can(role(), 'prontuario:ler')) {
    return [
      ...p.alergias.map((t) => ({ nivel: 'crit', tipo: 'Alergia', texto: t })),
      ...p.alertas.map((t) => ({ nivel: ALERTA_GRAVE.test(t) ? 'crit' : 'warn', tipo: 'Atenção', texto: t })),
      ...p.restricoes.map((t) => ({ nivel: 'warn', tipo: 'Restrição', texto: t })),
    ];
  }
  if (hasClinicalAlert(p)) return [{ nivel: 'info', tipo: 'Alerta clínico', texto: 'Há cuidados registrados, visíveis à equipe clínica', oculto: true }];
  return [];
}

function proximosDe(pid, dias = 14) {
  const out = [];
  for (const a of db().agendamentos) {
    if (a.pacienteId !== pid || a.status === 'desmarcado') continue;
    const m = minutesUntil(a.data, a.hora);
    if (m > -50 && diffDays(TODAY, a.data) <= dias) out.push({ kind: 'fisio', id: a.id, data: a.data, hora: a.hora, profId: a.profId, sala: a.sala, status: a.status, tipo: a.tipo, mins: m });
  }
  for (const k of db().aulas) {
    const x = k.participantes.find((y) => y.pacienteId === pid);
    if (!x || x.status === 'desmarcado') continue;
    const m = minutesUntil(k.data, k.hora);
    if (m > -55 && diffDays(TODAY, k.data) <= dias) out.push({ kind: 'pilates', id: k.id, data: k.data, hora: k.hora, profId: k.instrutorId, sala: 'est', status: x.status, tipo: x.tipo, mins: m });
  }
  return out.sort((a, b) => a.mins - b.mins);
}

/* ---------------- Sessão ---------------- */
export async function me() {
  const r = role();
  const u = db().usuarios[r];
  return delay({ role: r, user: u, prof: r === 'profissional' ? ref.prof(u.id) : null, paciente: r === 'paciente' ? ref.paciente(u.id) : null });
}

/* ---------------- Pacientes ---------------- */
export async function listPacientes({ q = '', filtro = 'todos' } = {}) {
  guard('pacientes:ver');
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const nq = norm(q);
  const rows = db().pacientes.map((p) => {
    const pk = pacoteDe(p.id);
    const prox = proximosDe(p.id, 21)[0] || null;
    const cobs = db().cobrancas.filter((c) => c.pacienteId === p.id);
    const vencidas = cobs.filter((c) => cobStatus(c) === 'vencido');
    const restantes = pk ? pk.total - pk.usadas : null;
    return {
      p, pacote: pk, restantes, creditos: creditosDisp(p.id).length, proximo: prox,
      financeiro: vencidas.length ? 'vencido' : cobs.some((c) => cobStatus(c) === 'pendente') ? 'pendente' : 'em dia',
      acabando: pk && (restantes <= 2 || diffDays(TODAY, pk.validade) <= 15),
      alerta: hasClinicalAlert(p),
    };
  });
  const filtros = {
    todos: () => true,
    fisio: (r) => r.p.modalidade === 'fisio',
    pilates: (r) => r.p.modalidade === 'pilates',
    hibrido: (r) => r.p.modalidade === 'hibrido',
    acabando: (r) => r.acabando,
    credito: (r) => r.creditos > 0,
    vencido: (r) => r.financeiro === 'vencido',
  };
  const counts = Object.fromEntries(Object.keys(filtros).map((k) => [k, rows.filter(filtros[k]).length]));
  const list = rows.filter(filtros[filtro] || filtros.todos).filter((r) => !nq || norm(r.p.nome).includes(nq) || r.p.tel.includes(q)).sort((a, b) => a.p.nome.localeCompare(b.p.nome, 'pt-BR'));
  return delay({ list, counts });
}

export function searchPacientes(q) {
  if (!can(role(), 'pacientes:ver') || q.trim().length < 2) return [];
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const nq = norm(q.trim());
  return db().pacientes.filter((p) => norm(p.nome).includes(nq)).slice(0, 8);
}

export async function getPaciente(id) {
  guard('pacientes:ver');
  const p = ref.paciente(id);
  if (!p) throw new ApiError(404, 'Paciente não encontrado.');
  const cobs = db().cobrancas.filter((c) => c.pacienteId === id).sort((a, b) => b.venc.localeCompare(a.venc));
  const pk = pacoteDe(id);
  const historico = [
    ...db().agendamentos.filter((a) => a.pacienteId === id && diffDays(a.data, TODAY) >= 0).map((a) => ({ kind: 'fisio', data: a.data, hora: a.hora, status: a.status, profId: a.profId, tipo: a.tipo })),
    ...db().aulas.flatMap((k) => k.participantes.filter((x) => x.pacienteId === id && diffDays(k.data, TODAY) >= 0).map((x) => ({ kind: 'pilates', data: k.data, hora: k.hora, status: x.status, profId: k.instrutorId, tipo: x.tipo }))),
  ].sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
  const presencas = historico.filter((h) => ['realizado', 'em_atendimento', 'chegou'].includes(h.status)).length;
  const faltas = historico.filter((h) => h.status === 'faltou').length;
  const turmasFixas = db().turmas.filter((t) => t.alunos.includes(id));
  return delay({
    p, pacote: pk, restantes: pk ? pk.total - pk.usadas : null, creditos: creditosDe(id), creditosDisp: creditosDisp(id),
    proximos: proximosDe(id, 21).slice(0, 6), historico: historico.slice(0, 12), presencas, faltas, turmasFixas,
    cobrancas: cobs.map((c) => ({ ...c, st: cobStatus(c) })), recibos: db().recibos.filter((r) => r.pacienteId === id),
    alertas: alertasVisiveis(p), podeClinico: can(role(), 'prontuario:ler'),
  });
}

export async function createPaciente(data) {
  guard('pacientes:cadastro');
  if (!data.nome || data.nome.split(' ').length < 2) throw new ApiError(422, 'Informe nome e sobrenome.');
  if (!/\d{4}-?\d{4}$/.test(data.tel || '')) throw new ApiError(422, 'Informe um celular com DDD, por exemplo (11) 95555-0199.');
  const id = `p-n${Date.now().toString(36)}`;
  const p = {
    id, nome: data.nome, sexo: data.sexo || 'F', nasc: data.nasc || '1990-01-01', tel: data.tel, email: data.email || '', cpf: data.cpf || '',
    modalidade: data.modalidade || 'fisio', alergias: data.alergias ? [data.alergias] : [], restricoes: [], alertas: [],
    convenio: 'Particular', criadoEm: TODAY, objetivo: data.objetivo || '', origem: data.origem || 'Recepção', novo: true,
  };
  db().pacientes.push(p);
  return done(p);
}

/* ---------------- Agenda ---------------- */
export async function agendaDia(date) {
  guard('agenda:ver');
  const fisio = db().agendamentos.filter((a) => a.data === date).map((a) => ({ ...a, paciente: ref.paciente(a.pacienteId), prof: ref.prof(a.profId) })).sort((a, b) => a.hora.localeCompare(b.hora));
  const aulas = db().aulas.filter((k) => k.data === date).map((k) => ({ ...k, instrutor: ref.prof(k.instrutorId), ocupados: ativos(k).length, vagas: vagas(k), lista: aulaComAparelhos(k) })).sort((a, b) => a.hora.localeCompare(b.hora));
  return delay({ date, fisio, aulas });
}

export async function agendaSemana(start) {
  guard('agenda:ver');
  const days = Array.from({ length: 6 }, (_, i) => addDays(start, i));
  const out = days.map((d) => ({
    date: d,
    fisio: db().agendamentos.filter((a) => a.data === d && a.status !== 'desmarcado').map((a) => ({ ...a, paciente: ref.paciente(a.pacienteId) })),
    aulas: db().aulas.filter((k) => k.data === d).map((k) => ({ ...k, ocupados: ativos(k).length, vagas: vagas(k) })),
  }));
  return delay(out);
}

function findRef(r) {
  if (r.kind === 'fisio') {
    const a = db().agendamentos.find((x) => x.id === r.id);
    if (!a) throw new ApiError(404, 'Agendamento não encontrado.');
    return { a, target: a, pacienteId: a.pacienteId, data: a.data, hora: a.hora };
  }
  const k = db().aulas.find((x) => x.id === r.id);
  const x = k?.participantes.find((y) => y.pacienteId === r.pacienteId);
  if (!x) throw new ApiError(404, 'Aluno não encontrado nesta aula.');
  return { k, target: x, pacienteId: x.pacienteId, data: k.data, hora: k.hora };
}

export async function checkIn(r) {
  guard('agenda:operar');
  const f = findRef(r);
  if (['desmarcado', 'faltou'].includes(f.target.status)) throw new ApiError(409, 'Este horário foi desmarcado. Reagende antes do check-in.');
  f.target.status = 'chegou';
  f.target.checkinEm = stamp();
  return done(f.target);
}

export async function confirmar(r) {
  const f = findRef(r);
  guardOwn(f.pacienteId, 'agenda:operar');
  if (f.target.status === 'agendado') f.target.status = 'confirmado';
  f.target.confirmadoEm = stamp();
  f.target.confirmadoPor = role() === 'paciente' ? 'paciente' : 'recepção';
  return done(f.target);
}

export async function iniciarAtendimento(r) {
  guard('prontuario:escrever');
  const f = findRef(r);
  if (['agendado', 'confirmado', 'chegou'].includes(f.target.status)) f.target.status = 'em_atendimento';
  if (!f.target.checkinEm) f.target.checkinEm = stamp();
  return done(f.target);
}

export async function marcarFalta(r) {
  guard('agenda:operar');
  const f = findRef(r);
  f.target.status = 'faltou';
  if (r.kind === 'fisio') consumirSessao(f.pacienteId, f.a.id);
  return done(f.target);
}

/** Simula a política de desmarcação sem gravar nada (a tela mostra antes de confirmar). */
export function politicaDesmarcacao(r) {
  const f = findRef(r);
  const mins = minutesUntil(f.data, f.hora);
  const limite = (r.kind === 'pilates' ? POLITICA.pilatesAntecedenciaH : POLITICA.fisioAntecedenciaH) * 60;
  return { mins, noPrazo: mins >= limite, limiteH: limite / 60, kind: r.kind, passou: mins < 0 };
}

export async function desmarcar(r, { motivo = '', cortesia = false } = {}) {
  const f = findRef(r);
  guardOwn(f.pacienteId, 'agenda:operar');
  const pol = politicaDesmarcacao(r);
  if (pol.passou) throw new ApiError(409, 'Este horário já começou. Registre falta em vez de desmarcar.');
  if (role() === 'paciente' && !pol.noPrazo) throw new ApiError(409, `Pelo app, só é possível desmarcar com ${pol.limiteH} horas de antecedência. Fale com a recepção.`);
  f.target.status = 'desmarcado';
  f.target.desmarcadoEm = stamp();
  f.target.motivo = motivo;
  let credito = null;
  if (r.kind === 'pilates') {
    if (pol.noPrazo || cortesia) {
      credito = { id: `c${Date.now().toString(36)}`, pacienteId: f.pacienteId, origemAulaId: f.k.id, origemDesc: `${f.data}|${f.hora}`, criadoEm: TODAY, validade: addDays(TODAY, POLITICA.creditoValidadeDias), status: 'disponivel', motivo, cortesia: !pol.noPrazo };
      db().creditos.push(credito);
      f.target.creditoId = credito.id;
    } else f.target.foraDoPrazo = true;
    // devolve crédito de reposição se a aula desmarcada era ela mesma uma reposição
    if (f.target.tipo === 'reposicao' && f.target.creditoId && !credito) {
      const c = db().creditos.find((x) => x.id === f.target.creditoId);
      if (c) { c.status = 'disponivel'; c.usadoEm = null; }
    }
  } else if (!pol.noPrazo) consumirSessao(f.pacienteId, f.a.id);
  return done({ credito, politica: pol });
}

export async function vagasLivres({ dias = 14, excetoPaciente = null } = {}) {
  const r = role();
  if (r !== 'paciente') guard('agenda:ver');
  const out = db().aulas.filter((k) => {
    if (diffDays(TODAY, k.data) > dias) return false;
    if (minutesUntil(k.data, k.hora) < 60) return false;
    if (vagas(k) <= 0) return false;
    if (excetoPaciente && k.participantes.some((x) => x.pacienteId === excetoPaciente && x.status !== 'desmarcado')) return false;
    return true;
  }).map((k) => ({ id: k.id, data: k.data, hora: k.hora, nome: k.nome, vagas: vagas(k), cap: k.cap, instrutor: ref.prof(k.instrutorId) }))
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  return delay(out);
}

export async function pacientesComCredito() {
  guard('agenda:operar');
  const list = db().pacientes.map((p) => ({ p, creditos: creditosDisp(p.id) })).filter((x) => x.creditos.length)
    .sort((a, b) => a.creditos[0].validade.localeCompare(b.creditos[0].validade));
  return delay(list);
}

export async function reporAula(aulaId, pacienteId, { avulsa = false } = {}) {
  guardOwn(pacienteId, 'agenda:operar');
  const k = db().aulas.find((x) => x.id === aulaId);
  if (!k) throw new ApiError(404, 'Aula não encontrada.');
  if (vagas(k) <= 0) throw new ApiError(409, 'Esta turma acabou de lotar. Escolha outro horário.');
  const existente = k.participantes.find((x) => x.pacienteId === pacienteId);
  if (existente && existente.status !== 'desmarcado') throw new ApiError(409, 'Este aluno já está nesta turma.');
  const cred = creditosDisp(pacienteId)[0];
  if (!cred && !avulsa) throw new ApiError(409, 'Sem crédito de reposição disponível.');
  const part = { pacienteId, tipo: cred ? 'reposicao' : 'avulsa', status: 'confirmado', creditoId: cred?.id || null, agendadoEm: stamp() };
  if (existente) Object.assign(existente, part); else k.participantes.push(part);
  if (cred) { cred.status = 'usado'; cred.usadoEm = k.id; }
  return done({ aula: k, credito: cred });
}

export function horariosLivres(profId, data) {
  const grade = db().grade[profId] || [];
  if (dow(data) === 0 || dow(data) === 6) return [];
  return grade.filter((h) => !db().agendamentos.some((a) => a.profId === profId && a.data === data && a.hora === h && a.status !== 'desmarcado') && (data !== TODAY || toMin(h) > NOW_MIN));
}

export async function criarAgendamento({ pacienteId, profId, data, hora, tipo = 'sessao' }) {
  guard('agenda:operar');
  if (!pacienteId) throw new ApiError(422, 'Escolha o paciente.');
  if (!hora) throw new ApiError(422, 'Escolha um horário livre.');
  if (!horariosLivres(profId, data).includes(hora)) throw new ApiError(409, 'Este horário acabou de ser ocupado. Escolha outro.');
  const prof = ref.prof(profId);
  const a = { id: `a-${data.replace(/-/g, '')}-${profId.slice(2)}-${hora.replace(':', '')}`, pacienteId, profId, sala: prof.sala, data, hora, dur: tipo === 'avaliacao' ? 60 : 50, tipo, status: 'agendado', criadoEm: stamp() };
  db().agendamentos.push(a);
  return done(a);
}

/* ---------------- Lembretes (WhatsApp) ---------------- */
export async function lembretesAmanha() {
  guard('lembretes:enviar');
  const amanha = nextWorkday(TODAY);
  const items = [];
  for (const a of db().agendamentos.filter((x) => x.data === amanha && x.status === 'agendado')) {
    items.push({ key: a.id, kind: 'fisio', paciente: ref.paciente(a.pacienteId), hora: a.hora, data: amanha, prof: ref.prof(a.profId) });
  }
  for (const k of db().aulas.filter((x) => x.data === amanha)) {
    for (const x of k.participantes.filter((y) => y.status === 'agendado')) items.push({ key: `${k.id}|${x.pacienteId}`, kind: 'pilates', paciente: ref.paciente(x.pacienteId), hora: k.hora, data: amanha, prof: ref.prof(k.instrutorId) });
  }
  items.sort((a, b) => a.hora.localeCompare(b.hora));
  for (const it of items) { it.enviado = db().lembretes[it.key] || null; it.msg = mensagemLembrete(it); }
  return delay({ data: amanha, items });
}
export function nextWorkday(k) { let d = addDays(k, 1); while (dow(d) === 0) d = addDays(d, 1); return d; }
function mensagemLembrete(it) {
  const dia = diffDays(TODAY, it.data) === 1 ? 'amanhã' : 'na segunda';
  const oque = it.kind === 'fisio' ? `sua sessão de fisioterapia com ${it.prof.nome.split(' ')[0]}` : 'sua aula de Pilates';
  return `Olá, ${it.paciente.nome.split(' ')[0]}! Lembrete da Arco: ${oque} é ${dia}, às ${it.hora}. Responda 1 para confirmar ou 2 para desmarcar. Desmarcações de Pilates com ${POLITICA.pilatesAntecedenciaH} h de antecedência geram crédito de reposição.`;
}
export async function enviarLembretes(keys) {
  guard('lembretes:enviar');
  for (const k of keys) db().lembretes[k] = stamp();
  return done(keys.length);
}

/* ---------------- Prontuário ---------------- */
export async function getProntuario(pacienteId) {
  guard('prontuario:ler');
  const p = ref.paciente(pacienteId);
  if (!p) throw new ApiError(404, 'Paciente não encontrado.');
  const evolucoes = db().evolucoes.filter((e) => e.pacienteId === pacienteId).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
  const avaliacao = db().avaliacoes.filter((a) => a.pacienteId === pacienteId).sort((a, b) => b.data.localeCompare(a.data))[0] || null;
  const orientacao = db().orientacoes.find((o) => o.pacienteId === pacienteId && o.status === 'ativa') || null;
  const eva = [
    ...(avaliacao ? [{ data: avaliacao.data, v: avaliacao.eva, tipo: 'avaliação' }] : []),
    ...evolucoes.filter((e) => e.tipo === 'fisio' && typeof e.conteudo.eva === 'number').map((e) => ({ data: e.data, v: e.conteudo.eva, tipo: 'sessão' })).reverse(),
  ];
  return delay({ p, avaliacao, evolucoes, orientacao, eva, alertas: alertasVisiveis(p), pacote: pacoteDe(pacienteId) });
}

export async function filaClinica(profId, date = TODAY) {
  guard('prontuario:ler');
  const fisio = db().agendamentos.filter((a) => a.data === date && a.profId === profId).map((a) => ({ kind: 'fisio', ...a, paciente: ref.paciente(a.pacienteId), evolucao: db().evolucoes.find((e) => e.ref === a.id) || null }));
  const aulas = db().aulas.filter((k) => k.data === date && k.instrutorId === profId).map((k) => ({ kind: 'pilates', ...k, lista: aulaComAparelhos(k).map((x) => ({ ...x, evolucao: db().evolucoes.find((e) => e.ref === k.id && e.pacienteId === x.pacienteId) || null })) }));
  const pendentes = db().evolucoes.filter((e) => e.profId === profId && e.status === 'rascunho').map((e) => ({ ...e, paciente: ref.paciente(e.pacienteId) }));
  return delay({ itens: [...fisio, ...aulas].sort((a, b) => a.hora.localeCompare(b.hora)), pendentes });
}

export async function getAtendimento(refId) {
  guard('prontuario:ler');
  const a = db().agendamentos.find((x) => x.id === refId);
  if (a) return delay({ kind: 'fisio', item: { ...a, paciente: ref.paciente(a.pacienteId), prof: ref.prof(a.profId) }, evolucao: db().evolucoes.find((e) => e.ref === a.id) || null });
  const k = db().aulas.find((x) => x.id === refId);
  if (k) return delay({ kind: 'pilates', item: { ...k, instrutor: ref.prof(k.instrutorId), lista: aulaComAparelhos(k).map((x) => ({ ...x, evolucao: db().evolucoes.find((e) => e.ref === k.id && e.pacienteId === x.pacienteId) || null })) } });
  throw new ApiError(404, 'Atendimento não encontrado.');
}

export function ultimaEvolucao(pacienteId, tipo, antesDe = null) {
  return db().evolucoes.filter((e) => e.pacienteId === pacienteId && e.tipo === tipo && e.id !== antesDe).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora))[0] || null;
}

export async function salvarEvolucao({ id, pacienteId, refId, tipo, conteudo }, { quiet = false } = {}) {
  guard('prontuario:escrever');
  let ev = id ? db().evolucoes.find((e) => e.id === id) : db().evolucoes.find((e) => e.ref === refId && e.pacienteId === pacienteId);
  if (ev && ev.status === 'assinada') throw new ApiError(409, 'Evolução assinada não pode ser alterada. Use um adendo.');
  const src = db().agendamentos.find((x) => x.id === refId) || db().aulas.find((x) => x.id === refId);
  if (!ev) {
    ev = { id: `ev-${refId}${tipo === 'pilates' ? `-${pacienteId}` : ''}`, pacienteId, ref: refId, tipo, profId: store.db().usuarios.profissional.id, data: src?.data || TODAY, hora: src?.hora || '00:00', conteudo, status: 'rascunho', assinatura: null, adendos: [] };
    db().evolucoes.push(ev);
  } else ev.conteudo = conteudo;
  ev.salvoEm = stamp();
  if (quiet) { store.commitQuiet(); return delay(ev); }
  return done(ev);
}

async function sha256(text) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0').repeat(8);
  }
}

export async function assinarEvolucao(id, pin) {
  guard('prontuario:assinar');
  if (pin !== DEMO_PIN) throw new ApiError(401, 'PIN de assinatura incorreto.');
  const ev = db().evolucoes.find((e) => e.id === id);
  if (!ev) throw new ApiError(404, 'Evolução não encontrada.');
  if (ev.status === 'assinada') throw new ApiError(409, 'Esta evolução já está assinada.');
  const prof = ref.prof(ev.profId);
  const em = stamp();
  ev.assinatura = { por: prof.nome, profId: prof.id, crefito: prof.crefito, em, hash: await sha256(JSON.stringify({ c: ev.conteudo, p: ev.pacienteId, r: ev.ref, em })) };
  ev.status = 'assinada';
  const a = db().agendamentos.find((x) => x.id === ev.ref);
  if (a) { a.status = 'realizado'; consumirSessao(a.pacienteId, a.id); }
  const k = db().aulas.find((x) => x.id === ev.ref);
  if (k) { const x = k.participantes.find((y) => y.pacienteId === ev.pacienteId); if (x) x.status = 'realizado'; }
  return done(ev);
}

export async function adicionarAdendo(evId, texto, pin) {
  guard('prontuario:assinar');
  if (pin !== DEMO_PIN) throw new ApiError(401, 'PIN de assinatura incorreto.');
  if (!texto || texto.length < 5) throw new ApiError(422, 'Escreva o conteúdo do adendo.');
  const ev = db().evolucoes.find((e) => e.id === evId) || db().avaliacoes.find((e) => e.id === evId);
  if (!ev) throw new ApiError(404, 'Registro não encontrado.');
  const u = db().usuarios.profissional;
  const prof = ref.prof(u.id);
  const em = stamp();
  ev.adendos.push({ texto, por: prof.nome, crefito: prof.crefito, em, hash: await sha256(texto + em + ev.id) });
  return done(ev);
}

export async function salvarAvaliacao(pacienteId, refId, dados, pin) {
  guard('prontuario:assinar');
  if (pin !== DEMO_PIN) throw new ApiError(401, 'PIN de assinatura incorreto.');
  const u = db().usuarios.profissional;
  const prof = ref.prof(u.id);
  const em = stamp();
  const av = {
    id: `av-${pacienteId}-${Date.now().toString(36)}`, pacienteId, profId: prof.id, data: TODAY, hora: dados.hora || '14:00', tipo: 'inicial',
    queixa: dados.queixa, hda: dados.hda, historico: dados.historico || 'Nega comorbidades relevantes.', medicamentos: dados.medicamentos || 'Nenhum de uso contínuo',
    eva: Number(dados.eva), testes: dados.testes, objetivos: dados.objetivos, plano: dados.plano,
    gonio: dados.gonio.map((g) => ({ ...g, unidade: '°', min: 0, medidas: [{ data: TODAY, v: Number(g.v) }] })),
    escala: dados.escala ? { ...dados.escala, medidas: [{ data: TODAY, v: Number(dados.escala.v) }] } : null,
    status: 'assinada', assinatura: null, adendos: [],
  };
  av.assinatura = { por: prof.nome, profId: prof.id, crefito: prof.crefito, em, hash: await sha256(JSON.stringify(av) + em) };
  db().avaliacoes.push(av);
  const p = ref.paciente(pacienteId);
  if (dados.diagnostico) p.condicao = { desc: dados.diagnostico, cid: dados.cid || '', regiao: dados.regiao || '' };
  p.novo = false;
  const a = db().agendamentos.find((x) => x.id === refId);
  if (a) a.status = 'realizado';
  return done(av);
}

export async function prescrever(pacienteId, itens, obs = '') {
  guard('orientacoes:prescrever');
  for (const o of db().orientacoes.filter((x) => x.pacienteId === pacienteId && x.status === 'ativa')) o.status = 'substituida';
  const u = db().usuarios.profissional;
  const o = { id: `or-${pacienteId}-${Date.now().toString(36)}`, pacienteId, profId: u.id, criadoEm: stamp(), status: 'ativa', obs, itens };
  db().orientacoes.push(o);
  return done(o);
}

function consumirSessao(pacienteId, apptId) {
  const pk = pacoteDe(pacienteId);
  if (!pk) return;
  pk.consumidos = pk.consumidos || [];
  if (pk.consumidos.includes(apptId)) return;
  const a = db().agendamentos.find((x) => x.id === apptId);
  if (a && diffDays(a.data, TODAY) > 0) return; // dados históricos já contabilizados
  pk.consumidos.push(apptId);
  if (pk.usadas < pk.total) pk.usadas++;
}

/* ---------------- Financeiro ---------------- */
export async function listCobrancas({ status = 'todas', categoria = 'todas', q = '' } = {}) {
  guard('financeiro:ver');
  const nq = q.toLowerCase();
  const list = db().cobrancas.map((c) => ({ ...c, st: cobStatus(c), paciente: ref.paciente(c.pacienteId) }))
    .filter((c) => status === 'todas' || c.st === status)
    .filter((c) => categoria === 'todas' || (categoria === 'fisio' ? c.categoria !== 'pilates' : c.categoria === 'pilates'))
    .filter((c) => !nq || c.paciente.nome.toLowerCase().includes(nq) || c.desc.toLowerCase().includes(nq))
    .sort((a, b) => {
      const order = { vencido: 0, pendente: 1, pago: 2 };
      return order[a.st] - order[b.st] || (a.st === 'pago' ? b.pagoEm.localeCompare(a.pagoEm) : a.venc.localeCompare(b.venc));
    });
  return delay(list);
}

export async function pixDaCobranca(id) {
  const c = db().cobrancas.find((x) => x.id === id);
  if (!c) throw new ApiError(404, 'Cobrança não encontrada.');
  guardOwn(c.pacienteId, 'financeiro:cobrar');
  const k = db().clinica.pix;
  return delay({ cobranca: { ...c, st: cobStatus(c), paciente: ref.paciente(c.pacienteId) }, payload: pixPayload({ chave: k.chave, nome: k.nome, cidade: k.cidade, valor: c.valor, txid: c.txid }), chave: k });
}

function emitirRecibo(c) {
  const year = parseKey(TODAY).getFullYear();
  const n = db().recibos.length ? Math.max(...db().recibos.map((r) => Number(r.numero.split('/')[1]))) + 1 : 1;
  const r = { id: `r${n}`, numero: `${year}/${String(n).padStart(4, '0')}`, cobrancaId: c.id, pacienteId: c.pacienteId, valor: c.valor, desc: c.desc, metodo: c.metodo, emitidoEm: c.pagoEm };
  db().recibos.push(r);
  c.reciboId = r.id;
  return r;
}

export async function registrarPagamento(id, metodo = 'pix') {
  const c = db().cobrancas.find((x) => x.id === id);
  if (!c) throw new ApiError(404, 'Cobrança não encontrada.');
  // pagamento Pix confirmado pelo banco (webhook) pode vir de qualquer perfil; baixa manual exige permissão
  if (metodo === 'pix-webhook') guardOwn(c.pacienteId, 'financeiro:cobrar'); else guard('financeiro:cobrar');
  if (c.status === 'pago') throw new ApiError(409, 'Esta cobrança já foi paga.');
  c.status = 'pago';
  c.metodo = metodo === 'pix-webhook' ? 'pix' : metodo;
  c.pagoEm = stamp();
  const r = emitirRecibo(c);
  return done({ cobranca: c, recibo: r });
}

export async function criarCobranca({ pacienteId, desc, categoria, valor, venc }) {
  guard('financeiro:cobrar');
  const v = Number(String(valor).replace(/\./g, '').replace(',', '.'));
  if (!pacienteId) throw new ApiError(422, 'Escolha o paciente.');
  if (!(v > 0)) throw new ApiError(422, 'Informe um valor maior que zero.');
  const c = { id: `cb${Date.now().toString(36)}`, txid: `ARCO${Date.now().toString(36).toUpperCase()}`, pacienteId, desc: desc || 'Cobrança avulsa', categoria: categoria || 'fisio', valor: v, venc: venc || TODAY, status: 'pendente' };
  db().cobrancas.push(c);
  return done(c);
}

export async function renovarPacote(pacienteId, total = 10) {
  guard('financeiro:cobrar');
  const valor = PRECOS.pacote[total];
  const c = await criarCobranca({ pacienteId, desc: `Fisioterapia, ${total} sessões (renovação)`, categoria: 'fisio', valor: String(valor), venc: TODAY });
  const pk = { id: `pk-${pacienteId}-${Date.now().toString(36)}`, pacienteId, nome: `Fisioterapia, ${total} sessões`, total, usadas: 0, inicio: TODAY, validade: addDays(TODAY, total === 10 ? 60 : 120), valor, cobrancaId: c.id };
  db().pacotes.push(pk);
  return done({ pacote: pk, cobranca: c });
}

export async function listPacotes() {
  guard('financeiro:ver');
  const atuais = new Map();
  for (const k of db().pacotes) { const cur = atuais.get(k.pacienteId); if (!cur || cur.inicio < k.inicio) atuais.set(k.pacienteId, k); }
  const list = [...atuais.values()].map((k) => ({ ...k, restantes: k.total - k.usadas, paciente: ref.paciente(k.pacienteId), venceEm: diffDays(TODAY, k.validade), cob: db().cobrancas.find((c) => c.id === k.cobrancaId) }))
    .sort((a, b) => a.restantes - b.restantes || a.venceEm - b.venceEm);
  const planos = db().pacientes.filter((p) => p.plano).map((p) => {
    const mens = db().cobrancas.filter((c) => c.pacienteId === p.id && c.categoria === 'pilates' && c.mes === monthKey(TODAY))[0];
    return { p, plano: p.plano, mensalidade: mens ? { ...mens, st: cobStatus(mens) } : null, creditos: creditosDisp(p.id).length };
  }).sort((a, b) => ({ vencido: 0, pendente: 1, pago: 2 }[a.mensalidade?.st] ?? 3) - ({ vencido: 0, pendente: 1, pago: 2 }[b.mensalidade?.st] ?? 3) || a.p.nome.localeCompare(b.p.nome));
  return delay({ pacotes: list, planos });
}

export async function listRecibos({ pacienteId } = {}) {
  if (pacienteId) guardOwn(pacienteId, 'financeiro:ver'); else guard('financeiro:ver');
  const list = db().recibos.filter((r) => !pacienteId || r.pacienteId === pacienteId).map((r) => ({ ...r, paciente: ref.paciente(r.pacienteId) })).sort((a, b) => b.emitidoEm.localeCompare(a.emitidoEm));
  return delay(list);
}

export async function getRecibo(id) {
  const r = db().recibos.find((x) => x.id === id);
  if (!r) throw new ApiError(404, 'Recibo não encontrado.');
  guardOwn(r.pacienteId, 'financeiro:ver');
  return delay({ ...r, paciente: ref.paciente(r.pacienteId), clinica: db().clinica });
}

export async function resumoFinanceiro() {
  guard('financeiro:ver', 'painel:gestor');
  const mes = monthKey(TODAY);
  const ant = db().meta.mesAnt;
  const diaHoje = parseKey(TODAY).getDate();
  const dias = new Date(parseKey(TODAY).getFullYear(), parseKey(TODAY).getMonth() + 1, 0).getDate();
  const porDia = Array.from({ length: dias }, (_, i) => ({ dia: i + 1, fisio: 0, pilates: 0 }));
  let recebido = 0, recebidoAnt = 0;
  for (const c of db().cobrancas) {
    if (c.status !== 'pago') continue;
    const k = stampKey(c.pagoEm);
    if (monthKey(k) === mes) {
      const d = parseKey(k).getDate();
      porDia[d - 1][c.categoria === 'pilates' ? 'pilates' : 'fisio'] += c.valor;
      recebido += c.valor;
    } else if (monthKey(k) === ant && parseKey(k).getDate() <= diaHoje) recebidoAnt += c.valor;
  }
  const abertas = db().cobrancas.filter((c) => c.status !== 'pago');
  const vencidas = abertas.filter((c) => cobStatus(c) === 'vencido');
  const hoje = abertas.filter((c) => c.venc === TODAY);
  const previsto = recebido + abertas.filter((c) => monthKey(c.venc) === mes).reduce((s, c) => s + c.valor, 0);
  return delay({
    mes, porDia, diaHoje, recebido, recebidoAnt, previsto,
    aReceber: abertas.reduce((s, c) => s + c.valor, 0), nAbertas: abertas.length,
    vencido: vencidas.reduce((s, c) => s + c.valor, 0), nVencidas: vencidas.length,
    venceHoje: hoje.reduce((s, c) => s + c.valor, 0), nHoje: hoje.length,
  });
}

export function calcRepasse(it) {
  const f = REGRAS_REPASSE.fisio, pl = REGRAS_REPASSE.pilates;
  const fisio = it.fisioSessoes * PRECOS.sessaoFisio * f.sessao + it.fisioAvaliacoes * PRECOS.avaliacao * f.avaliacao;
  const pilates = it.pilTurmas * pl.porTurma + it.pilAlunos * pl.porAluno;
  return { ...it, fisio, pilates, total: fisio + pilates, retidoValor: it.retidas * PRECOS.sessaoFisio * f.sessao };
}

function repasseMesAtual() {
  const mes = monthKey(TODAY);
  const inMes = (d) => monthKey(d) === mes && (diffDays(d, TODAY) > 0 || d === TODAY);
  return db().profissionais.map((pr) => {
    const ev = db().evolucoes.filter((e) => e.profId === pr.id && e.tipo === 'fisio' && inMes(e.data));
    const assinadas = ev.filter((e) => e.status === 'assinada');
    const avals = db().avaliacoes.filter((a) => a.profId === pr.id && inMes(a.data));
    const aulas = db().aulas.filter((k) => k.instrutorId === pr.id && inMes(k.data) && (k.data !== TODAY || toMin(k.hora) + k.dur <= NOW_MIN));
    const comAlunos = aulas.filter((k) => k.participantes.some((x) => x.status === 'realizado'));
    return {
      profId: pr.id, fisioSessoes: assinadas.length, fisioAvaliacoes: avals.length, retidas: ev.length - assinadas.length,
      pilTurmas: comAlunos.length, pilAlunos: comAlunos.reduce((s, k) => s + k.participantes.filter((x) => x.status === 'realizado').length, 0),
    };
  });
}

export async function repasses(mes) {
  const r = role();
  if (!can(r, 'financeiro:repasses') && !can(r, 'repasse:proprio')) throw new ApiError(403, 'Sem acesso a repasses.');
  const atual = monthKey(TODAY);
  const base = mes === atual ? { status: 'aberto', itens: repasseMesAtual() } : db().repasses[mes];
  if (!base) return delay(null);
  let itens = base.itens.map(calcRepasse).map((x) => ({ ...x, prof: ref.prof(x.profId) }));
  if (!can(r, 'financeiro:repasses')) itens = itens.filter((x) => x.profId === db().usuarios.profissional.id);
  return delay({ mes, status: base.status, fechadoEm: base.fechadoEm, por: base.por, itens, total: itens.reduce((s, x) => s + x.total, 0), regras: REGRAS_REPASSE });
}

export async function fecharRepasse(mes) {
  guard('financeiro:fechar');
  const r = db().repasses[mes];
  if (!r) throw new ApiError(404, 'Período não encontrado.');
  if (r.status === 'fechado') throw new ApiError(409, 'Este repasse já foi fechado.');
  r.status = 'fechado'; r.fechadoEm = stamp(); r.por = db().usuarios.gestor.nome;
  return done(r);
}

/* ---------------- Indicadores ---------------- */
export async function ocupacaoSemana(start) {
  guard('agenda:ver');
  const days = Array.from({ length: 6 }, (_, i) => addDays(start, i));
  const horas = [...new Set(db().turmas.map((t) => t.hora))].sort();
  const grid = horas.map((h) => ({ hora: h, cells: days.map((d) => { const k = db().aulas.find((x) => x.data === d && x.hora === h); return k ? { id: k.id, data: d, oc: ativos(k).length, cap: k.cap } : null; }) }));
  let oc = 0, capT = 0;
  for (const row of grid) for (const c of row.cells) if (c) { oc += c.oc; capT += c.cap; }
  return delay({ days, grid, oc, cap: capT });
}

export async function pendenciasAssinatura() {
  guard('painel:gestor', 'prontuario:ler');
  const list = db().evolucoes.filter((e) => e.status === 'rascunho').map((e) => ({ id: e.id, profId: e.profId, data: e.data, tipo: e.tipo, prof: ref.prof(e.profId) }));
  return delay(list);
}

/* ---------------- Portal do paciente ---------------- */
export async function portal() {
  guard('portal:proprio');
  const id = meId();
  const p = ref.paciente(id);
  const cobs = db().cobrancas.filter((c) => c.pacienteId === id).map((c) => ({ ...c, st: cobStatus(c) }));
  const orient = db().orientacoes.find((o) => o.pacienteId === id && o.status === 'ativa') || null;
  const feitos = db().orientacoesFeitas;
  return delay({
    p, proximos: proximosDe(id, 14).map((x) => ({ ...x, prof: ref.prof(x.profId) })), pacote: pacoteDe(id), creditos: creditosDisp(id),
    abertas: cobs.filter((c) => c.st !== 'pago').sort((a, b) => a.venc.localeCompare(b.venc)),
    recibos: db().recibos.filter((r) => r.pacienteId === id).sort((a, b) => b.emitidoEm.localeCompare(a.emitidoEm)),
    orientacao: orient ? { ...orient, prof: ref.prof(orient.profId), itens: orient.itens.map((it) => ({ ...it, ex: ref.exercicio(it.exId), feito: !!feitos[`${orient.id}|${it.exId}|${TODAY}`] })) } : null,
    turmas: db().turmas.filter((t) => t.alunos.includes(id)).map((t) => ({ ...t, instrutor: ref.prof(t.instrutorId) })),
    fisioFixo: p.fisio ? { ...p.fisio, prof: ref.prof(p.fisio.prof) } : null,
  });
}

export async function marcarExercicio(orientId, exId, feito) {
  guard('portal:proprio');
  const o = db().orientacoes.find((x) => x.id === orientId);
  if (!o || o.pacienteId !== meId()) throw new ApiError(403, 'Orientação de outro paciente.');
  const key = `${orientId}|${exId}|${TODAY}`;
  if (feito) db().orientacoesFeitas[key] = stamp(); else delete db().orientacoesFeitas[key];
  return done(feito);
}

export { TODAY, isoAt, dateKey };
