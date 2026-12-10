// Controle de acesso por perfil (RBAC).
// A mesma tabela é usada pela interface (o que mostrar) e pela camada de API simulada
// (o que responder com 403), como faria o back-end real.

export const ROLES = {
  gestor: { label: 'Gestor', home: 'inicio', desc: 'Ocupação, recebimentos, pacotes e repasses' },
  recepcao: { label: 'Recepção', home: 'inicio', desc: 'Check-in, agenda, lembretes, Pix e recibos' },
  profissional: { label: 'Fisio / Instrutor', home: 'inicio', desc: 'Atendimentos, prontuário e orientações' },
  paciente: { label: 'Paciente', home: 'portal', desc: 'Portal no celular' },
};

const PERMS = {
  gestor: [
    'painel:gestor', 'agenda:ver', 'agenda:operar', 'pacientes:ver', 'pacientes:cadastro', 'pacientes:alerta-resumo',
    'financeiro:ver', 'financeiro:cobrar', 'financeiro:repasses', 'financeiro:fechar', 'lembretes:enviar',
  ],
  recepcao: [
    'painel:recepcao', 'agenda:ver', 'agenda:operar', 'pacientes:ver', 'pacientes:cadastro', 'pacientes:alerta-resumo',
    'financeiro:ver', 'financeiro:cobrar', 'lembretes:enviar',
  ],
  profissional: [
    'painel:profissional', 'agenda:ver', 'agenda:operar', 'pacientes:ver', 'prontuario:ler', 'prontuario:escrever',
    'prontuario:assinar', 'orientacoes:prescrever', 'repasse:proprio',
  ],
  paciente: ['portal:proprio'],
};

export const can = (role, perm) => !!PERMS[role]?.includes(perm);

/** Itens do menu lateral e a permissão que cada um exige. */
export const NAV = [
  { id: 'inicio', label: 'Hoje', icon: 'sun', perm: ['painel:gestor', 'painel:recepcao', 'painel:profissional'] },
  { id: 'agenda', label: 'Agenda', icon: 'calendar', perm: ['agenda:ver'] },
  { id: 'pacientes', label: 'Pacientes', icon: 'users', perm: ['pacientes:ver'] },
  { id: 'atendimento', label: 'Prontuário', icon: 'clipboard', perm: ['prontuario:ler'] },
  { id: 'financeiro', label: 'Financeiro', icon: 'wallet', perm: ['financeiro:ver', 'repasse:proprio'] },
  { id: 'portal', label: 'Meu portal', icon: 'phone', perm: ['portal:proprio'] },
];

export const canNav = (role, item) => item.perm.some((p) => can(role, p));

/** Quem pode ver o quê, em linguagem simples (tela de acesso negado). */
export const ACCESS_TEXT = {
  prontuario: {
    title: 'Prontuário restrito a profissionais de saúde',
    body: 'Evoluções, avaliações e orientações clínicas ficam visíveis só para fisioterapeutas e instrutores com CREFITO, por sigilo profissional e LGPD.',
    pode: ['Fisioterapeutas e instrutores: ler, registrar e assinar', 'Paciente: só as próprias orientações para casa'],
    naoPode: ['Recepção', 'Gestão (vê apenas quantas evoluções estão pendentes de assinatura)'],
  },
  financeiro: {
    title: 'Financeiro indisponível neste perfil',
    body: 'Cobranças, recibos e repasses ficam com a recepção e a gestão.',
    pode: ['Gestão: tudo, inclusive fechamento de repasses', 'Recepção: cobranças Pix, pacotes e recibos'],
    naoPode: ['Profissionais veem apenas o próprio repasse'],
  },
};
