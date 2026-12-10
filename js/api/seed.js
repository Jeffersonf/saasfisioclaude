// Banco de dados de demonstração. Tudo é gerado em relação à data de hoje com um gerador
// pseudoaleatório de semente fixa: o mesmo dia sempre produz os mesmos dados.
// Nomes, telefones, CPFs e registros são fictícios.

import { TODAY, addDays, dow, toMin, NOW_MIN, monthKey, diffDays, isoAt, pad, parseKey, dateKey } from '../core/format.js';

export const VERSION = 7;

export const PRECOS = {
  avaliacao: 220,
  sessaoFisio: 150, // referência para repasse (pacote de 10 = R$ 1.500)
  pacote: { 10: 1500, 20: 2800 },
  pilates: { 1: 290, 2: 450, 3: 590 },
  aulaAvulsa: 85,
  descontoHibrido: 0.1,
};

export const REGRAS_REPASSE = {
  fisio: { sessao: 0.4, avaliacao: 0.5, texto: '40% do valor de referência da sessão (R$ 150) e 50% da avaliação, só para atendimentos com evolução assinada' },
  pilates: { porTurma: 35, porAluno: 7, texto: 'R$ 35 por turma ministrada + R$ 7 por aluno presente, reposições incluídas' },
};

export const POLITICA = { pilatesAntecedenciaH: 3, creditoValidadeDias: 30, fisioAntecedenciaH: 12 };
export const APARELHOS = ['Reformer 1', 'Reformer 2', 'Cadillac', 'Chair'];
export const MOLAS = { R: { nome: 'vermelha', carga: 'forte' }, G: { nome: 'verde', carga: 'média-forte' }, B: { nome: 'azul', carga: 'média' }, Y: { nome: 'amarela', carga: 'leve' } };

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- Catálogo clínico ---------------- */
const COND = {
  lca: { desc: 'Pós-operatório de reconstrução do LCA, joelho direito', cid: 'S83.5', regiao: 'joelho', eva: [6, 1],
    escala: { nome: 'Lysholm', max: 100, melhor: 'maior', unidade: ' pts', ini: 48, fim: 86 },
    gonio: [{ art: 'Joelho D', mov: 'Flexão', ref: 140, ini: 95, fim: 132 }, { art: 'Joelho D', mov: 'Extensão', ref: 0, ini: -6, fim: 0, min: -20 }],
    testes: [['Lachman', 'Negativo, enxerto íntegro'], ['Hop test unipodal', 'Índice de simetria 78%'], ['Gaveta anterior', 'Negativo']] },
  capsulite: { desc: 'Capsulite adesiva do ombro esquerdo, fase de descongelamento', cid: 'M75.0', regiao: 'ombro', eva: [8, 3],
    escala: { nome: 'SPADI', max: 100, melhor: 'menor', unidade: '%', ini: 72, fim: 41 },
    gonio: [{ art: 'Ombro E', mov: 'Flexão', ref: 180, ini: 95, fim: 142 }, { art: 'Ombro E', mov: 'Abdução', ref: 180, ini: 70, fim: 118 }, { art: 'Ombro E', mov: 'Rotação externa', ref: 90, ini: 15, fim: 46 }, { art: 'Ombro E', mov: 'Rotação interna', ref: 70, ini: 30, fim: 52 }],
    testes: [['Neer', 'Positivo'], ['Hawkins-Kennedy', 'Positivo'], ['Queda do braço', 'Negativo']] },
  hernia: { desc: 'Lombalgia com hérnia discal L4-L5 e radiculopatia à direita', cid: 'M51.1', regiao: 'coluna', eva: [7, 2],
    escala: { nome: 'Oswestry', max: 100, melhor: 'menor', unidade: '%', ini: 46, fim: 20 },
    gonio: [{ art: 'Quadril D', mov: 'Elevação da perna estendida', ref: 80, ini: 40, fim: 74 }],
    testes: [['Lasègue à direita', 'Positivo a 40°'], ['Slump', 'Positivo à direita'], ['Força de extensor do hálux', 'Grau 4']] },
  cervical: { desc: 'Cervicalgia mecânica com componente tensional', cid: 'M54.2', regiao: 'cervical', eva: [6, 2],
    escala: { nome: 'NDI', max: 100, melhor: 'menor', unidade: '%', ini: 38, fim: 16 },
    gonio: [{ art: 'Cervical', mov: 'Rotação direita', ref: 80, ini: 52, fim: 74 }, { art: 'Cervical', mov: 'Rotação esquerda', ref: 80, ini: 58, fim: 76 }],
    testes: [['Spurling', 'Negativo'], ['Flexão craniocervical', 'Resistência de 22 mmHg']] },
  gonartrose: { desc: 'Gonartrose bilateral, grau II de Kellgren-Lawrence', cid: 'M17.0', regiao: 'joelho', eva: [6, 3],
    escala: { nome: 'Sentar e levantar em 30 s', max: 20, melhor: 'maior', unidade: ' rep.', ini: 8, fim: 12 },
    gonio: [{ art: 'Joelho D', mov: 'Flexão', ref: 140, ini: 104, fim: 121 }, { art: 'Joelho E', mov: 'Flexão', ref: 140, ini: 110, fim: 124 }],
    testes: [['Crepitação patelofemoral', 'Presente bilateral'], ['Derrame articular', 'Ausente']] },
  atq: { desc: 'Artroplastia total de quadril direito, 6ª semana', cid: 'Z96.6', regiao: 'quadril', eva: [5, 2],
    escala: { nome: 'Timed Up and Go', max: 30, melhor: 'menor', unidade: ' s', ini: 18, fim: 11 },
    gonio: [{ art: 'Quadril D', mov: 'Flexão (limite de 90°)', ref: 90, ini: 55, fim: 84 }, { art: 'Quadril D', mov: 'Abdução', ref: 45, ini: 15, fim: 30 }],
    testes: [['Trendelenburg', 'Positivo à direita'], ['Marcha', 'Com bengala, cadência reduzida']] },
  entorse: { desc: 'Entorse de tornozelo esquerdo, grau II', cid: 'S93.4', regiao: 'tornozelo', eva: [5, 1],
    escala: { nome: 'FAAM AVD', max: 100, melhor: 'maior', unidade: '%', ini: 58, fim: 90 },
    gonio: [{ art: 'Tornozelo E', mov: 'Dorsiflexão', ref: 20, ini: 8, fim: 17 }],
    testes: [['Gaveta anterior', 'Levemente positivo'], ['Y-balance', 'Assimetria de 9 cm']] },
  tendpatelar: { desc: 'Tendinopatia patelar à esquerda', cid: 'M76.5', regiao: 'joelho', eva: [5, 2],
    escala: { nome: 'VISA-P', max: 100, melhor: 'maior', unidade: ' pts', ini: 55, fim: 79 },
    gonio: [{ art: 'Joelho E', mov: 'Flexão', ref: 140, ini: 126, fim: 138 }],
    testes: [['Agachamento em declive', 'Dor 5/10'], ['Palpação do polo inferior', 'Dolorosa']] },
  manguito: { desc: 'Pós-operatório de reparo do manguito rotador direito, 10ª semana', cid: 'M75.1', regiao: 'ombro', eva: [6, 3],
    escala: { nome: 'UCLA', max: 35, melhor: 'maior', unidade: ' pts', ini: 14, fim: 25 },
    gonio: [{ art: 'Ombro D', mov: 'Flexão', ref: 180, ini: 80, fim: 136 }, { art: 'Ombro D', mov: 'Rotação externa', ref: 90, ini: 10, fim: 40 }],
    testes: [['Jobe', 'Não testado, protocolo pós-operatório'], ['Força de RE', 'Grau 3+']] },
  tunel: { desc: 'Síndrome do túnel do carpo à direita', cid: 'G56.0', regiao: 'punho', eva: [4, 1],
    escala: { nome: 'Boston, sintomas', max: 5, melhor: 'menor', unidade: '', ini: 3.4, fim: 1.8 },
    gonio: [{ art: 'Punho D', mov: 'Extensão', ref: 70, ini: 50, fim: 66 }],
    testes: [['Phalen', 'Positivo em 40 s'], ['Tinel no carpo', 'Positivo']] },
  fascite: { desc: 'Fascite plantar à esquerda', cid: 'M72.2', regiao: 'tornozelo', eva: [7, 2],
    escala: { nome: 'FFI, dor', max: 100, melhor: 'menor', unidade: '%', ini: 64, fim: 28 },
    gonio: [{ art: 'Tornozelo E', mov: 'Dorsiflexão', ref: 20, ini: 9, fim: 16 }],
    testes: [['Windlass', 'Positivo'], ['Palpação do calcâneo medial', 'Dolorosa']] },
  instpatelar: { desc: 'Instabilidade patelar à direita', cid: 'M22.0', regiao: 'joelho', eva: [4, 1],
    escala: { nome: 'Kujala', max: 100, melhor: 'maior', unidade: ' pts', ini: 62, fim: 84 },
    gonio: [{ art: 'Joelho D', mov: 'Flexão', ref: 140, ini: 118, fim: 136 }],
    testes: [['Apreensão patelar', 'Positivo'], ['Ângulo Q', '19°']] },
  epicondilite: { desc: 'Epicondilite lateral do cotovelo direito', cid: 'M77.1', regiao: 'cotovelo', eva: [6, 2],
    escala: { nome: 'PRTEE', max: 100, melhor: 'menor', unidade: '%', ini: 58, fim: 30 },
    gonio: [{ art: 'Punho D', mov: 'Flexão', ref: 80, ini: 62, fim: 76 }],
    testes: [['Cozen', 'Positivo'], ['Mill', 'Positivo'], ['Preensão manual', '22 kgf (E: 38 kgf)']] },
  lombalgia: { desc: 'Lombalgia mecânica inespecífica', cid: 'M54.5', regiao: 'coluna', eva: [6, 2],
    escala: { nome: 'Oswestry', max: 100, melhor: 'menor', unidade: '%', ini: 34, fim: 14 },
    gonio: [{ art: 'Quadril D', mov: 'Elevação da perna estendida', ref: 80, ini: 58, fim: 76 }],
    testes: [['Lasègue', 'Negativo'], ['Instabilidade em prono', 'Positivo']] },
  impacto: { desc: 'Síndrome do impacto do ombro direito', cid: 'M75.4', regiao: 'ombro', eva: [5, 1],
    escala: { nome: 'SPADI', max: 100, melhor: 'menor', unidade: '%', ini: 44, fim: 18 },
    gonio: [{ art: 'Ombro D', mov: 'Abdução', ref: 180, ini: 130, fim: 172 }],
    testes: [['Neer', 'Positivo'], ['Arco doloroso', 'Entre 70° e 110°']] },
};

