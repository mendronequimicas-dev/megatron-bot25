'use strict';
// Troca de ADMs em massa (aba Grupos). Usa $, h, on, api, acao, toast, hora e grupos de app.js.
let trocaTimer = null, trocaPrevia = null, trAlvo = null; // trAlvo: pessoa escolhida na lista de membros
const trGrupos = new Set();
function trCorpo() {
  return {
    ...(trAlvo ? {alvo: trAlvo} : {numero: $('tr-numero').value}), grupos: document.querySelector('input[name="tr-grupos"]:checked').value === 'todos' ? 'todos' : [...trGrupos],
    ritmo: $('tr-ritmo').value, promover: $('tr-promover').checked, adicionar: $('tr-adicionar').checked, rebaixarOutros: $('tr-rebaixar').checked,
    manter: $('tr-manter').value.split(/\n|,|;/).map(v => v.trim()).filter(Boolean),
  };
}
function trDesenharGrupos() {
  const escolher = document.querySelector('input[name="tr-grupos"]:checked').value === 'escolher';
  $('tr-grupos-box').classList.toggle('hidden', !escolher);
  const filtro = $('tr-filtro').value.toLowerCase();
  const lista = grupos.filter(g => g.subject.toLowerCase().includes(filtro));
  $('tr-grupos').replaceChildren(...(lista.length ? lista.map(g => h('label', {class: 'check'},
    h('input', {type: 'checkbox', checked: trGrupos.has(g.id), disabled: g.botAdmin === false, onchange: e => { e.target.checked ? trGrupos.add(g.id) : trGrupos.delete(g.id); trLimparPrevia(); }}),
    g.subject, g.botAdmin === false && h('span', {class: 'badge off'}, 'bot não é ADM')))
    : [h('p', {class: 'muted'}, 'Nenhum grupo. Atualize a lista em Grupos.')]));
}
function trLimparPrevia() { trocaPrevia = null; $('tr-resultado').replaceChildren(); }
function trPlano(p) {
  const linhas = [];
  if (p.skip) linhas.push(`⏭️ Pulado: ${p.skip}`);
  else {
    if (p.add) linhas.push('➕ Adicionar o número e tornar ADM');
    else if (p.promote) linhas.push('👑 Tornar ADM');
    else if (p.isAdmin) linhas.push('✅ Já é ADM');
    if (p.note) linhas.push(`ℹ️ ${p.note}`);
    if (p.demote.length) linhas.push(`⬇️ Viram membros: ${p.demote.map(d => '+' + d.numero).join(', ')}`);
    if (p.kept.length) linhas.push(`🛡️ Continuam ADM: ${p.kept.map(n => '+' + n).join(', ')}`);
    if (p.creator) linhas.push(`👤 Criador continua ADM: +${p.creator}`);
  }
  return h('div', {class: 'list-item' + (p.skip ? ' muted' : '')}, h('div', {}, h('strong', {}, p.subject), ...linhas.map(l => h('div', {class: 'small'}, l))));
}
async function trVerPrevia(btn) {
  $('tr-erro').textContent = '';
  const r = await acao(btn, () => api('/api/troca-adm/previa', {method: 'POST', body: trCorpo()}));
  if (!r) return;
  trocaPrevia = r;
  const s = r.resumo;
  const nada = !s.promover && !s.adicionar && !s.rebaixar;
  $('tr-resultado').replaceChildren(
    h('h3', {}, `Prévia para ${r.nome || ''}${r.numero ? ` +${r.numero}` : ''}`),
    h('div', {class: 'tags'}, ...[
      [`${s.grupos} grupo(s)`, ''], [`👑 ${s.promover} para promover`, s.promover ? 'on' : ''], [`➕ ${s.adicionar} para adicionar`, s.adicionar ? 'on' : ''],
      [`✅ ${s.jaAdm} já é ADM`, ''], [`⏱️ cerca de ${s.minutos} min · ${s.ritmo}`, ''], [`⬇️ ${s.rebaixar} ADM(s) viram membros`, s.rebaixar ? 'off' : ''], [`⏭️ ${s.pulados} pulado(s)`, ''], s.ausente ? [`ℹ️ ${s.ausente} sem o número`, ''] : null,
    ].filter(Boolean).map(([t, c]) => h('span', {class: 'badge ' + c}, t))),
    h('div', {class: 'trocas-lista'}, ...r.plans.map(trPlano)),
    h('div', {class: 'actions'}, h('button', {class: s.rebaixar ? 'danger' : 'primary', disabled: nada, onclick: e => trExecutar(e.target, s, r.numero)},
      nada ? 'Nada para fazer' : s.rebaixar ? `Confirmar: promover e rebaixar ${s.rebaixar} ADM(s)` : 'Confirmar e executar')),
    h('p', {class: 'muted small'}, 'As ações saem devagar (alguns segundos entre uma e outra) para proteger o número do bot. Você pode fechar esta janela: a troca continua e o resultado fica aqui.'));
}
async function trExecutar(btn, s, numero) {
  const msg = `Confirmar para ${trAlvo?.nome || '+' + numero}?\n\n• ${s.promover + s.adicionar} grupo(s) para tornar ADM\n• ${s.rebaixar} ADM(s) vão virar membros comuns` + (s.rebaixar ? '\n\nDá para desfazer depois (devolver o ADM a quem foi rebaixado).' : '');
  if (!confirm(msg)) return;
  const r = await acao(btn, () => api('/api/troca-adm', {method: 'POST', body: trCorpo()}), 'Troca de ADMs iniciada.');
  if (r) { trLimparPrevia(); trAcompanhar(); }
}
function trRun(run, atual) {
  const titulo = `${run.kind === 'desfazer' ? '↩️ Desfazer' : '👑 Troca'} para +${run.numero} · ${hora(run.startedAt)}`;
  const estado = {rodando: '⏳ em andamento', concluido: '✅ concluída', interrompido: '⚠️ interrompida'}[run.state] || run.state;
  return h('div', {class: atual ? 'add-job' : 'adm-item'},
    h('div', {class: 'toolbar'}, h('strong', {}, titulo), h('span', {class: 'badge'}, `${estado} · ${run.done}/${run.total} grupos`),
      atual && h('button', {class: 'danger', onclick: e => acao(e.target, () => api('/api/troca-adm/cancelar', {method: 'POST'}), 'Parando…')}, 'Parar'),
      !atual && run.kind === 'troca' && run.rebaixados > 0 && !run.desfeito && h('button', {class: 'ghost', onclick: async e => {
        if (!confirm(`Devolver o cargo de ADM aos ${run.rebaixados} ADM(s) rebaixados nesta troca?`)) return;
        if (await acao(e.target, () => api('/api/troca-adm/desfazer', {method: 'POST', body: {id: run.id}}), 'Desfazendo…')) trAcompanhar();
      }}, `↩️ Desfazer (${run.rebaixados})`),
      run.desfeito && h('span', {class: 'badge'}, 'desfeita'),
      !atual && run.faltam > 0 && h('button', {class: 'primary', onclick: async e => {
        if (!confirm(`Continuar a troca nos ${run.faltam} grupo(s) que faltaram?`)) return;
        if (await acao(e.target, () => api('/api/troca-adm/continuar', {method: 'POST', body: {id: run.id}}), 'Troca continuada.')) trAcompanhar();
      }}, `▶ Continuar (${run.faltam} grupo(s))`)),
    atual && run.aviso && h('p', {class: 'small aviso-inline'}, '⏳ ' + run.aviso),
    atual && run.pausaAte && h('p', {class: 'small'}, `🛡️ Pausa anti-ban até ${new Date(run.pausaAte).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo'})} — depois continua sozinha.`),
    atual && run.ritmo && h('p', {class: 'muted small'}, `Ritmo: ${run.ritmo}`),
    atual && h('div', {class: 'barra'}, (() => { const d = h('div'); d.style.width = (run.total ? Math.round(run.done / run.total * 100) : 0) + '%'; return d; })()),
    run.stopReason && h('p', {class: 'small aviso-inline'}, run.stopReason),
    run.results.length > 0 && h('details', {open: atual}, h('summary', {class: 'small'}, 'Ver grupo a grupo'),
      ...run.results.map(x => h('div', {class: 'small list-item'}, h('div', {}, h('strong', {}, x.subject), ...x.acoes.map(a => h('div', {}, a)))))));
}
async function trCarregar() {
  const st = await api('/api/troca-adm');
  $('tr-andamento').classList.toggle('hidden', !st.atual);
  $('tr-andamento').replaceChildren(...(st.atual ? [trRun(st.atual, true)] : []));
  $('tr-form').classList.toggle('hidden', !!st.atual);
  const hist = st.historico.filter(r => !st.atual || r.id !== st.atual.id);
  $('tr-historico').replaceChildren(...(hist.length ? [h('h3', {}, 'Trocas anteriores'), ...hist.map(r => trRun(r, false))] : []));
  return st;
}
function trAcompanhar() {
  clearInterval(trocaTimer);
  trCarregar().catch(() => {});
  trocaTimer = setInterval(async () => {
    if (!$('troca-dialog').open) return clearInterval(trocaTimer);
    const st = await trCarregar().catch(() => null);
    if (st && !st.atual) { clearInterval(trocaTimer); carregarGrupos(true).catch(() => {}); }
  }, 3000);
}
// Abre a janela. modo 'promover': só tornar ADM, escolhendo os grupos (ninguém é rebaixado).
async function abrirTrocaAdm({alvo = null, modo = '', grupoAtual = ''} = {}) {
  $('tr-erro').textContent = '';
  trLimparPrevia();
  trAlvo = alvo;
  $('tr-alvo').classList.toggle('hidden', !alvo);
  $('tr-numero-box').classList.toggle('hidden', !!alvo);
  if (alvo) $('tr-alvo').replaceChildren(h('span', {class: 'avatar'}, (alvo.nome || alvo.numero || '?').charAt(0).toUpperCase()),
    h('div', {}, h('strong', {}, alvo.nome || (alvo.numero ? '+' + alvo.numero : 'Membro escolhido')), h('div', {class: 'muted small'}, alvo.numero ? '+' + alvo.numero : 'número escondido pelo WhatsApp')),
    h('button', {class: 'ghost', onclick: () => abrirTrocaAdm({modo})}, 'Digitar outro número'));
  if (modo === 'promover') {
    $('troca-dialog').querySelector('.dialog-head h2').textContent = '👑 Promover a ADM em vários grupos';
    $('tr-promover').checked = true; $('tr-rebaixar').checked = false; $('tr-adicionar').checked = false;
    $('tr-manter-box').classList.add('hidden');
    document.querySelector('input[name="tr-grupos"][value="escolher"]').checked = true;
    trGrupos.clear(); if (grupoAtual) trGrupos.add(grupoAtual);
  } else $('troca-dialog').querySelector('.dialog-head h2').textContent = '👑 Trocar ADMs em massa';
  if (!grupos.length) await carregarGrupos().catch(() => {});
  trDesenharGrupos();
  if (!$('troca-dialog').open) $('troca-dialog').showModal();
  trAcompanhar();
}
on('troca-adm-abrir', 'click', () => abrirTrocaAdm());
for (const r of document.querySelectorAll('input[name="tr-grupos"]')) r.addEventListener('change', () => { trDesenharGrupos(); trLimparPrevia(); });
on('tr-filtro', 'input', trDesenharGrupos);
on('tr-todos', 'click', () => {
  const visiveis = grupos.filter(g => g.botAdmin !== false && g.subject.toLowerCase().includes($('tr-filtro').value.toLowerCase()));
  const todos = visiveis.every(g => trGrupos.has(g.id));
  for (const g of visiveis) todos ? trGrupos.delete(g.id) : trGrupos.add(g.id);
  trDesenharGrupos(); trLimparPrevia();
});
on('tr-ritmo', 'change', trLimparPrevia);
on('tr-rebaixar', 'change', e => { $('tr-manter-box').classList.toggle('hidden', !e.target.checked); trLimparPrevia(); });
for (const id of ['tr-numero', 'tr-manter']) on(id, 'input', trLimparPrevia);
for (const id of ['tr-promover', 'tr-adicionar']) on(id, 'change', trLimparPrevia);
on('tr-previa', 'click', e => trVerPrevia(e.target));
