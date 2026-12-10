# Arco Fisioterapia e Pilates, protótipo navegável

Protótipo front-end (web/PWA) de gestão para uma clínica de fisioterapia com estúdio de Pilates. HTML, CSS e JavaScript puro com ES Modules, sem etapa de build. Todos os dados são fictícios e gerados no navegador.

## Como rodar

```bash
npm start            # ou: python3 -m http.server 5173
```

Abra `http://localhost:5173`. Qualquer servidor estático serve; abrir o `index.html` direto do disco não funciona porque módulos ES exigem HTTP.

## O que dá para fazer

Use a caixa **"Protótipo: ver o sistema como"**, no rodapé do menu, para trocar de perfil.
O botão de sol/lua na barra superior alterna entre tema claro (padrão) e escuro; a escolha fica salva no navegador.

| Perfil | Telas | Destaques |
|---|---|---|
| Gestor | Hoje, Agenda, Pacientes, Financeiro | Régua do dia por sala, recebimentos Fisio x Pilates, ocupação do estúdio na semana, pacotes terminando, fechamento de repasse com regras diferentes por modalidade. Não vê conteúdo clínico. |
| Recepção | Hoje, Agenda, Pacientes, Financeiro | Check-in, lembretes de WhatsApp, desmarcação que libera a vaga e gera crédito, encaixe de reposição, Pix com QR e Copia e Cola, recibos. Prontuário bloqueado. |
| Fisio / Instrutor | Hoje, Agenda, Pacientes, Prontuário, Meu repasse | Alertas fixos no topo, curva de dor, goniômetro, evolução SOAP com autosave, registro de aparelhos e molas no Pilates, avaliação inicial, assinatura com CREFITO (PIN `1234`), adendos, prescrição de exercícios para casa. |
| Paciente | Portal no celular | Confirmar presença, desmarcar no prazo, escolher horário para repor aula, saldo do pacote, pagar com Pix Copia e Cola, recibos, exercícios de casa. |

O relógio do protótipo fica parado em **10:40** do dia útil atual para que a agenda tenha atendimentos passados, em andamento e futuros. As alterações ficam no `localStorage`; "Restaurar dados de exemplo" volta ao início.

## Estrutura

```
index.html
css/tokens.css        cores (claro e escuro), tipografia, utilitários
css/components.css    shell, botões, tabelas, formulários, diálogos
css/views.css         estilos de cada tela
js/app.js             roteador por hash e permissões por perfil
js/api/client.js      camada de API simulada (troque por fetch)
js/api/seed.js        gerador dos dados fictícios
js/core/              estado, formatação pt-BR, RBAC, Pix (BR Code + CRC16)
js/ui/                shell, diálogos, fluxos, gráficos SVG, peças clínicas
js/views/             uma tela por arquivo
js/vendor/qrcode.js   qrcode-generator (MIT)
sw.js, manifest.webmanifest
```

## Ligando a uma API

Todas as telas falam só com `js/api/client.js`. Cada função é `async` e devolve objetos simples, então basta trocar o corpo por `fetch`:

```js
export async function agendaDia(date) {
  const r = await fetch(`/api/agenda?data=${date}`, { credentials: 'include' });
  if (!r.ok) throw new ApiError(r.status, await r.text());
  return r.json();
}
```

As checagens de permissão (`guard`, `guardOwn`) existem no cliente só para o protótipo; no produto elas precisam estar no servidor. O mesmo vale para a assinatura: aqui o hash SHA-256 e o PIN são simulados no navegador.

Pontos que o back-end precisa cobrir: webhook do PSP para confirmar o Pix (o botão "Simular confirmação do banco" faz esse papel), envio pela API oficial do WhatsApp Business, carimbo de tempo e trilha de auditoria das assinaturas, e regras de LGPD para dados de saúde.