/* Textos de evolução por região: {eva}, {g0}, {g1} são substituídos pela medida da sessão. */
const SOAP = {
  ombro: {
    s: ['Refere dor {eva}/10 ao elevar o braço para pentear o cabelo. Dormiu melhor sobre o lado afetado.', 'Relata rigidez matinal de cerca de 20 minutos. Dor {eva}/10 ao vestir camisa.', 'Alcançou a prateleira alta do armário com dor {eva}/10. Fez os exercícios de casa em 5 de 7 dias.'],
    o: ['ADM ativa: {m0} {g0}°, {m1} {g1}°. Sem edema. Ritmo escapuloumeral com compensação leve.', 'ADM ativa: {m0} {g0}°, {m1} {g1}°. Força de rotadores externos grau 4-.'],
    a: ['Ganho progressivo de ADM, tolerando mobilização grau III. Boa adesão.', 'Evolução dentro do esperado para a fase. Dor noturna em redução.'],
    p: ['Mobilização glenoumeral grau III posterior e inferior, alongamento de cápsula posterior, fortalecimento de RE com faixa, crioterapia 10 min.', 'Manter mobilização, progredir carga de RE, incluir controle escapular em cadeia fechada.'],
  },
  joelho: {
    s: ['Refere dor {eva}/10 ao descer escadas. Sem falseio na semana.', 'Relata dor {eva}/10 após caminhada de 30 minutos. Subiu escadas sem apoio.', 'Sem queixas de instabilidade. Dor {eva}/10 no fim do dia.'],
    o: ['ADM: {m0} {g0}°. Sem derrame. Agachamento unipodal com valgo dinâmico leve.', 'ADM: {m0} {g0}°. Força de quadríceps grau 4+, perimetria 1 cm abaixo do contralateral.'],
    a: ['Melhora de controle neuromuscular e de força. Liberado para progredir carga.', 'Evolução favorável, déficit de força residual em cadeia aberta.'],
    p: ['Fortalecimento de quadríceps e glúteo médio, propriocepção em base instável, bicicleta 10 min.', 'Progredir agachamento unipodal, exercícios pliométricos de baixo impacto, gelo se dor > 4.'],
  },
  coluna: {
    s: ['Refere dor lombar {eva}/10, sem irradiação nesta semana.', 'Dor {eva}/10 ao permanecer sentado por mais de 1 hora no trabalho.', 'Relata dormir sem acordar por dor. Dor {eva}/10 ao calçar sapatos.'],
    o: ['{m0}: {g0}°. Sem sinais neurológicos novos. Boa ativação do transverso abdominal.', '{m0}: {g0}°. Flexão de tronco com redução de compensação.'],
    a: ['Centralização dos sintomas, melhora funcional progressiva.', 'Boa resposta ao controle motor, manter progressão.'],
    p: ['Controle motor lombopélvico, mobilização neural, educação em dor, orientações ergonômicas.', 'Progredir estabilização em quatro apoios e ponte unilateral, manter mobilização neural.'],
  },
  cervical: {
    s: ['Cefaleia 1 vez na semana. Dor cervical {eva}/10 no fim do expediente.', 'Refere dor {eva}/10 e menos tensão em trapézio superior.'],
    o: ['{m0}: {g0}°, {m1}: {g1}°. Pontos-gatilho em trapézio superior à direita.', '{m0}: {g0}°, {m1}: {g1}°. Flexão craniocervical melhor sustentada.'],
    a: ['Redução de dor e ganho de mobilidade, boa resposta à terapia manual.', 'Evolução favorável, foco em resistência dos flexores profundos.'],
    p: ['Liberação miofascial, mobilização de cervical alta, treino de flexores profundos, pausas ativas no trabalho.', 'Fortalecimento escapular, manter treino craniocervical, revisar posto de trabalho.'],
  },
  quadril: {
    s: ['Refere dor {eva}/10 ao levantar da cadeira. Caminhando dentro de casa sem bengala.', 'Dor {eva}/10, sem dor noturna. Segue as precauções de luxação.'],
    o: ['{m0}: {g0}°, {m1}: {g1}°. Marcha com bengala, Trendelenburg leve. Ferida operatória cicatrizada.', '{m0}: {g0}°, {m1}: {g1}°. Força de abdutores grau 3+.'],
    a: ['Evolução adequada para a 6ª semana, respeitando precauções.', 'Ganho funcional na marcha, abdutores ainda fracos.'],
    p: ['Fortalecimento de abdutores e extensores dentro das precauções, treino de marcha, transferências.', 'Progredir marcha sem dispositivo em terreno plano, escada com corrimão.'],
  },
  tornozelo: {
    s: ['Refere dor {eva}/10 ao correr 2 km. Sem novos entorses.', 'Dor {eva}/10 ao acordar, primeiros passos mais leves.'],
    o: ['{m0}: {g0}°. Edema residual discreto em maléolo lateral.', '{m0}: {g0}°. Equilíbrio unipodal 25 s de olhos abertos.'],
    a: ['Melhora de mobilidade e de controle postural.', 'Evolução favorável, iniciar retorno gradual à corrida.'],
    p: ['Mobilização talocrural, propriocepção, fortalecimento de fibulares, liberação de panturrilha.', 'Progredir saltos e mudança de direção, manter alongamentos.'],
  },
  punho: {
    s: ['Parestesia noturna 2 vezes na semana. Dor {eva}/10.', 'Refere menos formigamento ao digitar. Dor {eva}/10.'],
    o: ['{m0}: {g0}°. Phalen positivo em 50 s.', '{m0}: {g0}°. Preensão manual 26 kgf.'],
    a: ['Redução de sintomas neurais, boa resposta ao deslizamento.', 'Evolução favorável.'],
    p: ['Deslizamento neural do mediano, mobilização do carpo, orientação de órtese noturna.', 'Manter deslizamento, fortalecimento de preensão leve.'],
  },
  cotovelo: {
    s: ['Dor {eva}/10 ao segurar a xícara. Trabalho no computador tolerado.', 'Refere dor {eva}/10 ao carregar sacolas.'],
    o: ['{m0}: {g0}°. Cozen positivo, menos doloroso.', '{m0}: {g0}°. Preensão sem dor até 28 kgf.'],
    a: ['Tendinopatia em melhora com carga excêntrica.', 'Boa tolerância à progressão de carga.'],
    p: ['Excêntrico de extensores de punho, liberação miofascial, orientação de carga.', 'Progredir carga isotônica, treino de preensão funcional.'],
  },
};

const PIL_EX = [
  ['Reformer', 'Footwork', 'RRB', '2x10'], ['Reformer', 'Hundred', 'B', '1x100'], ['Reformer', 'Bridging', 'RB', '2x8'], ['Reformer', 'Long stretch', 'B', '2x6'],
  ['Reformer', 'Elephant', 'RB', '2x8'], ['Reformer', 'Knee stretch', 'B', '2x8'], ['Reformer', 'Feet in straps', 'B', '2x10'], ['Reformer', 'Side splits', 'Y', '2x8'],
  ['Cadillac', 'Roll down com barra', 'B', '2x6'], ['Cadillac', 'Leg springs', 'BY', '2x10'], ['Cadillac', 'Push through', 'Y', '2x6'], ['Cadillac', 'Breathing', 'B', '1x8'],
  ['Chair', 'Footwork na chair', 'R', '2x10'], ['Chair', 'Pumping unilateral', 'B', '2x8'], ['Chair', 'Mountain climb', 'B', '2x6'], ['Chair', 'Seated mermaid', 'Y', '2x6'],
  ['Barrel', 'Swan no barrel', '', '2x6'], ['Barrel', 'Side stretch', '', '2x6'],
  ['Solo', 'Ponte com bola', '', '2x10'], ['Solo', 'Swimming', '', '2x20'], ['Solo', 'Side kick', '', '2x10'], ['Solo', 'Spine stretch forward', '', '2x6'],
];
const PIL_OBS = ['Boa execução, controle lombopélvico adequado.', 'Leve cansaço no fim da aula, reduzida a carga do footwork.', 'Sem queixas.', 'Progressão de mola no footwork.', 'Trabalhada respiração lateral, melhor coordenação.', 'Relatou dor lombar leve ao chegar, aliviou com mobilidade.', 'Boa evolução de equilíbrio no Chair.'];

