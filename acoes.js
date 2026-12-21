'use strict';
// Aba "Ações no grupo": o ADM dispara os comandos do bot no grupo pelo painel, sem digitar.
// Também abre a lista de membros (autorizar a divulgar, promover, silenciar, banir).
// Usa $, h, on, api, acao, toast e grupos de app.js.
const acaoNoGrupo = (grupo, body, ok) => acao(null, () => api('/api/groups/' + encodeURIComponent(grupo) + '/action', {method: 'POST', body}), ok);

// Cada ação: campos (opcional) e o que enviar. "cmd" mostra o comando equivalente no grupo.
const ACOES = [
  ['👥 Grupo', [
    {ico: '🔓', titulo: 'Abrir o grupo', desc: 'Todos voltam a poder mandar mensagens.', cmd: 'a', body: () => ({action: 'open'}), ok: 'Grupo aberto.'},
    {ico: '🔒', titulo: 'Fechar o grupo', desc: 'Só administradores mandam mensagens.', cmd: 'f', body: () => ({action: 'close'}), ok: 'Grupo fechado.'},
    {ico: '📜', titulo: 'Enviar as regras', desc: 'Publica as regras cadastradas para o grupo.', cmd: '/regras', body: () => ({action: 'rules'}), ok: 'Regras enviadas.'},
    {ico: '📋', titulo: 'Enviar a lista de comandos', cmd: '/comandos', campos: [{id: 'parte', tipo: 'select', label: 'Quais comandos', opcoes: [['todos', 'Membros + administradores'], ['membros', 'Só os dos membros'], ['admin', 'Só os de administradores']]}],
      body: v => ({action: 'commands', parte: v.parte}), ok: 'Lista enviada.'},
  ]],
  ['💬 Mensagens', [
    {ico: '📢', titulo: 'Mandar um aviso', desc: 'O bot envia a mensagem no grupo.', cmd: '—', campos: [{id: 'texto', tipo: 'textarea', label: 'Mensagem', placeholder: 'Ex.: Bom dia, pessoal! Hoje tem promoção…'}, {id: 'marcar', tipo: 'check', label: 'Marcar todos (menção oculta)'}],
      body: v => (v.texto.trim() ? {action: 'send', text: v.texto, mention: v.marcar} : null), erro: 'Escreva a mensagem.', ok: 'Aviso enviado.'},
    {ico: '📊', titulo: 'Criar enquete', cmd: '/enquete Pergunta | opção 1 | opção 2', campos: [{id: 'pergunta', tipo: 'text', label: 'Pergunta'}, {id: 'opcoes', tipo: 'textarea', label: 'Opções (uma por linha, de 2 a 12)'}, {id: 'multipla', tipo: 'check', label: 'Permitir escolher várias'}],
      body: v => ({action: 'poll', question: v.pergunta, options: v.opcoes.split('\n').map(s => s.trim()).filter(Boolean), multiple: v.multipla}), ok: 'Enquete enviada.'},
    {ico: '🏆', titulo: 'Publicar o ranking da semana', desc: 'Quem mais participou nos últimos dias.', cmd: '/ranking', body: () => ({action: 'postRanking'}), ok: 'Ranking publicado.'},
    {ico: '🎁', titulo: 'Fazer um sorteio', desc: 'Sorteia um membro (administradores não participam).', cmd: '/sorteio prêmio', campos: [{id: 'premio', tipo: 'text', label: 'Prêmio (opcional)', placeholder: 'Ex.: Vale-compras de R$ 50'}],
      body: v => ({action: 'raffle', premio: v.premio}), ok: 'Sorteio feito!'},
  ]],
  ['📢 Divulgação', [
    {ico: '🤝', titulo: 'Autorizar membro a divulgar', desc: 'Escolha na lista de membros e defina quantas divulgações por dia.', cmd: '/autorizado @pessoa 2', membros: 'divulgar'},
    {ico: '📏', titulo: 'Limite de divulgação por pessoa', desc: 'Quantas vezes por dia cada membro pode divulgar.', cmd: '/divulgacao 2', campos: [{id: 'limite', tipo: 'select', label: 'Limite', opcoes: [['1', '1 vez por dia'], ['2', '2 vezes por dia'], ['3', '3 vezes por dia'], ['5', '5 vezes por dia'], ['10', '10 vezes por dia'], ['0', 'Desligar o limite']]}],
      body: v => ({action: 'promoLimit', limite: Number(v.limite)}), ok: 'Limite aplicado e avisado no grupo.'},
    {ico: '📈', titulo: 'Mostrar quem divulgou hoje', desc: 'Publica o limite e as divulgações do dia.', cmd: '/divulgacao', body: () => ({action: 'promoStatus'}), ok: 'Enviado.'},
  ]],
  ['🛡️ Proteções', ['antiLink', 'antiFlood', 'welcome'].map(chave => ({
    ico: {antiLink: '🛡️', antiFlood: '🌊', welcome: '👋'}[chave], titulo: {antiLink: 'Antilink', antiFlood: 'Antiflood', welcome: 'Boas-vindas'}[chave],
    desc: {antiLink: 'Apaga links não autorizados e adverte.', antiFlood: 'Silencia quem manda muitas mensagens seguidas.', welcome: 'Recebe quem entra no grupo.'}[chave],
    cmd: {antiLink: '/antilink on · off', antiFlood: '/flood on · off', welcome: '/boasvindas on · off'}[chave],
    botoes: [['Ligar', {action: 'toggle', chave, ligar: true}, 'Ligado e avisado no grupo.'], ['Desligar', {action: 'toggle', chave, ligar: false}, 'Desligado e avisado no grupo.']],
  }))],
  ['👤 Membros', [
    {ico: '👑', titulo: 'Promover a ADM', desc: 'Neste grupo ou, pela lista, em vários grupos de uma vez.', cmd: '/promover @pessoa', membros: 'promote'},
    {ico: '🗂️', titulo: 'Promover a ADM em vários grupos', desc: 'Digite o número, marque os grupos, veja a prévia e confirme.', cmd: '/promover @pessoa (em cada grupo)', abrir: () => abrirTrocaAdm({modo: 'promover', grupoAtual: $('ac-grupo').value})},
    {ico: '⬇️', titulo: 'Rebaixar ADM', cmd: '/rebaixar @pessoa', membros: 'demote'},
    {ico: '🔇', titulo: 'Silenciar ou liberar', desc: 'As mensagens da pessoa são apagadas pelo tempo escolhido.', cmd: '/mutar @pessoa 30', membros: 'mute'},
    {ico: '⛔', titulo: 'Banir', desc: 'Remove do grupo e coloca na lista negra.', cmd: '/ban @pessoa', membros: 'ban'},
  ]],
];

