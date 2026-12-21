'use strict';
// Aba "Interação": respostas automáticas. Usa $, h, on, api, acao e toast de app.js.
let faqEditando = null;
async function carregarFaq() {
  const lista = await api('/api/faq');
  $('faq-lista').replaceChildren(...(lista.length ? lista.map(f => h('div', {class: 'faq-item' + (f.active ? '' : ' faq-off')},
    h('div', {},
      h('div', {class: 'tags'}, ...f.triggers.map(t => h('span', {class: 'badge on'}, t)), !f.active && h('span', {class: 'badge off'}, 'desativada')),
      h('div', {class: 'faq-resposta'}, f.answer)),
    h('div', {class: 'actions tight'},
      h('button', {class: 'ghost', onclick: () => abrirFaq(f)}, 'Editar'),
      h('button', {class: 'ghost', onclick: async e => { if (confirm('Excluir esta resposta automática?') && await acao(e.target, () => api('/api/faq/' + f.id, {method: 'DELETE'}), 'Excluída.')) carregarFaq(); }}, 'Excluir'))))
    : [h('p', {class: 'muted'}, 'Nenhuma resposta cadastrada. Exemplos: "como anunciar", "horário do grupo", "regras", "pix".')]));
}
function abrirFaq(f = null) {
  faqEditando = f?.id || null;
  $('faq-gatilhos').value = f ? f.triggers.join(', ') : '';
  $('faq-resposta').value = f?.answer || '';
  $('faq-ativa').checked = f ? f.active : true;
  $('faq-form').classList.remove('hidden');
  $('faq-gatilhos').focus();
}
on('faq-nova', 'click', () => abrirFaq());
on('faq-cancelar', 'click', () => $('faq-form').classList.add('hidden'));
on('faq-salvar', 'click', async e => {
  const body = {id: faqEditando || undefined, triggers: $('faq-gatilhos').value, answer: $('faq-resposta').value, active: $('faq-ativa').checked};
  if (await acao(e.target, () => api('/api/faq', {method: 'POST', body}), 'Resposta salva.')) { $('faq-form').classList.add('hidden'); carregarFaq(); }
});
on('faq-testar', 'click', async e => {
  const r = await acao(e.target, () => api('/api/faq/test', {method: 'POST', body: {text: $('faq-teste').value}}));
  if (r) $('faq-resultado').textContent = r.match ? `✅ Responderia (gatilho: ${r.triggers.join(', ')}): ${r.answer}` : '— Nenhuma resposta seria enviada.';
});