export const EXERCICIOS = [
  { id: 'ex-pendular', nome: 'Pendular de Codman', regiao: 'ombro', descricao: 'Tronco inclinado, braço solto, faça círculos pequenos com o peso do corpo, sem usar o ombro.', series: 3, reps: '30 s', freq: '2x ao dia' },
  { id: 'ex-bastao', nome: 'Flexão de ombro com bastão', regiao: 'ombro', descricao: 'Deitado de costas, segure o bastão com as duas mãos e leve acima da cabeça até sentir alongar.', series: 3, reps: '10', freq: '1x ao dia' },
  { id: 'ex-re-faixa', nome: 'Rotação externa com faixa elástica sem látex', regiao: 'ombro', descricao: 'Cotovelo junto ao corpo a 90°, gire o antebraço para fora devagar e volte em 3 segundos.', series: 3, reps: '12', freq: 'dia sim, dia não' },
  { id: 'ex-parede', nome: 'Deslizamento na parede', regiao: 'ombro', descricao: 'De frente para a parede, deslize as mãos para cima até o limite sem dor forte.', series: 2, reps: '10', freq: '1x ao dia' },
  { id: 'ex-crossbody', nome: 'Alongamento da cápsula posterior', regiao: 'ombro', descricao: 'Leve o braço cruzado à frente do peito com a outra mão. Mantenha sem dor aguda.', series: 3, reps: '30 s', freq: '2x ao dia' },
  { id: 'ex-isoquad', nome: 'Isometria de quadríceps com toalha', regiao: 'joelho', descricao: 'Toalha enrolada sob o joelho, empurre para baixo contraindo a coxa por 5 segundos.', series: 3, reps: '10', freq: '2x ao dia' },
  { id: 'ex-agach', nome: 'Agachamento parcial na parede (0 a 60°)', regiao: 'joelho', descricao: 'Costas apoiadas, desça até o ângulo combinado, joelhos alinhados com os pés.', series: 3, reps: '12', freq: '1x ao dia' },
  { id: 'ex-ponte', nome: 'Ponte glútea', regiao: 'quadril', descricao: 'Deitado, joelhos dobrados, eleve o quadril contraindo glúteos. Mantenha 3 segundos.', series: 3, reps: '12', freq: '1x ao dia' },
  { id: 'ex-step', nome: 'Subida no degrau de 15 cm', regiao: 'joelho', descricao: 'Suba com a perna tratada, sem deixar o joelho cair para dentro, e desça devagar.', series: 3, reps: '10', freq: 'dia sim, dia não' },
  { id: 'ex-unipodal', nome: 'Equilíbrio em um pé', regiao: 'joelho', descricao: 'Perto de um apoio, fique em um pé com o joelho levemente dobrado.', series: 3, reps: '30 s', freq: '1x ao dia' },
  { id: 'ex-birddog', nome: 'Perdigueiro (quatro apoios)', regiao: 'coluna', descricao: 'Estenda braço e perna opostos sem girar o quadril. Volte devagar.', series: 3, reps: '8 cada lado', freq: '1x ao dia' },
  { id: 'ex-transverso', nome: 'Ativação do transverso abdominal', regiao: 'coluna', descricao: 'Deitado, puxe o umbigo levemente para dentro e respire normalmente por 10 segundos.', series: 3, reps: '10', freq: '2x ao dia' },
  { id: 'ex-isquios', nome: 'Alongamento de posteriores com faixa', regiao: 'coluna', descricao: 'Deitado, eleve a perna estendida com a faixa até sentir alongar atrás da coxa.', series: 3, reps: '30 s', freq: '1x ao dia' },
  { id: 'ex-openbook', nome: 'Mobilidade torácica (livro aberto)', regiao: 'coluna', descricao: 'Deitado de lado, joelhos dobrados, abra o braço de cima acompanhando com o olhar.', series: 2, reps: '10 cada lado', freq: '1x ao dia' },
  { id: 'ex-chintuck', nome: 'Retração cervical', regiao: 'cervical', descricao: 'Sentado com a coluna alta, leve o queixo para trás como fazendo papada. Mantenha 5 segundos.', series: 3, reps: '10', freq: '3x ao dia' },
  { id: 'ex-abducao', nome: 'Abdução de quadril deitado de lado', regiao: 'quadril', descricao: 'Travesseiro entre os joelhos ao virar. Eleve a perna de cima sem girar o pé para dentro.', series: 3, reps: '10', freq: '1x ao dia' },
  { id: 'ex-sentar', nome: 'Sentar e levantar da cadeira', regiao: 'quadril', descricao: 'Cadeira firme e alta, sem cruzar as pernas. Levante sem usar as mãos se conseguir.', series: 3, reps: '8', freq: '1x ao dia' },
  { id: 'ex-panturrilha', nome: 'Elevação de calcanhar', regiao: 'tornozelo', descricao: 'Apoiado na parede, suba na ponta dos pés e desça em 3 segundos.', series: 3, reps: '15', freq: '1x ao dia' },
  { id: 'ex-alfabeto', nome: 'Alfabeto com o pé', regiao: 'tornozelo', descricao: 'Sentado, escreva as letras do alfabeto no ar com o pé.', series: 2, reps: 'A a Z', freq: '2x ao dia' },
  { id: 'ex-garrafa', nome: 'Rolagem plantar com garrafa gelada', regiao: 'tornozelo', descricao: 'Role a sola do pé sobre uma garrafa gelada por 2 minutos.', series: 1, reps: '2 min', freq: '2x ao dia' },
  { id: 'ex-neural', nome: 'Deslizamento neural do mediano', regiao: 'punho', descricao: 'Braço aberto, estenda punho e dedos enquanto inclina a cabeça para o lado oposto.', series: 2, reps: '10', freq: '2x ao dia' },
  { id: 'ex-excentrico', nome: 'Excêntrico de extensores do punho', regiao: 'cotovelo', descricao: 'Com peso de 1 kg, desça o punho devagar em 4 segundos. Suba com ajuda da outra mão.', series: 3, reps: '15', freq: '1x ao dia' },
];

const FIRST_F = ['Adriana', 'Aline', 'Amanda', 'Bruna', 'Carla', 'Carolina', 'Cecília', 'Débora', 'Elaine', 'Elisa', 'Fabiana', 'Flávia', 'Gabriela', 'Giovana', 'Heloísa', 'Ingrid', 'Jéssica', 'Joana', 'Kátia', 'Laura', 'Letícia', 'Lívia', 'Luana', 'Mariana', 'Mônica', 'Paula', 'Priscila', 'Raquel', 'Regina', 'Sabrina', 'Sílvia', 'Simone', 'Tatiana', 'Valéria', 'Vanessa', 'Yasmin', 'Rosana', 'Marta', 'Teresa', 'Viviane'];
const FIRST_M = ['André', 'Bruno', 'Caio', 'Daniel', 'Diego', 'Fábio', 'Felipe', 'Gustavo', 'Henrique', 'Igor', 'Leandro', 'Lucas', 'Marcelo', 'Mateus', 'Nelson', 'Pedro', 'Renato', 'Ricardo', 'Sérgio', 'Vinícius', 'Wagner', 'Roberto'];
const LAST = ['Alves', 'Andrade', 'Araújo', 'Barbosa', 'Bezerra', 'Cavalcanti', 'Correia', 'Cunha', 'Dias', 'Esteves', 'Fagundes', 'Farias', 'Fonseca', 'Guimarães', 'Lacerda', 'Leal', 'Macedo', 'Medeiros', 'Mendonça', 'Moraes', 'Nogueira', 'Pacheco', 'Peixoto', 'Queiroz', 'Rezende', 'Sales', 'Teixeira', 'Valente', 'Xavier', 'Zanetti', 'Batista', 'Coelho'];
const RESTR_PIL = [
  ['restricao', 'Hérnia discal lombar: evitar flexão de tronco com carga'],
  ['restricao', 'Hipertensão controlada: aferir pressão antes da aula'],
  ['restricao', 'Condromalácia patelar: evitar agachamento profundo'],
  ['restricao', 'Prótese mamária recente: evitar decúbito ventral por 60 dias'],
  ['alergia', 'Esparadrapo e adesivos (não aplicar bandagem)'],
  ['alergia', 'Látex'],
];