async function carregarAcoes(force = false) {
  if (force || !grupos.length) await carregarGrupos(force).catch(() => {});
  const sel = $('ac-grupo'), atual = sel.value;
  const lista = [...grupos].sort((a, b) => b.active - a.active || a.subject.localeCompare(b.subject));
  sel.replaceChildren(...(lista.length ? lista.map(g => h('option', {value: g.id, selected: g.id === atual}, `${g.subject}${g.active ? '' : ' (bot pausado)'}${g.botAdmin === false ? ' — bot sem ADM' : ''}`)) : [h('option', {value: ''}, 'Nenhum grupo — conecte o bot')]));
  desenharAcoes();
}
function campo(c) {
  if (c.tipo === 'select') return h('select', {'data-campo': c.id}, ...c.opcoes.map(([v, t]) => h('option', {value: v}, t)));
  if (c.tipo === 'textarea') return h('textarea', {'data-campo': c.id, rows: 3, maxlength: 4000, placeholder: c.placeholder || ''});
  if (c.tipo === 'check') return h('input', {type: 'checkbox', 'data-campo': c.id});
  return h('input', {'data-campo': c.id, maxlength: 255, placeholder: c.placeholder || ''});
}
function cartaoAcao(a) {
  const grupo = () => $('ac-grupo').value;
  const campos = (a.campos || []).map(c => [c, campo(c)]);
  const valores = () => Object.fromEntries(campos.map(([c, el]) => [c.id, c.tipo === 'check' ? el.checked : el.value]));
  const executar = async (btn, body, ok) => {
    if (!grupo()) return toast('Escolha um grupo.', true);
    if (!body) return toast(a.erro || 'Preencha os campos.', true);
    const nome = $('ac-grupo').selectedOptions[0]?.textContent || 'o grupo';
    if (!confirm(`${a.titulo} em "${nome}"?`)) return;
    btn.disabled = true;
    try {
      const r = await api('/api/groups/' + encodeURIComponent(grupo()) + '/action', {method: 'POST', body});
      toast(r?.ganhador ? `${ok} Ganhador: +${r.ganhador}` : ok);
      for (const [c, el] of campos) if (c.tipo !== 'select') c.tipo === 'check' ? el.checked = false : el.value = '';
    } catch (e) { toast(e.message, true); }
    finally { btn.disabled = false; }
  };
  const botoes = a.abrir ? [h('button', {class: 'primary', onclick: a.abrir}, 'Escolher os grupos')]
    : a.membros
    ? [h('button', {class: 'primary', onclick: () => grupo() ? abrirMembros(grupo(), a.membros, $('ac-grupo').selectedOptions[0]?.textContent) : toast('Escolha um grupo.', true)}, '👥 Escolher na lista de membros')]
    : a.botoes ? a.botoes.map(([t, body, ok], i) => h('button', {class: i ? 'ghost' : 'primary', onclick: e => executar(e.target, body, ok)}, t))
    : [h('button', {class: 'primary', onclick: e => executar(e.target, a.body(valores()), a.ok)}, campos.length ? 'Enviar no grupo' : 'Fazer agora')];
  return h('div', {class: 'acao-card'},
    h('div', {class: 'acao-topo'}, h('span', {class: 'acao-ico'}, a.ico), h('div', {}, h('strong', {}, a.titulo), a.desc && h('div', {class: 'muted small'}, a.desc))),
    ...campos.map(([c, el]) => c.tipo === 'check' ? h('label', {class: 'check'}, el, c.label) : h('label', {}, c.label, el)),
    h('div', {class: 'actions'}, ...botoes),
    h('div', {class: 'acao-cmd'}, 'No grupo: ', h('code', {}, a.cmd)));
}
function desenharAcoes() {
  $('ac-lista').replaceChildren(...ACOES.map(([titulo, itens]) => h('div', {class: 'acoes-secao'}, h('h2', {}, titulo), h('div', {class: 'acoes-grid'}, ...itens.map(cartaoAcao)))));
}
on('ac-atualizar', 'click', e => acao(e.target, () => carregarAcoes(true)));

