'use strict';
// Aba "Textos do bot": frases enviadas nos grupos, com prévia.
// Usa $, h, on, api, acao, toast (app.js) e waFormat (campanhas.js).
const EXEMPLO = {membro: '@5517999999999', membros: '@5517999999999', contador: 1, limite: 3, motivo: 'Regra 1: palavrão ou ofensa explícita',
  minutos: 10, fecha: '23:59', abre: '06:00', restante: '5 horas e 30 minutos', grupo: 'Eleva Network', cota: 'até *2 link(s) por dia*'};
let textos = [];
const preencher = text => text.replace(/\{(\w+)\}/g, (m, k) => k in EXEMPLO ? String(EXEMPLO[k]) : m);

async function carregarTextos() {
  textos = await api('/api/texts');
  const grupos = [...new Set(textos.map(x => x.grupo))];
  $('tx-lista').replaceChildren(...grupos.map(g => h('div', {class: 'card'}, h('h2', {}, g),
    ...textos.filter(x => x.grupo === g).map(itemTexto))));
}
function itemTexto(x) {
  const area = h('textarea', {rows: Math.min(10, Math.max(2, x.padrao.split('\n').length + 1)), maxlength: 3000, 'data-key': x.key});
  area.value = x.personalizado ? x.valor : x.padrao;
  const previa = h('div', {class: 'wa-bubble tx-previa'});
  const selo = h('span', {class: 'badge on'}, 'personalizado');
  const atualizar = () => {
    previa.replaceChildren(h('div', {class: 'wa-text'}, waFormat(preencher(area.value || x.padrao))));
    selo.classList.toggle('hidden', area.value === x.padrao || !area.value.trim());
  };
  area.addEventListener('input', atualizar);
  const inserir = v => () => {
    const {selectionStart: a, selectionEnd: b, value} = area;
    area.value = value.slice(0, a) + `{${v}}` + value.slice(b);
    area.focus(); area.setSelectionRange(a + v.length + 2, a + v.length + 2); atualizar();
  };
  atualizar();
  return h('div', {class: 'tx-item'},
    h('div', {class: 'tx-head'}, h('strong', {}, x.nome), selo,
      h('button', {class: 'ghost fmt', onclick: () => { area.value = x.padrao; atualizar(); }}, 'Restaurar padrão')),
    h('div', {class: 'tx-body'},
      h('div', {}, area, x.vars.length ? h('div', {class: 'chips tx-vars'}, ...x.vars.map(v => h('button', {class: 'chip', title: 'Inserir no texto', onclick: inserir(v)}, `{${v}}`))) : null),
      h('div', {class: 'wa-chat tx-chat'}, previa)));
}
async function salvarTextos(e) {
  const body = {};
  for (const area of document.querySelectorAll('#tx-lista textarea')) {
    const x = textos.find(item => item.key === area.dataset.key);
    body[x.key] = area.value === x.padrao ? '' : area.value;
  }
  if (await acao(e.target, () => api('/api/texts', {method: 'PUT', body}), 'Textos salvos. Já valem nas próximas mensagens.')) carregarTextos();
}
on('tx-salvar', 'click', salvarTextos);
on('tx-salvar-fim', 'click', salvarTextos);