export function seed() {
  const R = mulberry32(20261210 + parseKey(TODAY).getDate());
  const pick = (a) => a[Math.floor(R() * a.length)];
  const chance = (p) => R() < p;
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const hex = (n = 64) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(R() * 16)]).join('');

  const todayDow = dow(TODAY);
  const wd = (off) => (((todayDow - 1 + off) % 5) + 5) % 5 + 1; // anel de dias úteis a partir de hoje
  const firstOfMonth = `${monthKey(TODAY)}-01`;
  const prevMonthFirst = (() => { const d = parseKey(firstOfMonth); d.setMonth(d.getMonth() - 1); return dateKey(d); })();
  const winStart = diffDays(firstOfMonth, addDays(TODAY, -14)) < 0 ? addDays(TODAY, -14) : firstOfMonth;
  const winEnd = addDays(TODAY, 21);

  const profissionais = [
    { id: 'u-helena', nome: 'Helena Prado', funcao: 'Fisioterapeuta', crefito: 'CREFITO-3/112457-F', area: 'Ortopedia e pós-operatório', sala: 'b1', modalidades: ['fisio'] },
    { id: 'u-rafael', nome: 'Rafael Antunes', funcao: 'Fisioterapeuta', crefito: 'CREFITO-3/198230-F', area: 'Fisioterapia esportiva', sala: 'b2', modalidades: ['fisio'] },
    { id: 'u-camila', nome: 'Camila Torres', funcao: 'Fisioterapeuta e instrutora de Pilates', crefito: 'CREFITO-3/205611-F', area: 'Coluna e Pilates clínico', sala: 'b3', modalidades: ['fisio', 'pilates'] },
    { id: 'u-bianca', nome: 'Bianca Lemos', funcao: 'Fisioterapeuta e instrutora de Pilates', crefito: 'CREFITO-3/231004-F', area: 'Pilates', sala: 'est', modalidades: ['pilates'] },
  ];
  const salas = [
    { id: 'b1', nome: 'Box 1', tipo: 'fisio' },
    { id: 'b2', nome: 'Box 2', tipo: 'fisio' },
    { id: 'b3', nome: 'Box 3', tipo: 'fisio' },
    { id: 'est', nome: 'Estúdio', tipo: 'pilates', aparelhos: APARELHOS },
  ];
  const GRADE = {
    'u-helena': ['07:00', '08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00'],
    'u-rafael': ['12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'],
    'u-camila': ['08:00', '09:00', '10:00', '11:00'],
  };
  const salaDe = (profId) => profissionais.find((p) => p.id === profId).sala;

  /* ---------- Turmas fixas de Pilates ---------- */
  const turmas = [];
  for (let d = 1; d <= 5; d++) {
    for (const h of ['07:00', '08:00', '09:00', '10:00', '11:00', '17:00', '18:00', '19:00', '20:00']) {
      turmas.push({ id: `t${d}${h.slice(0, 2)}`, dia: d, hora: h, instrutorId: ['17:00', '18:00', '19:00'].includes(h) ? 'u-camila' : 'u-bianca', cap: h === '07:00' || h === '11:00' ? 3 : 4, nome: h === '11:00' ? 'Pilates clínico' : 'Pilates', alunos: [], lock: false });
    }
  }
  for (const h of ['08:00', '09:00', '10:00']) turmas.push({ id: `t6${h.slice(0, 2)}`, dia: 6, hora: h, instrutorId: 'u-bianca', cap: 4, nome: 'Pilates', alunos: [], lock: false });
  const turma = (dia, hora) => turmas.find((t) => t.dia === dia && t.hora === hora);

  /* ---------- Pacientes ---------- */
  const pacientes = [];
  let telSeq = 101;
  const fakeCpf = () => `***.${ri(100, 999)}.${ri(100, 999)}-**`;
  const nascFor = (age) => `${parseKey(TODAY).getFullYear() - age}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`;
  const slug = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(' ');
  const mk = (p) => {
    const s = slug(p.nome);
    const base = {
      tel: `(11) 95555-0${telSeq++}`,
      email: `${s[0]}.${s[s.length - 1]}@exemplo.com`,
      cpf: fakeCpf(),
      alergias: [], restricoes: [], alertas: [],
      convenio: 'Particular',
      criadoEm: addDays(TODAY, -ri(20, 400)),
    };
    const obj = Object.assign(base, p);
    if (obj.idade && !obj.nasc) obj.nasc = nascFor(obj.idade);
    delete obj.idade;
    pacientes.push(obj);
    return obj;
  };

  // Pacientes com história clínica escrita à mão (os demais são gerados abaixo).
  const H = [
    { id: 'p-marina', nome: 'Marina Costa', sexo: 'F', nasc: '1992-03-14', modalidade: 'hibrido', cond: 'lca', profId: 'u-helena',
      alergias: ['Dipirona'], restricoes: ['Evitar pivô e rotação com o pé fixo até a liberação do ortopedista, prevista para janeiro'],
      fisio: { prof: 'u-helena', hora: '08:00', dias: [1, 3], semanas: 8, pacote: 10 }, pilates: { turmas: [[0, '18:00'], [2, '18:00']], venc: 10 },
      objetivo: 'Voltar a jogar vôlei de praia', origem: 'Indicação do Dr. Sérgio Mattos (ortopedista)' },
    { id: 'p-joao', nome: 'João Batista Ferreira', sexo: 'M', nasc: '1959-08-02', modalidade: 'fisio', cond: 'capsulite', profId: 'u-camila',
      alergias: ['Látex: usar faixas e luvas sem látex'], restricoes: [], alertas: ['Diabetes tipo 2: medir glicemia capilar se houver tontura ou sudorese', 'Hipertensão controlada'],
      fisio: { prof: 'u-camila', hora: '10:00', dias: [0, 1, 3], semanas: 4.5, pacote: 20 }, objetivo: 'Conseguir pentear o cabelo e dirigir sem dor', origem: 'Google' },
    { id: 'p-carlos', nome: 'Carlos Eduardo Nunes', sexo: 'M', nasc: '1981-05-21', modalidade: 'fisio', cond: 'hernia', profId: 'u-camila',
      restricoes: ['Evitar flexão de tronco com carga'], fisio: { prof: 'u-camila', hora: '08:00', dias: [0, 2], semanas: 5, pacote: 10 },
      objetivo: 'Voltar a correr 5 km', origem: 'Convênio de reembolso', convenio: 'Reembolso SulAmérica' },
    { id: 'p-fernanda', nome: 'Fernanda Lima', sexo: 'F', nasc: '1985-11-09', modalidade: 'hibrido', cond: 'cervical', profId: 'u-camila',
      fisio: { prof: 'u-camila', hora: '09:00', dias: [0, 3], semanas: 3, pacote: 10 }, pilates: { turmas: [[1, '19:00'], [4, '19:00']], venc: 15 },
      objetivo: 'Trabalhar sem dor de cabeça no fim do dia', origem: 'Instagram' },
    { id: 'p-lucia', nome: 'Lúcia Helena Barros', sexo: 'F', nasc: '1960-01-27', modalidade: 'hibrido', cond: 'gonartrose', profId: 'u-camila',
      alertas: ['Hipertensão: aferir pressão antes de exercícios'], fisio: { prof: 'u-camila', hora: '11:00', dias: [0, 2], semanas: 6, pacote: 10 },
      pilates: { turmas: [[1, '11:00'], [4, '11:00']], venc: 5 }, objetivo: 'Caminhar com os netos no parque', origem: 'Indicação de paciente' },
    { id: 'p-luiz', nome: 'Luiz Henrique Matos', sexo: 'M', nasc: '1954-06-30', modalidade: 'fisio', cond: 'atq', profId: 'u-helena',
      alergias: ['Penicilina'], restricoes: ['Precauções de luxação: não flexionar o quadril acima de 90°, não cruzar as pernas, não girar a perna para dentro'],
      alertas: ['Usa anticoagulante (rivaroxabana): evitar terapia manual vigorosa'], fisio: { prof: 'u-helena', hora: '09:00', dias: [0, 2, 4], semanas: 3, pacote: 20 },
      objetivo: 'Andar sem bengala', origem: 'Hospital (alta pós-cirúrgica)' },
    { id: 'p-rodrigo', nome: 'Rodrigo Almeida', sexo: 'M', nasc: '1988-02-11', modalidade: 'fisio', cond: 'entorse', profId: 'u-rafael',
      fisio: { prof: 'u-rafael', hora: '19:00', dias: [0, 2], semanas: 3, pacote: 10 }, objetivo: 'Correr a meia maratona de abril', origem: 'Assessoria de corrida' },
    { id: 'p-gabriel', nome: 'Gabriel Souza', sexo: 'M', nasc: '2002-09-18', modalidade: 'fisio', cond: 'tendpatelar', profId: 'u-rafael',
      fisio: { prof: 'u-rafael', hora: '18:00', dias: [1, 3], semanas: 4, pacote: 10 }, objetivo: 'Treinar vôlei sem dor', origem: 'Clube' },
    { id: 'p-thiago', nome: 'Thiago Moreira', sexo: 'M', nasc: '1993-04-04', modalidade: 'fisio', cond: 'manguito', profId: 'u-helena',
      restricoes: ['Sem carga acima de 1 kg no ombro direito até a 12ª semana'], fisio: { prof: 'u-helena', hora: '11:00', dias: [0, 2, 4], semanas: 6, pacote: 20 },
      objetivo: 'Voltar à academia', origem: 'Indicação do cirurgião' },
    { id: 'p-vitoria', nome: 'Vitória Albuquerque', sexo: 'F', nasc: '1990-12-01', modalidade: 'fisio', cond: 'tunel', profId: 'u-rafael',
      fisio: { prof: 'u-rafael', hora: '13:00', dias: [0, 3], semanas: 2, pacote: 10 }, objetivo: 'Digitar sem formigamento', origem: 'Google' },
    { id: 'p-marcio', nome: 'Márcio Dantas', sexo: 'M', nasc: '1976-07-15', modalidade: 'fisio', cond: 'fascite', profId: 'u-helena',
      fisio: { prof: 'u-helena', hora: '07:00', dias: [0, 3], semanas: 4, pacote: 10 }, objetivo: 'Caminhar 1 hora sem dor', origem: 'Indicação' },
    { id: 'p-isabela', nome: 'Isabela Freitas', sexo: 'F', nasc: '2004-03-22', modalidade: 'fisio', cond: 'instpatelar', profId: 'u-helena',
      fisio: { prof: 'u-helena', hora: '15:00', dias: [1, 3], semanas: 5, pacote: 10 }, objetivo: 'Dançar sem medo de o joelho sair', origem: 'Instagram' },
    { id: 'p-eduardo', nome: 'Eduardo Kenji Tanaka', sexo: 'M', nasc: '1971-10-05', modalidade: 'hibrido', cond: 'epicondilite', profId: 'u-rafael',
      fisio: { prof: 'u-rafael', hora: '17:00', dias: [1, 3], semanas: 3, pacote: 10 }, pilates: { turmas: [[0, '18:00'], [2, '18:00']], venc: 10 },
      objetivo: 'Jogar tênis no fim de semana', origem: 'Indicação' },
    { id: 'p-analuiza', nome: 'Ana Luiza Rocha', sexo: 'F', nasc: '1997-05-30', modalidade: 'pilates', restricoes: ['Gestante de 24 semanas: evitar decúbito dorsal por mais de 2 minutos e decúbito ventral'],
      pilates: { turmas: [[0, '17:00'], [2, '17:00']], venc: 5 }, objetivo: 'Preparar o corpo para a gestação e o parto', origem: 'Indicação da obstetra' },
    { id: 'p-beatriz', nome: 'Beatriz Sampaio', sexo: 'F', nasc: '1974-02-17', modalidade: 'pilates', restricoes: ['Osteopenia: evitar flexão de coluna e torções com carga'],
      pilates: { turmas: [[0, '17:00'], [2, '17:00']], venc: 10 }, objetivo: 'Fortalecer e prevenir quedas', origem: 'Google' },
    { id: 'p-tereza', nome: 'Tereza Cristina Duarte', sexo: 'F', nasc: '1963-09-12', modalidade: 'pilates',
      alertas: ['Marcapasso: não usar eletroterapia, ultrassom ou diatermia'], restricoes: ['Escoliose leve: evitar inclinação lateral com carga à esquerda'],
      pilates: { turmas: [[0, '17:00'], [3, '09:00']], venc: 15 }, objetivo: 'Melhorar a postura', origem: 'Indicação' },
    { id: 'p-renata', nome: 'Renata Vasconcelos', sexo: 'F', nasc: '1979-08-08', modalidade: 'pilates', pilates: { turmas: [[0, '18:00'], [2, '18:00'], [4, '18:00']], venc: 5 },
      objetivo: 'Condicionamento e flexibilidade', origem: 'Instagram' },
    { id: 'p-antonio', nome: 'Antônio Carlos Pires', sexo: 'M', nasc: '1956-11-23', modalidade: 'pilates', alertas: ['Hipertensão: aferir pressão antes da aula; acima de 160 x 100 não realizar'],
      pilates: { turmas: [[0, '18:00'], [2, '18:00']], venc: 10 }, objetivo: 'Manter mobilidade e equilíbrio', origem: 'Indicação do cardiologista' },
    { id: 'p-sofia', nome: 'Sofia Martins', sexo: 'F', nasc: '1995-06-06', modalidade: 'pilates', pilates: { turmas: [[1, '08:00'], [3, '08:00']], venc: 10 }, objetivo: 'Aliviar tensão do trabalho', origem: 'Google' },
    { id: 'p-larissa', nome: 'Larissa Monteiro', sexo: 'F', nasc: '1999-01-19', modalidade: 'pilates', pilates: { turmas: [[0, '07:00'], [2, '07:00']], venc: 5 }, objetivo: 'Força de core para corrida', origem: 'Instagram' },
    { id: 'p-claudia', nome: 'Cláudia Ribeiro', sexo: 'F', nasc: '1982-04-28', modalidade: 'pilates', pilates: { turmas: [[1, '19:00'], [3, '19:00']], venc: 15 }, objetivo: 'Postura e dor lombar ocasional', origem: 'Indicação' },
    { id: 'p-daniela', nome: 'Daniela Cardoso', sexo: 'F', nasc: '1987-10-10', modalidade: 'pilates', pilates: { turmas: [[0, '20:00'], [2, '20:00']], venc: 5 }, objetivo: 'Condicionamento', origem: 'Google' },
    { id: 'p-natalia', nome: 'Natália Prestes', sexo: 'F', nasc: '1998-07-03', modalidade: 'pilates', pilates: { turmas: [[0, '10:00'], [2, '10:00']], venc: 10 }, objetivo: 'Flexibilidade para dança', origem: 'Instagram' },
    { id: 'p-paulo', nome: 'Paulo Roberto Siqueira', sexo: 'M', nasc: '1967-12-29', modalidade: 'pilates', restricoes: ['Pós-reabilitação lombar: progredir flexão com cautela'],
      pilates: { turmas: [[1, '07:00'], [3, '07:00']], venc: 5 }, objetivo: 'Manter os ganhos da reabilitação', origem: 'Veio da fisioterapia' },
    { id: 'p-otavio', nome: 'Otávio Mendes', sexo: 'M', nasc: '1984-03-03', modalidade: 'fisio', profId: 'u-camila', novo: true, objetivo: 'Dor no ombro direito ao trabalhar com os braços elevados', origem: 'Google' },
  ];

  // Ocupação: (prof|dia|hora) e turmas
  const fisioSlot = new Map();
  const lockedTurmas = new Set([turma(wd(0), '17:00').id, turma(wd(0), '18:00').id]);

  for (const h of H) {
    const c = h.cond ? COND[h.cond] : null;
    const p = mk({ ...h, condicao: c ? { desc: c.desc, cid: c.cid, regiao: c.regiao } : null });
    if (h.fisio) {
      p.fisio = { ...h.fisio, dias: h.fisio.dias.map(wd).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)) };
      for (const d of p.fisio.dias) fisioSlot.set(`${h.fisio.prof}|${d}|${h.fisio.hora}`, p.id);
    }
    if (h.pilates) {
      p.plano = { freq: h.pilates.turmas.length, venc: h.pilates.venc };
      for (const [off, hora] of h.pilates.turmas) turma(wd(off), hora).alunos.push(p.id);
    }
  }

  // Pacientes gerados: Pilates
  const usedNames = new Set(pacientes.map((p) => p.nome));
  const genName = (sexo) => {
    for (;;) {
      const n = `${pick(sexo === 'F' ? FIRST_F : FIRST_M)} ${pick(LAST)}`;
      if (!usedNames.has(n)) { usedNames.add(n); return n; }
    }
  };
  const PAIRS = [[1, 3], [2, 4], [3, 5], [1, 4], [2, 5], [1, 5]];
  const POP = { '07:00': 1, '08:00': 1.1, '09:00': 0.85, '10:00': 0.85, '11:00': 0.7, '17:00': 1.2, '18:00': 1.4, '19:00': 1.3, '20:00': 1 };
  const free = (t) => t && !lockedTurmas.has(t.id) && t.alunos.length < t.cap;
  for (let i = 0; i < 62; i++) {
    const sexo = chance(0.78) ? 'F' : 'M';
    const freqR = R();
    const freq = freqR < 0.2 ? 1 : freqR < 0.86 ? 2 : 3;
    let chosen = null, best = -1e9;
    for (let tries = 0; tries < 10; tries++) {
      const hora = pick(Object.keys(POP));
      let dias = freq === 1 ? [ri(1, 5)] : freq === 2 ? pick(PAIRS) : [1, 3, 5];
      if (freq === 1 && chance(0.18)) dias = [6];
      const ts = dias.map((d) => turma(d, d === 6 ? pick(['08:00', '09:00', '10:00']) : hora));
      if (!ts.every(free)) continue;
      const fill = ts.reduce((acc, t) => acc + t.alunos.length / t.cap, 0) / ts.length;
      const score = (POP[hora] || 1) - fill * 1.6 + R() * 0.25;
      if (score > best) { best = score; chosen = ts; }
    }
    if (!chosen) continue;
    const r = chance(0.22) ? pick(RESTR_PIL) : null;
    const p = mk({
      id: `p-g${pad(i + 1)}`, nome: genName(sexo), sexo, idade: ri(24, 72), modalidade: 'pilates',
      plano: { freq: chosen.length, venc: pick([5, 10, 10, 15]) },
      objetivo: pick(['Condicionamento', 'Postura', 'Flexibilidade', 'Prevenção de dor lombar', 'Fortalecimento']),
      origem: pick(['Google', 'Instagram', 'Indicação', 'Passou na frente']),
    });
    if (r) (r[0] === 'alergia' ? p.alergias : p.restricoes).push(r[1]);
    if (r && r[1].startsWith('Hipertensão')) { p.restricoes = []; p.alertas.push(r[1]); }
    for (const t of chosen) t.alunos.push(p.id);
  }
  // Turma das 19h de hoje: 3 fixos (um vai desmarcar)
  const t19 = turma(wd(0), '19:00');
  while (t19.alunos.length > 3) t19.alunos.pop();

  // Pacientes gerados: Fisioterapia
  const GEN_COND = ['lombalgia', 'impacto', 'entorse', 'tendpatelar', 'cervical', 'fascite', 'gonartrose', 'epicondilite', 'tunel', 'lombalgia', 'impacto'];
  const FISIO_PATTERNS = [[1, 3], [2, 4], [1, 3, 5], [2, 5], [1, 4], [3, 5]];
  for (let i = 0; i < 40; i++) {
    const prof = pick(['u-helena', 'u-helena', 'u-rafael', 'u-rafael', 'u-camila']);
    let slot = null;
    for (let tries = 0; tries < 40 && !slot; tries++) {
      const hora = pick(GRADE[prof]);
      const dias = pick(FISIO_PATTERNS);
      if (dias.every((d) => !fisioSlot.has(`${prof}|${d}|${hora}`))) slot = { hora, dias };
    }
    if (!slot) continue;
    const condKey = pick(GEN_COND);
    const c = COND[condKey];
    const sexo = chance(0.55) ? 'F' : 'M';
    const p = mk({
      id: `p-f${pad(i + 1)}`, nome: genName(sexo), sexo, idade: ri(19, 76), modalidade: 'fisio', cond: condKey, profId: prof,
      condicao: { desc: c.desc, cid: c.cid, regiao: c.regiao },
      fisio: { prof, hora: slot.hora, dias: slot.dias, semanas: ri(1, 7) + ri(0, 1) * 0.5, pacote: chance(0.7) ? 10 : 20 },
      objetivo: 'Reduzir a dor e voltar às atividades', origem: pick(['Google', 'Indicação', 'Médico', 'Instagram']),
    });
    if (chance(0.12)) p.alergias.push(pick(['Látex', 'Dipirona', 'Esparadrapo e adesivos']));
    for (const d of slot.dias) fisioSlot.set(`${prof}|${d}|${slot.hora}`, p.id);
  }

  /* ---------- Agenda de Fisioterapia ---------- */
  const agendamentos = [];
  const apptId = (date, prof, hora) => `a-${date.replace(/-/g, '')}-${prof.slice(2)}-${hora.replace(':', '')}`;
  const statusFor = (date, hora, dur = 50, kind = 'fisio') => {
    const delta = diffDays(TODAY, date);
    if (delta < 0) { const r = R(); return r < 0.9 ? 'realizado' : r < 0.95 ? 'faltou' : 'desmarcado'; }
    if (delta > 0) { if (delta === 1) return chance(0.5) ? 'confirmado' : 'agendado'; return chance(0.25) ? 'confirmado' : 'agendado'; }
    const s = toMin(hora), e = s + dur;
    if (e <= NOW_MIN) return kind === 'fisio' ? 'realizado' : (chance(0.95) ? 'realizado' : 'faltou');
    if (s <= NOW_MIN) return 'em_atendimento';
    if (s - NOW_MIN <= 30) return 'chegou';
    return chance(0.7) ? 'confirmado' : 'agendado';
  };

  for (const p of pacientes) {
    if (!p.fisio) continue;
    const startDate = addDays(TODAY, -Math.round(p.fisio.semanas * 7));
    p.inicio = startDate;
    let d = startDate;
    while (diffDays(d, winEnd) >= 0) {
      if (p.fisio.dias.includes(dow(d))) {
        let st = statusFor(d, p.fisio.hora);
        if (diffDays(TODAY, d) < 0 && diffDays(d, startDate) === 0) st = 'realizado';
        agendamentos.push({ id: apptId(d, p.fisio.prof, p.fisio.hora), pacienteId: p.id, profId: p.fisio.prof, sala: salaDe(p.fisio.prof), data: d, hora: p.fisio.hora, dur: 50, tipo: d === startDate ? 'avaliacao' : 'sessao', status: st });
      }
      d = addDays(d, 1);
    }
  }
  // Ajustes de narrativa para hoje
  const findA = (pid, date) => agendamentos.find((a) => a.pacienteId === pid && a.data === date);
  const setA = (pid, date, patch) => { const a = findA(pid, date); if (a) Object.assign(a, patch); };
  setA('p-joao', TODAY, { status: 'em_atendimento', checkinEm: isoAt(TODAY, '09:52') });
  setA('p-lucia', TODAY, { status: 'chegou', checkinEm: isoAt(TODAY, '10:31') });
  setA('p-carlos', TODAY, { status: 'realizado' });
  setA('p-fernanda', TODAY, { status: 'realizado' });
  setA('p-marina', addDays(TODAY, 1), { status: 'agendado' });
  agendamentos.push({ id: apptId(TODAY, 'u-camila', '14:00'), pacienteId: 'p-otavio', profId: 'u-camila', sala: 'b3', data: TODAY, hora: '14:00', dur: 60, tipo: 'avaliacao', status: 'confirmado' });
  for (const a of agendamentos) if (['realizado', 'em_atendimento', 'chegou'].includes(a.status) && !a.checkinEm) a.checkinEm = isoAt(a.data, a.hora);

  /* ---------- Aulas de Pilates (instâncias por data) ---------- */
  const aulas = [];
  const creditos = [];
  let credSeq = 1;
  const newCredito = (pid, origemAulaId, origemData, origemHora, criadoEm) => {
    const c = { id: `c${pad(credSeq++)}`, pacienteId: pid, origemAulaId, origemDesc: `${origemData}|${origemHora}`, criadoEm, validade: addDays(criadoEm, POLITICA.creditoValidadeDias), status: 'disponivel' };
    creditos.push(c);
    return c;
  };
  let d = winStart;
  while (diffDays(d, winEnd) >= 0) {
    const wdN = dow(d);
    for (const t of turmas.filter((x) => x.dia === wdN)) {
      const aula = { id: `k-${t.id}-${d.replace(/-/g, '')}`, turmaId: t.id, data: d, hora: t.hora, dur: 55, instrutorId: t.instrutorId, cap: t.cap, nome: t.nome, participantes: [] };
      for (const pid of t.alunos) {
        const st = statusFor(d, t.hora, 55, 'pilates');
        const part = { pacienteId: pid, tipo: 'fixo', status: st };
        if (st === 'desmarcado' && diffDays(TODAY, d) < 0) {
          part.desmarcadoEm = isoAt(addDays(d, -1), '19:30');
          if (chance(0.85)) part.creditoId = newCredito(pid, aula.id, d, t.hora, addDays(d, -1)).id;
          else part.foraDoPrazo = true;
        }
        aula.participantes.push(part);
      }
      aulas.push(aula);
    }
    d = addDays(d, 1);
  }
  const aulaOf = (date, hora) => aulas.find((a) => a.data === date && a.hora === hora);
  const ativos = (a) => a.participantes.filter((x) => x.status !== 'desmarcado');

  // Hoje 19h: uma aluna desmarcou de manhã, dentro do prazo
  {
    const a = aulaOf(TODAY, '19:00');
    if (a && a.participantes.length) {
      const part = a.participantes[a.participantes.length - 1];
      part.status = 'desmarcado'; part.desmarcadoEm = isoAt(TODAY, '08:12');
      part.creditoId = newCredito(part.pacienteId, a.id, TODAY, '19:00', TODAY).id;
    }
  }
  // Créditos com história: Marina (1 disponível), Sofia (vence em 3 dias)
  {
    const origem = addDays(TODAY, -9);
    creditos.push({ id: `c${pad(credSeq++)}`, pacienteId: 'p-marina', origemAulaId: null, origemDesc: `${origem}|18:00`, criadoEm: addDays(origem, -1), validade: addDays(origem, 29), status: 'disponivel', motivo: 'Viagem a trabalho' });
    const o2 = addDays(TODAY, -27);
    creditos.push({ id: `c${pad(credSeq++)}`, pacienteId: 'p-sofia', origemAulaId: null, origemDesc: `${o2}|08:00`, criadoEm: o2, validade: addDays(TODAY, 3), status: 'disponivel', motivo: 'Consulta médica' });
    const o3 = addDays(TODAY, -40);
    creditos.push({ id: `c${pad(credSeq++)}`, pacienteId: 'p-daniela', origemAulaId: null, origemDesc: `${o3}|20:00`, criadoEm: o3, validade: addDays(o3, 30), status: 'expirado' });
  }
  // Usa parte dos créditos antigos em reposições (passadas e futuras)
  for (const c of creditos) {
    if (c.status !== 'disponivel' || c.pacienteId === 'p-marina' || c.pacienteId === 'p-sofia') continue;
    if (diffDays(c.criadoEm, TODAY) < 2) continue;
    if (diffDays(c.validade, TODAY) > 0) { c.status = 'expirado'; continue; }
    if (!chance(0.65)) continue;
    const alvoIni = addDays(c.criadoEm, 2);
    const candidatos = aulas.filter((a) => diffDays(alvoIni, a.data) >= 0 && diffDays(a.data, c.validade) >= 0 && diffDays(a.data, addDays(TODAY, 10)) >= 0 && ativos(a).length < a.cap && !aulas.some((o) => o.data === a.data && o.participantes.some((x) => x.pacienteId === c.pacienteId)) && !(a.data === TODAY && ['17:00', '18:00', '19:00'].includes(a.hora)));
    if (!candidatos.length) continue;
    const alvo = pick(candidatos);
    const st = statusFor(alvo.data, alvo.hora, 55, 'pilates');
    alvo.participantes.push({ pacienteId: c.pacienteId, tipo: 'reposicao', status: st === 'desmarcado' ? 'realizado' : st, creditoId: c.id });
    c.status = 'usado'; c.usadoEm = alvo.id;
  }
  for (const a of aulas) for (const x of a.participantes) if (['realizado', 'em_atendimento', 'chegou'].includes(x.status)) x.checkinEm = isoAt(a.data, a.hora);

  /* ---------- Avaliações e medidas ---------- */
  const avaliacoes = [];
  const evolucoes = [];
  const lerp = (a, b, t) => a + (b - a) * t;
  const round1 = (v) => Math.round(v * 10) / 10;
  const signer = (profId, data, hora) => {
    const pr = profissionais.find((x) => x.id === profId);
    return { por: pr.nome, profId, crefito: pr.crefito, em: isoAt(data, hora), hash: hex() };
  };
  const plusMin = (hora, m) => { const t = toMin(hora) + m; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };

  for (const p of pacientes) {
    if (!p.fisio || !p.cond) continue;
    const c = COND[p.cond];
    const sess = agendamentos.filter((a) => a.pacienteId === p.id && a.status === 'realizado').sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    const n = sess.length;
    const total = Math.max(n + 3, 8);
    const ini = p.inicio;
    const reav = n >= 8 ? sess[Math.floor(n * 0.55)].data : null;
    const last = n >= 4 ? sess[n - 2].data : null;
    const prog = (k) => Math.min(1, (k + 1) / total);
    const pFim = prog(n - 1);
    const medida = (g, t) => round1(lerp(g.ini, g.fim, t));
    const gonio = c.gonio.map((g) => ({
      art: g.art, mov: g.mov, ref: g.ref, min: g.min ?? 0, unidade: '°',
      medidas: [{ data: ini, v: g.ini }, ...(reav ? [{ data: reav, v: Math.round(medida(g, pFim * 0.6)) }] : []), ...(last ? [{ data: last, v: Math.round(medida(g, pFim)) }] : [])],
    }));
    const e = c.escala;
    const escala = { nome: e.nome, max: e.max, melhor: e.melhor, unidade: e.unidade, medidas: [{ data: ini, v: e.ini }, ...(reav ? [{ data: reav, v: round1(lerp(e.ini, e.fim, pFim * 0.6)) }] : []), ...(last ? [{ data: last, v: round1(lerp(e.ini, e.fim, pFim)) }] : [])] };
    avaliacoes.push({
      id: `av-${p.id}`, pacienteId: p.id, profId: p.fisio.prof, data: ini, hora: p.fisio.hora, tipo: 'inicial',
      queixa: p.objetivo ? `Dor e limitação funcional. Objetivo do paciente: ${p.objetivo.toLowerCase()}.` : 'Dor e limitação funcional.',
      hda: hdaFor(p.cond),
      historico: p.alertas.length ? p.alertas.join('. ') + '.' : 'Nega comorbidades relevantes.',
      medicamentos: medsFor(p),
      eva: c.eva[0],
      testes: c.testes.map(([nome, resultado]) => ({ nome, resultado })),
      objetivos: objetivosFor(p.cond),
      plano: `${p.fisio.dias.length}x por semana, ${p.fisio.pacote} sessões, reavaliação a cada 10 sessões.`,
      gonio, escala, status: 'assinada', assinatura: signer(p.fisio.prof, ini, plusMin(p.fisio.hora, 55)), adendos: [],
    });

    const tpl = SOAP[c.regiao] || SOAP.coluna;
    sess.forEach((a, k) => {
      if (a.tipo === 'avaliacao') return;
      const t = prog(k);
      const eva = Math.max(0, Math.min(10, Math.round(lerp(c.eva[0], c.eva[1], t) + (chance(0.25) ? 1 : 0) - (chance(0.1) ? 1 : 0))));
      const g0 = c.gonio[0], g1 = c.gonio[1] || c.gonio[0];
      const fill = (s) => s.replace('{eva}', eva).replace('{m0}', g0.mov.toLowerCase()).replace('{g0}', Math.round(medida(g0, t))).replace('{m1}', g1.mov.toLowerCase()).replace('{g1}', Math.round(medida(g1, t)));
      evolucoes.push({
        id: `ev-${a.id}`, pacienteId: p.id, ref: a.id, tipo: 'fisio', profId: a.profId, data: a.data, hora: a.hora,
        conteudo: { s: fill(tpl.s[k % tpl.s.length]), o: fill(tpl.o[k % tpl.o.length]), a: tpl.a[k % tpl.a.length], p: tpl.p[k % tpl.p.length], eva },
        status: 'assinada', assinatura: signer(a.profId, a.data, plusMin(a.hora, 52)), adendos: [],
      });
    });
  }
  // Pendências de assinatura
  {
    const fer = evolucoes.find((e) => e.pacienteId === 'p-fernanda' && e.data === TODAY);
    if (fer) { fer.status = 'rascunho'; fer.assinatura = null; fer.conteudo.p = ''; }
    const lastRafael = evolucoes.filter((e) => e.profId === 'u-rafael' && diffDays(e.data, TODAY) > 0).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora)).slice(0, 2);
    for (const e of lastRafael) { e.status = 'rascunho'; e.assinatura = null; }
  }
  // Adendo de exemplo no prontuário do João
  {
    const ej = evolucoes.filter((e) => e.pacienteId === 'p-joao').slice(-3)[0];
    if (ej) ej.adendos.push({ texto: 'Paciente informou por telefone que a glicemia em jejum do dia seguinte foi 112 mg/dL. Sem intercorrências.', por: 'Camila Torres', crefito: 'CREFITO-3/205611-F', em: isoAt(addDays(ej.data, 1), '08:15'), hash: hex() });
  }

  // Evoluções de Pilates (aulas já realizadas)
  for (const a of aulas) {
    if (diffDays(a.data, TODAY) < 0) continue;
    if (a.data === TODAY && toMin(a.hora) + a.dur > NOW_MIN) continue;
    for (const x of a.participantes) {
      if (x.status !== 'realizado') continue;
      const ex = [];
      const pool = [...PIL_EX];
      const nEx = ri(4, 6);
      for (let i = 0; i < nEx; i++) { const e = pool.splice(Math.floor(R() * pool.length), 1)[0]; ex.push({ aparelho: e[0], nome: e[1], molas: e[2], series: e[3] }); }
      const pending = a.data === TODAY && a.hora === '09:00' && x === a.participantes[0];
      evolucoes.push({
        id: `ev-${a.id}-${x.pacienteId}`, pacienteId: x.pacienteId, ref: a.id, tipo: 'pilates', profId: a.instrutorId, data: a.data, hora: a.hora,
        conteudo: { exercicios: ex, borg: ri(3, 6), eva: ri(0, 2), obs: pick(PIL_OBS) },
        status: pending ? 'rascunho' : 'assinada', assinatura: pending ? null : signer(a.instrutorId, a.data, plusMin(a.hora, 58)), adendos: [],
      });
    }
  }
  // Observações específicas
  for (const e of evolucoes) {
    if (e.tipo !== 'pilates') continue;
    if (e.pacienteId === 'p-antonio') e.conteudo.obs = `PA antes da aula ${ri(122, 138)} x ${ri(78, 88)} mmHg. ${e.conteudo.obs}`;
    if (e.pacienteId === 'p-analuiza') e.conteudo.obs = 'Decúbito dorsal limitado a 2 minutos, trabalho em sedestação e quatro apoios. Sem desconforto.';
    if (e.pacienteId === 'p-marina') e.conteudo.obs = `Joelho D sem dor. ${e.conteudo.obs} Evitado pivô conforme restrição.`;
  }

  /* ---------- Pacotes de Fisioterapia ---------- */
  const pacotes = [];
  const cobrancas = [];
  let cobSeq = 1;
  const addCob = (c) => { const o = { id: `cb${String(cobSeq++).padStart(4, '0')}`, txid: `ARCO${hex(10).toUpperCase()}`, ...c }; cobrancas.push(o); return o; };
  const payDay = (venc, earliest) => {
    let pd = addDays(venc, ri(-3, 1));
    if (diffDays(pd, earliest) > 0) pd = earliest;
    if (diffDays(TODAY, pd) > 0) pd = TODAY;
    return pd;
  };
  const metodo = () => { const r = R(); return r < 0.72 ? 'pix' : r < 0.95 ? 'cartao' : 'dinheiro'; };

  for (const p of pacientes) {
    if (!p.fisio) continue;
    const size = p.fisio.pacote;
    const real = agendamentos.filter((a) => a.pacienteId === p.id && (a.status === 'realizado' || a.status === 'faltou') && a.tipo === 'sessao').sort((a, b) => a.data.localeCompare(b.data));
    const n = real.length;
    let usadas = n % size;
    if (n && usadas === 0) usadas = size;
    const inicio = n ? real[n - usadas].data : TODAY;
    const pk = { id: `pk-${p.id}`, pacienteId: p.id, nome: `Fisioterapia, ${size} sessões`, total: size, usadas, inicio, validade: addDays(inicio, size === 10 ? 60 : 120), valor: PRECOS.pacote[size] };
    {
      const venc = inicio;
      const paid = !(p.id === 'p-isabela' || p.id === 'p-f03');
      const cb = addCob({ pacienteId: p.id, desc: pk.nome, categoria: 'fisio', valor: pk.valor, venc, status: paid ? 'pago' : 'pendente' });
      if (paid) { cb.pagoEm = isoAt(venc, plusMin(p.fisio.hora, 55)); cb.metodo = metodo(); }
      pk.cobrancaId = cb.id;
    }
    pacotes.push(pk);
    // Pacotes anteriores do mesmo tratamento (renovações já pagas)
    for (let j = 0; j + size <= n - usadas; j += size) {
      const d0 = real[j].data;
      const old = addCob({ pacienteId: p.id, desc: `${pk.nome}, renovação`, categoria: 'fisio', valor: pk.valor, venc: d0, status: 'pago' });
      old.pagoEm = isoAt(d0, plusMin(p.fisio.hora, 55)); old.metodo = metodo();
    }
    if (p.inicio && diffDays(prevMonthFirst, p.inicio) >= 0) {
      const cb = addCob({ pacienteId: p.id, desc: 'Avaliação fisioterapêutica', categoria: 'avaliacao', valor: PRECOS.avaliacao, venc: p.inicio, status: 'pago' });
      cb.pagoEm = isoAt(p.inicio, p.fisio.hora); cb.metodo = metodo();
    }
  }
  // Avaliação de hoje (Otávio)
  addCob({ pacienteId: 'p-otavio', desc: 'Avaliação fisioterapêutica', categoria: 'avaliacao', valor: PRECOS.avaliacao, venc: TODAY, status: 'pendente' });

  /* ---------- Mensalidades de Pilates ---------- */
  const mesAtual = monthKey(TODAY), mesAnt = monthKey(prevMonthFirst);
  for (const p of pacientes) {
    if (!p.plano) continue;
    const base = PRECOS.pilates[Math.min(3, p.plano.freq)];
    const valor = Math.round(base * (p.modalidade === 'hibrido' ? 1 - PRECOS.descontoHibrido : 1));
    const nomeMes = (mk) => ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Number(mk.slice(5)) - 1];
    const vAnt = `${mesAnt}-${pad(p.plano.venc)}`;
    const cAnt = addCob({ pacienteId: p.id, desc: `Mensalidade Pilates ${p.plano.freq}x por semana, ${nomeMes(mesAnt)}`, categoria: 'pilates', valor, venc: vAnt, status: 'pago', mes: mesAnt });
    cAnt.pagoEm = isoAt(payDay(vAnt, prevMonthFirst), `${pad(ri(8, 20))}:${pad(ri(0, 59))}`); cAnt.metodo = metodo();
    const vAt = `${mesAtual}-${pad(p.plano.venc)}`;
    let status;
    if (p.id === 'p-marina') status = 'pendente';
    else if (p.id === 'p-daniela') status = 'pendente';
    else if (diffDays(vAt, TODAY) > 0) status = chance(0.86) ? 'pago' : 'pendente';
    else status = chance(vAt === TODAY ? 0.5 : 0.3) ? 'pago' : 'pendente';
    const cAt = addCob({ pacienteId: p.id, desc: `Mensalidade Pilates ${p.plano.freq}x por semana, ${nomeMes(mesAtual)}`, categoria: 'pilates', valor, venc: vAt, status, mes: mesAtual });
    if (status === 'pago') {
      const pd = diffDays(vAt, TODAY) > 0 ? payDay(vAt, firstOfMonth) : addDays(firstOfMonth, ri(0, diffDays(firstOfMonth, TODAY)));
      cAt.pagoEm = isoAt(pd, `${pad(ri(8, 20))}:${pad(ri(0, 59))}`); cAt.metodo = metodo();
    }
  }

  // Recibos para tudo que foi pago
  const recibos = [];
  const year = parseKey(TODAY).getFullYear();
  let recSeq = 312;
  for (const c of [...cobrancas].filter((x) => x.status === 'pago').sort((a, b) => a.pagoEm.localeCompare(b.pagoEm))) {
    const r = { id: `r${recSeq}`, numero: `${year}/${String(recSeq).padStart(4, '0')}`, cobrancaId: c.id, pacienteId: c.pacienteId, valor: c.valor, desc: c.desc, metodo: c.metodo, emitidoEm: c.pagoEm };
    recSeq++;
    recibos.push(r);
    c.reciboId = r.id;
  }

  /* ---------- Orientações domiciliares ---------- */
  const orientacoes = [];
  const presc = (pid, profId, dias, itens) => {
    orientacoes.push({ id: `or-${pid}`, pacienteId: pid, profId, criadoEm: isoAt(addDays(TODAY, -dias), '11:20'), status: 'ativa', obs: '', itens: itens.map(([exId, obs]) => { const e = EXERCICIOS.find((x) => x.id === exId); return { exId, series: e.series, reps: e.reps, freq: e.freq, obs: obs || '' }; }) });
  };
  presc('p-marina', 'u-helena', 6, [['ex-ponte'], ['ex-agach', 'Até 60°, sem dor'], ['ex-unipodal', 'Olhos abertos; se fácil, sobre almofada'], ['ex-step']]);
  presc('p-joao', 'u-camila', 4, [['ex-pendular'], ['ex-bastao'], ['ex-re-faixa', 'Usar a faixa sem látex entregue na clínica'], ['ex-crossbody']]);
  presc('p-carlos', 'u-camila', 9, [['ex-birddog'], ['ex-transverso'], ['ex-isquios']]);
  presc('p-fernanda', 'u-camila', 12, [['ex-chintuck', 'Também a cada 2 horas no trabalho'], ['ex-openbook']]);
  presc('p-lucia', 'u-camila', 7, [['ex-isoquad'], ['ex-sentar', 'Cadeira com braços para segurança'], ['ex-ponte']]);
  presc('p-luiz', 'u-helena', 5, [['ex-abducao', 'Travesseiro entre os joelhos'], ['ex-sentar', 'Cadeira alta, sem passar de 90°'], ['ex-panturrilha']]);
  presc('p-rodrigo', 'u-rafael', 8, [['ex-alfabeto'], ['ex-panturrilha'], ['ex-unipodal']]);

  /* ---------- Repasse do mês anterior (consolidado) ---------- */
  const repasses = {
    [mesAnt]: {
      status: 'aguardando', fechadoEm: null, por: null,
      itens: [
        { profId: 'u-helena', fisioSessoes: 138, fisioAvaliacoes: 9, retidas: 0, pilTurmas: 0, pilAlunos: 0 },
        { profId: 'u-rafael', fisioSessoes: 141, fisioAvaliacoes: 11, retidas: 2, pilTurmas: 0, pilAlunos: 0 },
        { profId: 'u-camila', fisioSessoes: 76, fisioAvaliacoes: 6, retidas: 0, pilTurmas: 58, pilAlunos: 197 },
        { profId: 'u-bianca', fisioSessoes: 0, fisioAvaliacoes: 0, retidas: 0, pilTurmas: 104, pilAlunos: 352 },
      ],
    },
  };

  return {
    meta: { version: VERSION, seedDay: TODAY, winStart, winEnd, mesAtual, mesAnt },
    clinica: {
      nome: 'Arco Fisioterapia e Pilates', razao: 'Arco Clínica de Fisioterapia Ltda.', cnpj: '12.345.678/0001-90',
      endereco: 'Rua das Acácias, 410, sala 2, São Paulo, SP', telefone: '(11) 3555-0142', whatsapp: '(11) 95555-0100',
      pix: { chave: '12345678000190', tipo: 'CNPJ', nome: 'ARCO FISIOTERAPIA', cidade: 'SAO PAULO' },
      responsavelTecnico: 'Helena Prado, CREFITO-3/112457-F',
    },
    usuarios: {
      gestor: { id: 'u-patricia', nome: 'Patrícia Moura', cargo: 'Sócia-gestora' },
      recepcao: { id: 'u-juliana', nome: 'Juliana Reis', cargo: 'Recepção' },
      profissional: { id: 'u-camila', nome: 'Camila Torres', cargo: 'Fisioterapeuta e instrutora' },
      paciente: { id: 'p-marina', nome: 'Marina Costa', cargo: 'Paciente' },
    },
    profissionais, salas, grade: GRADE, turmas: turmas.map(({ lock, ...t }) => t), pacientes, agendamentos, aulas, creditos,
    avaliacoes, evolucoes, pacotes, cobrancas, recibos, orientacoes, orientacoesFeitas: {}, repasses, lembretes: {},
  };
}