// ---------- Lista de membros ----------
const MODOS = {
  divulgar: ['🤝 Autorizar a divulgar', 'Quem você autorizar pode mandar links (até a quantidade por dia), mesmo com o antilink ligado, e fica fora do limite de divulgação. Com "Avisar no grupo", o bot marca a pessoa avisando, como o /autorizado.'],
  promote: ['👑 Promover a ADM', '"Promover aqui" promove só neste grupo. "Em vários grupos" abre a escolha dos grupos para promover a pessoa em todos de uma vez (com prévia e confirmação).'],
  demote: ['⬇️ Rebaixar ADM', 'Só aparecem os ADMs. O criador do grupo e o bot não podem ser rebaixados.'],
  mute: ['🔇 Silenciar ou liberar', 'Enquanto silenciada, as mensagens da pessoa são apagadas. Administradores não podem ser silenciados.'],
  ban: ['⛔ Banir', 'Remove a pessoa do grupo e coloca na lista negra (ela não consegue voltar nos grupos do bot).'],
};
let membrosEstado = null;
async function abrirMembros(grupo, modo, nomeGrupo = '') {
  membrosEstado = {grupo, modo, lista: []};
  $('mb-titulo').textContent = MODOS[modo][0] + (nomeGrupo ? ` · ${nomeGrupo}` : '');
  $('mb-ajuda').textContent = MODOS[modo][1];
  $('mb-avisar-box').classList.toggle('hidden', modo !== 'divulgar');
  $('mb-filtro').value = '';
  $('mb-info').textContent = 'Carregando membros…';
  $('mb-lista').replaceChildren();
  if (!$('membros-dialog').open) $('membros-dialog').showModal();
  await recarregarMembros();
}
async function recarregarMembros() {
  try {
    const r = await api('/api/groups/' + encodeURIComponent(membrosEstado.grupo) + '/membros');
    membrosEstado.lista = r.membros;
    desenharMembros();
  } catch (e) { $('mb-info').textContent = e.message; }
}
const nomeMembro = m => m.nome || (m.numero ? '+' + m.numero : 'Número oculto pelo WhatsApp');
function desenharMembros() {
  const {modo, lista} = membrosEstado;
  const filtro = $('mb-filtro').value.toLowerCase().replace(/[\s()+-]/g, '');
  let itens = lista.filter(m => !filtro || (m.nome || '').toLowerCase().replace(/\s/g, '').includes(filtro) || (m.numero || '').includes(filtro));
  if (modo === 'demote') itens = itens.filter(m => m.cargo !== 'membro');
  // Promover: ADMs daqui também aparecem, para promover em outros grupos.
  const ocultos = lista.filter(m => !m.nome && !m.numero).length;
  $('mb-info').textContent = `${itens.length} de ${lista.length} membro(s)` + (ocultos ? ` · ${ocultos} sem nome nem número (o WhatsApp esconde; o nome aparece depois que a pessoa manda mensagem no grupo)` : '');
  $('mb-lista').replaceChildren(...itens.slice(0, 300).map(m => linhaMembro(m)), itens.length > 300 ? h('p', {class: 'muted small'}, 'Mostrando 300. Use a busca para achar a pessoa.') : '');
}
function linhaMembro(m) {
  const {grupo, modo} = membrosEstado;
  const run = async (btn, body, ok) => {
    btn.disabled = true;
    try { await api('/api/groups/' + encodeURIComponent(grupo) + '/action', {method: 'POST', body}); toast(ok); await recarregarMembros(); if (grupoAberto === grupo) abrirGrupo(grupo); }
    catch (e) { toast(e.message, true); btn.disabled = false; }
  };
  const avisar = () => $('mb-avisar').checked;
  const info = [m.nome && m.numero ? '+' + m.numero : '', m.cargo === 'dono' ? '👤 criador' : m.cargo === 'admin' ? '⭐ ADM' : '',
    m.autorizado ? `✅ autorizado: ${m.autorizado.limite === 'ilimitado' ? 'ilimitado' : m.autorizado.limite + '/dia'} (${m.autorizado.usados} hoje)` : ''].filter(Boolean).join(' · ');
  let controles;
  if (modo === 'divulgar') {
    const limite = h('select', {class: 'mb-limite'}, ...[['1', '1 por dia'], ['2', '2 por dia'], ['3', '3 por dia'], ['5', '5 por dia'], ['10', '10 por dia'], ['ilimitado', 'Ilimitado']].map(([v, t]) => h('option', {value: v, selected: String(m.autorizado?.limite ?? '2') === v}, t)));
    controles = [limite, h('button', {class: 'primary', onclick: e => run(e.target, {action: 'authorize', id: m.id, limite: limite.value, avisar: avisar()}, m.autorizado ? 'Autorização atualizada.' : 'Autorizado a divulgar.')}, m.autorizado ? 'Atualizar' : 'Autorizar'),
      m.autorizado && h('button', {class: 'danger', onclick: e => run(e.target, {action: 'revoke', id: m.id, avisar: avisar()}, 'Autorização retirada.')}, 'Remover')];
  } else if (modo === 'promote') controles = [m.cargo === 'membro' && h('button', {class: 'primary', onclick: e => confirm(`Promover ${nomeMembro(m)} a ADM neste grupo?`) && run(e.target, {action: 'member', op: 'promote', id: m.id}, 'Promovido a ADM.')}, 'Promover aqui'),
    h('button', {class: 'ghost', onclick: () => { $('membros-dialog').close(); abrirTrocaAdm({alvo: {id: m.id, numero: m.numero, nome: m.nome}, modo: 'promover', grupoAtual: grupo}); }}, '🗂️ Em vários grupos')];
  else if (modo === 'demote') controles = [m.cargo === 'dono' ? h('span', {class: 'muted small'}, 'criador — não pode') : h('button', {class: 'danger', onclick: e => confirm(`Rebaixar ${nomeMembro(m)}?`) && run(e.target, {action: 'member', op: 'demote', id: m.id}, 'Rebaixado.')}, 'Rebaixar')];
  else if (modo === 'mute') {
    const tempo = h('select', {}, ...[['30', '30 min'], ['60', '1 hora'], ['180', '3 horas'], ['720', '12 horas'], ['1440', '1 dia'], ['10080', '7 dias']].map(([v, t]) => h('option', {value: v}, t)));
    controles = m.cargo !== 'membro' ? [h('span', {class: 'muted small'}, 'ADM — não pode')] : [tempo,
      h('button', {class: 'primary', onclick: e => run(e.target, {action: 'member', op: 'mute', id: m.id, minutos: Number(tempo.value)}, 'Silenciado.')}, 'Silenciar'),
      h('button', {class: 'ghost', onclick: e => run(e.target, {action: 'member', op: 'unmute', id: m.id}, 'Liberado.')}, 'Liberar')];
  } else controles = m.cargo !== 'membro' ? [h('span', {class: 'muted small'}, 'ADM — não pode')] : [h('button', {class: 'danger', onclick: e => {
    const motivo = prompt(`Banir ${nomeMembro(m)} do grupo e colocar na lista negra?\n\nMotivo (opcional):`, '');
    if (motivo !== null) run(e.target, {action: 'member', op: 'ban', id: m.id, motivo}, 'Banido.');
  }}, 'Banir')];
  return h('div', {class: 'membro' + (m.autorizado && modo === 'divulgar' ? ' ok' : '')},
    h('span', {class: 'avatar'}, (m.nome || m.numero || '?').trim().charAt(0).toUpperCase()),
    h('div', {class: 'membro-info'}, h('strong', {}, nomeMembro(m)), info && h('div', {class: 'muted small'}, info)),
    h('div', {class: 'membro-acoes'}, ...controles.filter(Boolean)));
}
on('mb-filtro', 'input', () => membrosEstado && desenharMembros());
