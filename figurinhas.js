'use strict';
// Aba "Figurinhas": biblioteca própria e chaves de API. Usa $, h, on, api, acao, toast e hora de app.js.
let figurinhas = [];
async function carregarFigurinhas() {
  const [lista, chaves] = await Promise.all([api('/api/stickers'), api('/api/keys')]);
  figurinhas = lista;
  desenharFigurinhas();
  $('fg-chaves').replaceChildren(...chaves.filter(k => !/^IA\b/.test(k.uso)).map(k => h('div', {class: 'chave'},
    h('div', {}, h('strong', {}, k.nome), ' ', k.configurada ? h('span', {class: 'badge on'}, k.origem === 'hospedagem' ? 'configurada na hospedagem' : 'configurada') : h('span', {class: 'badge'}, 'sem chave'),
      h('div', {class: 'muted small'}, k.uso, ' · ', h('a', {href: k.site, target: '_blank', rel: 'noopener noreferrer'}, 'criar chave grátis'))),
    h('input', {'data-chave': k.name, placeholder: k.configurada ? k.mascara + ' (deixe vazio para manter)' : 'Cole a chave aqui', disabled: k.origem === 'hospedagem', autocomplete: 'off'}),
    k.configurada && k.origem !== 'hospedagem' ? h('button', {class: 'ghost', onclick: async e => { if (confirm(`Remover a chave ${k.nome}?`) && await acao(e.target, () => api('/api/keys', {method: 'PUT', body: {[k.name]: ''}}), 'Chave removida.')) carregarFigurinhas(); }}, 'Remover') : h('span'))));
}
function desenharFigurinhas() {
  const f = $('fg-filtro').value.toLowerCase().trim();
  const lista = figurinhas.filter(i => !f || i.tags.some(t => t.includes(f)));
  $('fg-total').textContent = `${figurinhas.length} figurinha(s)`;
  $('fg-grade').replaceChildren(...(lista.length ? lista.map(i => {
    const tags = h('input', {value: i.tags.join(', '), title: 'Etiquetas (separadas por vírgula)'});
    return h('div', {class: 'sticker-card'},
      h('img', {src: `/api/stickers/${i.id}/img`, alt: i.tags.join(', '), loading: 'lazy'}),
      h('div', {class: 'tags'}, i.animated && h('span', {class: 'badge'}, 'animada'), i.uses ? h('span', {class: 'badge'}, `${i.uses} envio(s)`) : null),
      tags,
      h('div', {class: 'actions tight'},
        h('button', {class: 'ghost', onclick: e => acao(e.target, () => api('/api/stickers/' + i.id, {method: 'PUT', body: {tags: tags.value}}), 'Etiquetas salvas.').then(r => { if (r) { i.tags = r.tags; desenharFigurinhas(); } })}, 'Salvar'),
        h('button', {class: 'ghost', onclick: async e => { if (confirm('Excluir esta figurinha?') && await acao(e.target, () => api('/api/stickers/' + i.id, {method: 'DELETE'}), 'Excluída.')) carregarFigurinhas(); }}, 'Excluir')));
  }) : [h('p', {class: 'muted'}, figurinhas.length ? 'Nenhuma figurinha com essa etiqueta.' : 'Biblioteca vazia. Envie memes e figurinhas que o seu grupo gosta.')]));
}
on('fg-filtro', 'input', desenharFigurinhas);
on('fg-arquivos', 'change', async e => {
  const files = [...e.target.files]; e.target.value = '';
  const tags = $('fg-tags').value.trim();
  if (!tags) return toast('Escreva as etiquetas antes de enviar (ex.: bom dia, café).', true);
  let ok = 0;
  for (const [i, file] of files.entries()) {
    $('fg-progresso').textContent = `Enviando ${i + 1} de ${files.length}…`;
    try {
      const res = await fetch('/api/stickers?tags=' + encodeURIComponent(tags), {method: 'POST', headers: {'X-Painel': '1', 'Content-Type': 'application/octet-stream'}, body: file, credentials: 'same-origin'});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.erro || `Erro ${res.status}`);
      ok++;
    } catch (err) { toast(`${file.name}: ${err.message}`, true); }
  }
  $('fg-progresso').textContent = `${ok} de ${files.length} figurinha(s) adicionada(s).`;
  carregarFigurinhas();
});
on('fg-salvar-chaves', 'click', async e => {
  const body = {};
  for (const input of document.querySelectorAll('[data-chave]')) if (input.value.trim()) body[input.dataset.chave] = input.value.trim();
  if (!Object.keys(body).length) return toast('Cole pelo menos uma chave.', true);
  if (await acao(e.target, () => api('/api/keys', {method: 'PUT', body}), 'Chaves salvas. Já valem no próximo /packsticker.')) carregarFigurinhas();
});