function hdaFor(cond) {
  return {
    lca: 'Lesão em jogo de vôlei de praia (entorse em valgo com rotação). Reconstrução com enxerto de flexores há 8 meses. Reabilitação inicial em outro serviço.',
    capsulite: 'Dor de início insidioso há 7 meses, com perda progressiva de movimento. Fase de congelamento já superada, dor noturna em redução.',
    hernia: 'Dor lombar há 4 meses após carregar mudança, com irradiação para a face posterior da coxa direita. Ressonância com protrusão L4-L5.',
    cervical: 'Dor cervical e cefaleia occipital há 1 ano, piora em semanas de prazo no trabalho (designer, 9 horas por dia ao computador).',
    gonartrose: 'Dor nos joelhos há 5 anos, pior ao subir escadas e após ficar sentada. Ganho de peso recente.',
    atq: 'Artrose avançada de quadril direito. Artroplastia total por via posterior, alta hospitalar no 3º dia.',
    entorse: 'Entorse em inversão durante treino de corrida em trilha. Imobilização por 10 dias.',
    tendpatelar: 'Dor no polo inferior da patela há 3 meses, ligada a saltos no vôlei.',
    manguito: 'Ruptura traumática do supraespinal em queda de bicicleta. Reparo artroscópico, tipoia por 6 semanas.',
    tunel: 'Formigamento noturno nos três primeiros dedos da mão direita há 6 meses.',
    fascite: 'Dor no calcanhar esquerdo nos primeiros passos da manhã há 4 meses. Aumentou o volume de caminhada.',
    instpatelar: 'Dois episódios de luxação patelar à direita durante aulas de dança.',
    epicondilite: 'Dor na face lateral do cotovelo direito há 5 meses, associada ao tênis e ao uso do mouse.',
    lombalgia: 'Dor lombar há 3 meses, sem irradiação, pior ao final do dia.',
    impacto: 'Dor no ombro ao elevar o braço acima da cabeça há 2 meses, ligada à musculação.',
  }[cond] || '';
}
function medsFor(p) {
  if (p.id === 'p-joao') return 'Metformina 850 mg, losartana 50 mg';
  if (p.id === 'p-luiz') return 'Rivaroxabana 10 mg (até a 5ª semana), paracetamol se dor';
  if (p.id === 'p-lucia') return 'Anlodipino 5 mg, glucosamina';
  return 'Nenhum de uso contínuo';
}
function objetivosFor(cond) {
  const m = {
    lca: ['Flexão do joelho acima de 130°', 'Índice de simetria no hop test acima de 90%', 'Retorno gradual ao esporte em 10 semanas'],
    capsulite: ['Flexão do ombro acima de 150°', 'Dormir sem acordar por dor', 'Pentear o cabelo e dirigir sem dor'],
    hernia: ['Dor abaixo de 3/10', 'Oswestry abaixo de 20%', 'Voltar a correr 5 km'],
    cervical: ['Cefaleia no máximo 1 vez por mês', 'NDI abaixo de 15%'],
    gonartrose: ['Subir escadas com corrimão sem dor', '12 repetições no teste de sentar e levantar'],
    atq: ['Marcha sem bengala em 4 semanas', 'TUG abaixo de 12 s'],
  };
  return m[cond] || ['Reduzir a dor', 'Recuperar a função', 'Prevenir recidiva'];
}
