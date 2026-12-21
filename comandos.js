'use strict';
// Aba "Comandos": lista de comandos com busca e envio da lista para um grupo.
// Usa $, h, on, api, acao e toast de app.js.
let comandos = [];
async function carregarComandos() {
  const [dados, grupos] = await Promise.all([api('/api/commands'), api('/api/groups').catch(() => [])]);
  comandos = dados.list;
  const ativos = grupos.filter(g => g.active);
  $('cmd-grupo').replaceChildren(...(ativos.length ? ativos.map(g => h('option', {value: g.id}, g.subject)) : [h('option', {value: ''}, 'Nenhum grupo ativo')]));
  desenharComandos();
}
function desenharComandos() {
  const f = $('cmd-filtro').value.toLowerCase().trim(), quem = $('cmd-quem').value;
  const lista = comandos.filter(c => (!quem || c.quem === quem) && (!f || (c.cmd + ' ' + c.desc + ' ' + c.cat).toLowerCase().includes(f)));
  const blocos = [['todos', '👥 Para todos os membros'], ['admin', '🔐 Somente administradores']];
  $('cmd-lista').replaceChildren(...blocos.flatMap(([q, titulo]) => {
    const itens = lista.filter(c => c.quem === q);
    if (!itens.length) return [];
    const cats = [...new Set(itens.map(c => c.cat))];
    return [h('h3', {class: 'cmd-titulo'}, titulo, ' ', h('span', {class: 'badge'}, itens.length)),
      ...cats.map(cat => h('div', {class: 'cmd-cat'}, h('div', {class: 'muted small cmd-cat-nome'}, cat),
        ...itens.filter(c => c.cat === cat).map(c => h('div', {class: 'cmd-item'},
          h('code', {class: 'cmd-code'}, c.cmd),
          h('span', {}, c.desc),
          h('span', {class: 'badge ' + (c.quem === 'admin' ? 'off' : 'on')}, c.quem === 'admin' ? 'Admin' : 'Todos')))))];
  }));
  if (!lista.length) $('cmd-lista').replaceChildren(h('p', {class: 'muted'}, 'Nenhum comando encontrado.'));
}
const textoLista = () => api(`/api/commands?grupo=${encodeURIComponent($('cmd-grupo').value)}&parte=${$('cmd-parte').value}`).then(d => d.text);
on('cmd-filtro', 'input', desenharComandos);
on('cmd-quem', 'change', desenharComandos);
on('cmd-enviar', 'click', async e => {
  const grupo = $('cmd-grupo').value;
  if (!grupo) return toast('Nenhum grupo ativo.', true);
  if (!confirm('Enviar a lista de comandos no grupo?')) return;
  await acao(e.target, async () => api('/api/groups/' + encodeURIComponent(grupo) + '/action', {method: 'POST', body: {action: 'send', text: await textoLista()}}), 'Lista enviada no grupo.');
});
on('cmd-copiar', 'click', async e => {
  const texto = await acao(e.target, textoLista);
  if (!texto) return;
  try { await navigator.clipboard.writeText(texto); toast('Texto copiado.'); }
  catch { toast('Não consegui copiar automaticamente neste navegador.', true); }
});
