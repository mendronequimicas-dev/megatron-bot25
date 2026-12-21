'use strict';
// Painel do Megatron. Todo texto vindo do WhatsApp é inserido com textContent.
const $ = id => document.getElementById(id);
// Liga eventos sem derrubar o painel se um elemento não existir (ex.: HTML e script de versões diferentes).
const on = (id, event, fn) => { const el = $(id); if (el) el.addEventListener(event, fn); else console.warn('Elemento ausente no painel:', id); };
window.addEventListener('error', e => { const box = $('carregando-erro'); if (box) box.textContent = 'Erro no painel: ' + (e.message || 'desconhecido'); });
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CONEXAO = {
  'conectado': ['ok', 'Conectado'], 'conectando': ['warn', 'Conectando…'], 'reconectando': ['warn', 'Reconectando…'],
  'reiniciando': ['warn', 'Reiniciando…'], 'iniciando': ['warn', 'Iniciando…'], 'aguardando-vinculo': ['warn', 'Aguardando vínculo'],
  'desconectado': ['bad', 'Desconectado'], 'parado': ['bad', 'Sessão encerrada'], 'erro': ['bad', 'Erro'],
};
let grupos = [], listaNegra = [], statusTimer, grupoAberto = null;

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
function toast(msg, erro = false) {
  const t = $('toast');
  t.textContent = msg; t.className = 'toast' + (erro ? ' erro-toast' : '');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.add('hidden'), 3500);
}
async function api(path, {method = 'GET', body} = {}) {
  const res = await fetch(path, {method, headers: {'X-Painel': '1', ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin'});
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/api/login') { mostrarLogin(); throw new Error('Sessão expirada.'); }
  if (!res.ok) throw Object.assign(new Error(data.erro || `Erro ${res.status}`), {status: res.status});
  return data;
}
async function acao(btn, fn, ok) {
  if (btn) btn.disabled = true;
  try { const r = await fn(); if (ok) toast(ok); return r; }
  catch (e) { toast(e.message, true); }
  finally { if (btn) btn.disabled = false; }
}
const hora = ms => new Date(ms).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'});
function duracao(s) {
  const d = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? `${d}d ${hh}h` : hh ? `${hh}h ${m}min` : `${m}min`;
}

// ---------- Login ----------
function mostrarLogin() {
  clearInterval(statusTimer);
  $('app').classList.add('hidden'); $('login').classList.remove('hidden');
}
on('login-form', 'submit', async e => {
  e.preventDefault();
  $('login-erro').textContent = '';
  try { await api('/api/login', {method: 'POST', body: {usuario: $('login-usuario').value.trim(), senha: $('login-senha').value}}); $('login-senha').value = ''; iniciar(); }
  catch (err) { $('login-erro').textContent = err.message; }
});
on('sair', 'click', async () => { await api('/api/logout', {method: 'POST'}).catch(() => {}); mostrarLogin(); });

// ---------- ADMs do painel (gerenciador de números) ----------
// /api/eu só existe com o principal.js: o dono vê "ADMs"; cada ADM vê "Minha senha".
let eu = null;
async function carregarEu() {
  try { eu = await api('/api/eu'); } catch { eu = null; }
  const dono = eu?.papel === 'dono', adm = eu?.papel === 'adm';
  document.body.classList.toggle('papel-adm', adm);
  $('eu').classList.toggle('hidden', !adm);
  $('eu').textContent = adm ? `👤 ${eu.nome}` : '';
  $('adms-gerenciar').classList.toggle('hidden', !dono);
  $('minha-senha').classList.toggle('hidden', !adm);
}
let admsDados = null;
const descreverAcesso = (acesso, contasLista) => acesso === '*' ? 'todos os números' : acesso === 'novo' ? 'um número novo, só dele'
  : acesso.map(id => contasLista.find(c => c.id === id)?.nome || 'número removido').join(', ') || 'nenhum número';
async function carregarAdms() {
  admsDados = await api('/api/usuarios');
  const {users, invites, maxAdms, contas: lista} = admsDados;
  $('adms-lista').replaceChildren(
    h('p', {class: 'small'}, `${users.length} de ${maxAdms} ADM(s) cadastrados${invites.length ? ` · ${invites.length} convite(s) aguardando` : ''}.`),
    ...users.map(u => {
      const todos = u.contas === '*';
      const marcar = (id, on) => {
        const atual = todos ? lista.map(c => c.id) : u.contas;
        const novo = on ? [...new Set([...atual, id])] : atual.filter(x => x !== id);
        if (!novo.length) return toast('O ADM precisa de pelo menos um número.', true);
        salvarAdm(u.id, {contas: novo.length === lista.length ? '*' : novo}, 'Acesso salvo.');
      };
      return h('div', {class: 'adm-item'},
        h('div', {class: 'topo'},
          h('div', {}, h('strong', {}, u.nome), h('span', {class: 'muted small'}, ` · usuário: ${u.usuario}${u.ultimoAcesso ? ` · último acesso ${hora(u.ultimoAcesso)}` : ' · ainda não entrou'}`), !u.ativo && h('span', {class: 'badge off'}, 'bloqueado')),
          h('div', {class: 'actions tight'},
            h('button', {class: 'ghost', onclick: () => salvarAdm(u.id, {ativo: !u.ativo}, u.ativo ? 'Acesso bloqueado.' : 'Acesso liberado.')}, u.ativo ? 'Bloquear' : 'Liberar'),
            h('button', {class: 'danger', onclick: e => confirm(`Remover o ADM "${u.nome}"? Ele perde o acesso ao painel na hora. Os números e os dados continuam.`) && acao(e.target, () => api('/api/usuarios/' + u.id, {method: 'DELETE'}), 'ADM removido.').then(carregarAdms)}, 'Remover'))),
        h('div', {class: 'switches'}, h('span', {class: 'muted small'}, 'Números:'), ...lista.map(c => h('label', {class: 'check'},
          h('input', {type: 'checkbox', checked: todos || u.contas.includes(c.id), onchange: e => marcar(c.id, e.target.checked)}), c.nome))));
    }),
    ...invites.map(i => h('div', {class: 'adm-item'}, h('div', {class: 'topo'},
      h('div', {class: 'muted'}, `🔗 Convite${i.nome ? ` para ${i.nome}` : ''} — ${descreverAcesso(i.acesso, lista)} · vale até ${hora(i.expires)}`),
      h('button', {class: 'ghost', onclick: e => acao(e.target, () => api('/api/usuarios/convites/' + i.id, {method: 'DELETE'}), 'Convite cancelado.').then(carregarAdms)}, 'Cancelar convite')))),
    !users.length && !invites.length ? h('p', {class: 'muted'}, 'Nenhum ADM ainda. Gere um link de cadastro abaixo.') : '');
  $('adm-numeros').replaceChildren(...lista.map(c => h('label', {class: 'check'}, h('input', {type: 'checkbox', value: c.id}), c.nome)));
  $('adm-convidar').disabled = users.length + invites.length >= maxAdms;
  $('adm-convidar').title = $('adm-convidar').disabled ? `Limite de ${maxAdms} ADMs` : '';
}
async function salvarAdm(id, body, msg) {
  if (await acao(null, () => api('/api/usuarios/' + id, {method: 'PUT', body}), msg)) carregarAdms();
}
on('adms-gerenciar', 'click', async () => {
  $('adms-erro').textContent = ''; $('adm-link').classList.add('hidden');
  try { await carregarAdms(); $('adms-dialog').showModal(); } catch (e) { toast(e.message, true); }
});
on('adm-acesso', 'change', e => $('adm-numeros').classList.toggle('hidden', e.target.value !== 'escolher'));
on('adm-convidar', 'click', async e => {
  $('adms-erro').textContent = '';
  const tipo = $('adm-acesso').value;
  const acesso = tipo === 'escolher' ? [...$('adm-numeros').querySelectorAll('input:checked')].map(i => i.value) : tipo;
  if (tipo === 'escolher' && !acesso.length) { $('adms-erro').textContent = 'Marque pelo menos um número.'; return; }
  e.target.disabled = true;
  try {
    const r = await api('/api/usuarios/convites', {method: 'POST', body: {acesso, nome: $('adm-nome').value}});
    const campo = h('input', {readonly: true, value: r.link});
    const texto = `Olá${$('adm-nome').value ? ' ' + $('adm-nome').value.trim() : ''}! Este é o seu link para criar o acesso de ADM no painel do bot (vale por 7 dias):\n${r.link}`;
    $('adm-link').replaceChildren(
      h('p', {class: 'small'}, '✅ Link criado. Envie para a pessoa — ele só aparece agora:'),
      h('div', {class: 'link-box'}, campo,
        h('button', {onclick: () => { campo.select(); navigator.clipboard?.writeText(r.link).then(() => toast('Link copiado.'), () => document.execCommand('copy')); }}, '📋 Copiar'),
        h('a', {class: 'button', href: 'https://wa.me/?text=' + encodeURIComponent(texto), target: '_blank', rel: 'noopener'}, '💬 WhatsApp')));
    $('adm-link').classList.remove('hidden');
    $('adm-nome').value = '';
    await carregarAdms();
  } catch (err) { $('adms-erro').textContent = err.message; }
  finally { e.target.disabled = admsDados && admsDados.users.length + admsDados.invites.length >= admsDados.maxAdms; }
});
on('minha-senha', 'click', () => { $('senha-erro').textContent = ''; $('senha-form').reset(); $('senha-dialog').showModal(); });
on('senha-form', 'submit', async e => {
  e.preventDefault();
  $('senha-erro').textContent = '';
  try {
    await api('/api/minha-senha', {method: 'POST', body: {atual: $('senha-atual').value, nova: $('senha-nova').value}});
    $('senha-dialog').close(); toast('Senha alterada.');
  } catch (err) { $('senha-erro').textContent = err.message; }
});

// ---------- Números (vários WhatsApp) ----------
// Só existe quando o bot roda pelo gerenciador de números (principal.js); sem ele o seletor fica escondido.
let contas = [], timerContas = null;
const PROCESSO = {iniciando: 'Iniciando…', reiniciando: 'Reiniciando…', parado: 'Parado'};
function rotuloConta(c) {
  const [, label] = c.conexao ? CONEXAO[c.conexao] || ['warn', c.conexao] : ['bad', PROCESSO[c.processo] || c.processo];
  return c.numero ? `+${c.numero}` : label;
}
async function carregarContas() {
  try { contas = await api('/api/contas'); }
  catch { contas = []; $('contas').classList.add('hidden'); return; }
  $('contas').classList.remove('hidden');
  const sel = $('conta-seletor');
  sel.replaceChildren(...contas.map(c => h('option', {value: c.id, selected: c.selected}, `${c.nome} · ${rotuloConta(c)}`)));
  if ($('contas-dialog').open) desenharContas();
}
function desenharContas() {
  $('contas-lista').replaceChildren(...contas.map(c => {
    const [cls] = c.conexao ? CONEXAO[c.conexao] || ['warn'] : ['bad'];
    const detalhe = [rotuloConta(c), c.nomeWhatsApp, c.grupos != null && `${c.grupos} grupo(s) ativo(s)`, c.memoria && `${c.memoria} MB de memória`, c.cpu != null && `CPU ${c.cpu}%`].filter(Boolean).join(' · ');
    const quedas = c.reinicios ? `🔁 Reiniciou ${c.reinicios}x${c.ultimaQueda ? ` · última vez ${hora(c.ultimaQueda.quando)}: ${c.ultimaQueda.motivo}` : ''}` : '';
    return h('div', {class: 'conta-item' + (c.selected ? ' atual' : '')},
      h('span', {class: 'dot ' + cls}),
      h('div', {class: 'info'}, h('strong', {}, c.nome), h('div', {class: 'muted small'}, detalhe), quedas && h('div', {class: 'small aviso-inline'}, quedas)),
      h('div', {class: 'actions tight'}, ...[
        !c.selected && h('button', {class: 'primary', onclick: () => abrirConta(c.id)}, 'Abrir'),
        h('button', {class: 'ghost', onclick: e => renomearConta(e.target, c)}, 'Renomear'),
        h('button', {class: 'ghost', onclick: e => reiniciarConta(e.target, c)}, 'Reiniciar'),
        c.id !== 'principal' && eu?.papel !== 'adm' && h('button', {class: 'danger', onclick: e => removerConta(e.target, c)}, 'Remover'),
      ].filter(Boolean)));
  }));
}
async function abrirConta(id) {
  await api(`/api/contas/${id}/selecionar`, {method: 'POST'});
  location.reload();
}
async function renomearConta(btn, c) {
  const nome = prompt('Novo nome para este número:', c.nome);
  if (!nome || nome.trim() === c.nome) return;
  await acao(btn, () => api(`/api/contas/${c.id}/renomear`, {method: 'POST', body: {nome}}), 'Nome alterado.');
  carregarContas();
}
async function reiniciarConta(btn, c) {
  if (!confirm(`Reiniciar o bot do número "${c.nome}"? A sessão do WhatsApp é mantida.`)) return;
  await acao(btn, () => api(`/api/contas/${c.id}/reiniciar`, {method: 'POST'}), 'Reiniciando…');
  carregarContas();
}
async function removerConta(btn, c) {
  if (!confirm(`Remover o número "${c.nome}" do bot?\n\nO bot desse número para de funcionar. Os dados (sessão, grupos, campanhas) ficam guardados numa pasta de backup no servidor.\nPara desconectar de vez, remova também o aparelho em WhatsApp → Dispositivos conectados.`)) return;
  const r = await acao(btn, () => api(`/api/contas/${c.id}`, {method: 'DELETE'}), 'Número removido.');
  if (r && c.selected) return location.reload();
  carregarContas();
}
on('conta-seletor', 'change', e => abrirConta(e.target.value).catch(err => toast(err.message, true)));
on('contas-gerenciar', 'click', () => {
  $('contas-erro').textContent = '';
  desenharContas();
  $('contas-dialog').showModal();
  clearInterval(timerContas);
  timerContas = setInterval(() => { if (!$('contas-dialog').open) return clearInterval(timerContas); carregarContas(); }, 4000);
});
on('conta-form', 'submit', async e => {
  e.preventDefault();
  $('contas-erro').textContent = '';
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  try {
    const c = await api('/api/contas', {method: 'POST', body: {nome: $('conta-nome').value}});
    $('conta-nome').value = '';
    toast(`Número "${c.nome}" criado. Abrindo para vincular…`);
    setTimeout(() => abrirConta(c.id).catch(err => toast(err.message, true)), 1500);
  } catch (err) { $('contas-erro').textContent = err.message; }
  finally { if (btn) btn.disabled = false; }
});

// ---------- Abas e menu ----------
// Computador: menu lateral. Celular: barra de baixo + menu completo em gaveta ("Mais").
const ABAS = {
  inicio: ['Início', 'Conexão do WhatsApp e resumo do bot'],
  grupos: ['Grupos', 'Configure cada grupo: moderação, membros, mídias e interação'],
  acoes: ['Ações no grupo', 'Dispare os comandos do bot no grupo com um toque, sem digitar'],
  campanhas: ['Campanhas', 'Envios de imagens e copies para os grupos, com agenda e anti-ban'],
  ia: ['IA e atendimento', 'Atendimento automático no privado e conversa nos grupos com inteligência artificial'],
  interacao: ['Interação', 'Respostas automáticas, anúncios, ranking e enquetes'],
  figurinhas: ['Figurinhas', 'Biblioteca de figurinhas e memes do /packsticker'],
  comandos: ['Comandos', 'Todos os comandos do bot, para membros e administradores'],
  textos: ['Textos do bot', 'Frases que o bot envia nos grupos'],
  listanegra: ['Lista negra', 'Pessoas bloqueadas em todos os grupos'],
  atividade: ['Atividade', 'Histórico de moderação e ações'],
  registros: ['Registros', 'Mensagens técnicas do bot'],
  backup: ['Backup', 'Baixe ou restaure todas as configurações'],
};
const CARREGAR = () => ({acoes: carregarAcoes, comandos: carregarComandos, grupos: carregarGrupos, campanhas: carregarCampanhas, textos: carregarTextos, interacao: carregarFaq, ia: carregarIA, figurinhas: carregarFigurinhas, listanegra: carregarListaNegra, atividade: carregarEventos, registros: carregarLogs});
function abrirAba(tab, {carregar = true} = {}) {
  if (!ABAS[tab]) tab = 'inicio';
  for (const b of document.querySelectorAll('[data-tab]')) b.classList.toggle('active', b.dataset.tab === tab);
  const naBarra = [...$('bottom-nav').querySelectorAll('[data-tab]')].some(b => b.dataset.tab === tab);
  $('bottom-nav').querySelector('[data-mais]')?.classList.toggle('active', !naBarra);
  for (const s of document.querySelectorAll('.tab')) s.classList.toggle('hidden', s.id !== 'tab-' + tab);
  $('aba-titulo').textContent = ABAS[tab][0];
  $('aba-desc').textContent = ABAS[tab][1];
  document.title = `${ABAS[tab][0]} · Megatron`;
  if (location.hash.slice(1) !== tab) history.replaceState(null, '', tab === 'inicio' ? location.pathname : '#' + tab);
  fecharMenu();
  window.scrollTo({top: 0});
  if (carregar) CARREGAR()[tab]?.();
}
const abrirMenu = () => document.body.classList.add('menu-aberto');
function fecharMenu() { document.body.classList.remove('menu-aberto'); }
for (const nav of ['tabs', 'bottom-nav']) on(nav, 'click', e => {
  const b = e.target.closest('button');
  if (b?.dataset.mais) return abrirMenu();
  if (b?.dataset.tab) abrirAba(b.dataset.tab);
});
on('menu-abrir', 'click', abrirMenu);
on('menu-fechar', 'click', fecharMenu);
on('scrim', 'click', fecharMenu);
document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenu(); });
window.addEventListener('hashchange', () => abrirAba(location.hash.slice(1)));
for (const id of ['contas-gerenciar', 'adms-gerenciar', 'minha-senha']) on(id, 'click', fecharMenu);

// ---------- Início / conexão ----------
async function atualizarStatus() {
  const s = await api('/api/status');
  $('versao').textContent = 'v' + s.version;
  const [cls, label] = CONEXAO[s.connection] || ['warn', s.connection];
  $('conn-dot').className = 'dot ' + cls;
  $('conn-text').textContent = label + (s.account ? ` · +${s.account.id}` : '');
  const detalhe = s.connection === 'conectado'
    ? `Conectado como ${s.account?.name || ''} (+${s.account?.id}) desde ${hora(s.since)}.`
    : s.message || (s.connection === 'aguardando-vinculo' ? 'Vincule o número do bot usando o QR ou o código abaixo.' : label + (s.closeCode ? ` (código ${s.closeCode})` : ''));
  $('conn-detalhe').textContent = detalhe + (s.paused ? ' ⚠️ Consultas pausadas pelo limite do WhatsApp.' : '');
  $('qr-box').classList.toggle('hidden', !s.qrImage);
  if (s.qrImage && $('qr').src !== s.qrImage) $('qr').src = s.qrImage;
  $('code-box').classList.toggle('hidden', !s.code);
  $('pair-code').textContent = s.code ? s.code.replace(/^(.{4})(.{4})$/, '$1-$2') : '';
  $('vinculo').classList.toggle('hidden', !s.qrImage && !s.code);
  const st = s.stats;
  $('stats').replaceChildren(...[
    [s.groupsActive, 'grupos ativos'], [s.groupsSaved, 'grupos salvos'], [s.blacklist, 'na lista negra'],
    [st.mensagens, 'mensagens analisadas'], [st.apagadas, 'mensagens apagadas'], [st.advertencias, 'advertências'],
    [st.banimentos, 'banimentos'], [duracao(s.uptime), `no ar · ${s.memory} MB`],
  ].map(([v, l]) => h('div', {class: 'stat'}, h('div', {class: 'v'}, v), h('div', {class: 'l'}, l))));
}
async function carregarResumo() {
  const ev = await api('/api/events');
  $('eventos-resumo').replaceChildren(...(ev.length ? ev.slice(0, 12).map(itemEvento) : [h('li', {class: 'muted'}, 'Nenhuma atividade desde o início.')]));
}
function itemEvento(e) {
  const icone = {advertencia: '⚠️', banimento: '⛔', flood: '🔇', agendada: '⏰', painel: '🖥️', campanha: '📣', divulgacao: '📢', midia: '🚫'}[e.tipo] || '•';
  return h('li', {}, h('div', {class: 't'}, `${hora(e.at)} · ${e.grupo || e.group}`), `${icone} ${e.texto}`);
}
on('pair-form', 'submit', e => {
  e.preventDefault();
  const number = $('pair-number').value.replace(/\D/g, '');
  if (!confirm(`Desconectar a sessão atual e gerar código de vínculo para +${number}?`)) return;
  acao(e.submitter, () => api('/api/relink', {method: 'POST', body: {number, fresh: true}}), 'Gerando código… aguarde alguns segundos.').then(atualizarStatus);
});
on('novo-qr', 'click', e => {
  if (!confirm('Desconectar a sessão atual e gerar um novo QR code?')) return;
  acao(e.target, () => api('/api/relink', {method: 'POST', body: {fresh: true}}), 'Gerando QR… aguarde alguns segundos.').then(atualizarStatus);
});
on('reconectar', 'click', e => acao(e.target, () => api('/api/relink', {method: 'POST', body: {fresh: false}}), 'Reconectando…').then(atualizarStatus));

// ---------- Grupos ----------
async function carregarGrupos(force = false) {
  grupos = await api('/api/groups' + (force ? '?force=1' : ''));
  desenharGrupos();
}
function desenharGrupos() {
  const filtro = $('filtro-grupos').value.toLowerCase(), soAtivos = $('so-ativos').checked;
  const lista = grupos.filter(g => (!soAtivos || g.active) && g.subject.toLowerCase().includes(filtro));
  $('lista-grupos').replaceChildren(...(lista.length ? lista.map(g => h('button', {class: 'group', onclick: () => abrirGrupo(g.id)},
    h('div', {class: 'name'}, g.subject),
    h('div', {class: 'tags'},
      h('span', {class: 'badge ' + (g.active ? 'on' : 'off')}, g.active ? 'Ativo' : 'Inativo'),
      g.botAdmin === false && h('span', {class: 'badge off'}, 'Bot sem admin'),
      g.participants != null && h('span', {class: 'badge'}, `${g.participants} membros`),
      g.closed != null && h('span', {class: 'badge'}, g.closed ? '🔒 Fechado' : '🔓 Aberto'),
      g.vip && h('span', {class: 'badge on'}, 'VIP'),
      g.schedule && h('span', {class: 'badge'}, `🕒 ${g.schedule.open}–${g.schedule.close}`),
      g.scheduled > 0 && h('span', {class: 'badge'}, `⏰ ${g.scheduled}`),
      g.warnings > 0 && h('span', {class: 'badge'}, `⚠️ ${g.warnings}`),
    ))) : [h('p', {class: 'muted'}, 'Nenhum grupo. Conecte o bot e adicione-o a um grupo.')]));
}
on('filtro-grupos', 'input', desenharGrupos);
on('so-ativos', 'change', desenharGrupos);
on('atualizar-grupos', 'click', e => acao(e.target, () => carregarGrupos(true)));
on('exportar-todos', 'click', e => baixar(e.target, '/api/export?formato=csv'));

async function abrirGrupo(id) {
  grupoAberto = id;
  const g = await acao(null, () => api('/api/groups/' + encodeURIComponent(id)));
  if (!g) return;
  $('g-titulo').textContent = g.subject;
  desenharGrupo(g);
  if (!$('grupo-dialog').open) $('grupo-dialog').showModal();
}
async function salvarGrupo(btn, patch, msg = 'Salvo.') {
  const g = await acao(btn, () => api('/api/groups/' + encodeURIComponent(grupoAberto), {method: 'PATCH', body: patch}), msg);
  if (g) { desenharGrupo(g); carregarGrupos().catch(() => {}); }
}
async function acaoGrupo(btn, body, msg) {
  const r = await acao(btn, () => api('/api/groups/' + encodeURIComponent(grupoAberto) + '/action', {method: 'POST', body}), msg);
  if (r) abrirGrupo(grupoAberto);
  return r;
}
// Download de arquivo gerado pelo bot (planilha ou lista de números).
async function baixar(btn, url) {
  btn.disabled = true;
  try {
    const res = await fetch(url, {credentials: 'same-origin'});
    if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(data.erro || `Erro ${res.status}`); }
    const nome = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'membros.csv';
    const a = h('a', {href: URL.createObjectURL(await res.blob()), download: nome});
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Arquivo baixado: ' + nome);
  } catch (e) { toast(e.message, true); }
  finally { btn.disabled = false; }
}
// Seção "Extrair números": participantes do grupo.
function secaoExtrair(g) {
  const base = '/api/groups/' + encodeURIComponent(g.id) + '/export';
  return h('div', {class: 'section'}, h('h3', {}, '📤 Extrair números'),
    h('p', {class: 'muted small'}, 'Planilha com número e cargo de cada participante, ou só a lista de números (para colar em "Adicionar membros" de outro grupo). Números que o WhatsApp oculta pela privacidade aparecem como "oculto". No grupo: /extrair envia a planilha no seu privado.'),
    h('div', {class: 'actions'},
      h('button', {onclick: e => baixar(e.target, base + '?formato=csv')}, '📊 Baixar planilha (CSV)'),
      h('button', {class: 'ghost', onclick: e => baixar(e.target, base + '?formato=txt')}, '📄 Baixar só os números (TXT)')));
}
// Seção "Adicionar membros": arquivo (TXT, CSV, VCF, XLSX) ou lista colada → prévia → adição em segundo plano.
const ESTADOS_ADD = {rodando: '⏳ Adicionando', pausado: '⏸️ Pausado', concluido: '✅ Concluído', cancelado: '⛔ Cancelado'};
const RESULTADOS_ADD = [['ok', '✅ adicionados'], ['convite', '📨 convite no privado'], ['privacidade', '🔒 privacidade'], ['saiu', '🚪 saíram recentemente'], ['ja', '👥 já estavam'], ['naoexiste', '❌ sem WhatsApp'], ['listanegra', '🚫 lista negra'], ['falha', '⚠️ não confirmados'], ['tempo', '⏱️ sem resposta'], ['pendente', '⏭️ não processados']];
let timerAdd = null;
function blocoJob(g) {
  const j = g.addJob;
  if (!j) return h('div', {id: 'add-job'});
  const pct = j.total ? Math.round(j.done / j.total * 100) : 0;
  const acao = (action, msg) => e => acaoGrupo(e.target, {action}, msg);
  return h('div', {id: 'add-job', class: 'add-job'},
    h('div', {class: 'toolbar'}, h('strong', {}, `${ESTADOS_ADD[j.state] || j.state} — ${j.done} de ${j.total}`),
      j.state === 'rodando' && h('button', {class: 'ghost', onclick: acao('addPause', 'Pausando…')}, '⏸️ Pausar'),
      j.state === 'pausado' && j.pending > 0 && h('button', {onclick: acao('addResume', 'Continuando…')}, '▶️ Continuar'),
      ['rodando', 'pausado'].includes(j.state) && h('button', {class: 'danger', onclick: e => confirm('Cancelar a adição? Os números restantes não serão adicionados.') && acaoGrupo(e.target, {action: 'addCancel'}, 'Cancelado.')}, 'Cancelar'),
      h('button', {class: 'ghost', onclick: e => baixar(e.target, '/api/groups/' + encodeURIComponent(g.id) + '/add/report')}, '📄 Relatório')),
    h('div', {class: 'barra'}, (() => { const d = h('div'); d.style.width = pct + '%'; return d; })()), // CSP: sem style inline
    h('p', {class: 'muted small'}, j.phase || '', j.until ? ` até ${new Date(j.until).toLocaleTimeString('pt-BR', {timeZone: 'America/Sao_Paulo'})}` : ''),
    h('div', {class: 'tags'}, ...RESULTADOS_ADD.filter(([k]) => j.counts[k]).map(([k, l]) => h('span', {class: 'badge' + (k === 'ok' ? ' on' : '')}, `${j.counts[k]} ${l}`))));
}
function acompanharJob(g) {
  clearInterval(timerAdd);
  if (g.addJob?.state !== 'rodando') return;
  timerAdd = setInterval(async () => {
    if (!$('grupo-dialog').open || grupoAberto !== g.id) return clearInterval(timerAdd);
    try {
      const novo = await api('/api/groups/' + encodeURIComponent(g.id));
      $('add-job')?.replaceWith(blocoJob(novo));
      if (novo.addJob?.state !== 'rodando') { clearInterval(timerAdd); abrirGrupo(g.id); }
    } catch {}
  }, 4000);
}
function secaoAdicionar(g) {
  const arquivo = h('input', {type: 'file', accept: '.txt,.csv,.vcf,.xlsx,text/plain,text/csv,text/vcard', class: 'hidden'});
  const nomeArquivo = h('span', {class: 'muted small'}, 'Nenhum arquivo');
  const lista = h('textarea', {rows: 4, placeholder: 'Ou cole os números aqui (um por linha, ou separados por vírgula). Ex.:\n17 99999-9999\n+55 11 98888-7777'});
  const ddi = h('input', {type: 'checkbox', checked: true});
  const previa = h('div');
  arquivo.addEventListener('change', () => { nomeArquivo.textContent = arquivo.files[0]?.name || 'Nenhum arquivo'; });
  const ler = async btn => {
    const file = arquivo.files[0];
    if (!file && !lista.value.trim()) return toast('Escolha um arquivo ou cole os números.', true);
    btn.disabled = true;
    try {
      const url = '/api/groups/' + encodeURIComponent(g.id) + '/add/preview?ddi=' + (ddi.checked ? '55' : '') + (file ? '&nome=' + encodeURIComponent(file.name) : '');
      const res = await fetch(url, {method: 'POST', credentials: 'same-origin', headers: {'X-Painel': '1', 'Content-Type': file ? 'application/octet-stream' : 'application/json'}, body: file || JSON.stringify({text: lista.value})});
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.erro || `Erro ${res.status}`);
      previa.replaceChildren(montarPrevia(g, r));
    } catch (e) { toast(e.message, true); }
    finally { btn.disabled = false; }
  };
  setTimeout(() => acompanharJob(g));
  return h('div', {class: 'section'}, h('h3', {}, '➕ Adicionar membros em massa'),
    h('p', {class: 'muted small'}, 'Envie um arquivo — TXT, CSV, planilha do Excel (.xlsx) ou contatos exportados do celular (.vcf) — ou cole a lista. O bot encontra os números, ignora repetidos e quem já está no grupo, e adiciona em segundo plano com pausas anti-ban. No grupo: envie o arquivo com /adicionar na legenda.'),
    blocoJob(g),
    h('div', {class: 'row add-arquivo'}, h('label', {class: 'button upload'}, '📁 Escolher arquivo', arquivo), nomeArquivo),
    lista,
    h('div', {class: 'row'}, h('label', {class: 'check'}, ddi, 'Colocar 55 (Brasil) nos números sem código do país'),
      h('button', {class: 'primary', onclick: e => ler(e.target)}, '🔍 Ler números')),
    previa);
}
function montarPrevia(g, r) {
  const ritmo = h('select', {}, ...Object.entries(r.paces).map(([k, p]) => h('option', {value: k, selected: k === 'normal'}, `${p.nome} — ${p.min}–${p.max} s entre números, pausa de ${p.pause} min a cada ${p.batch}`)));
  const convite = h('input', {type: 'checkbox'});
  const tempo = h('span', {class: 'muted small'});
  const calc = () => { const p = r.paces[ritmo.value]; const min = Math.ceil((r.numbers.length * (p.min + p.max) / 2 + Math.floor(r.numbers.length / p.batch) * p.pause * 60) / 60); tempo.textContent = `Tempo estimado: ~${min} min.`; };
  ritmo.addEventListener('change', calc); calc();
  const excede = r.numbers.length > r.max;
  return h('div', {class: 'add-previa'},
    h('div', {class: 'tags'},
      h('span', {class: 'badge on'}, `${r.numbers.length} para adicionar`),
      r.members > 0 && h('span', {class: 'badge'}, `${r.members} já no grupo`),
      r.duplicates > 0 && h('span', {class: 'badge'}, `${r.duplicates} repetidos`),
      r.invalidCount > 0 && h('span', {class: 'badge off', title: r.invalid.join(', ')}, `${r.invalidCount} inválidos`)),
    r.invalidCount > 0 && h('p', {class: 'muted small'}, 'Exemplos inválidos: ' + r.invalid.join(', ')),
    r.numbers.length > 0 && h('details', {}, h('summary', {class: 'muted small'}, 'Ver números'), h('p', {class: 'small add-numeros'}, r.numbers.join(', '))),
    excede ? h('p', {class: 'erro'}, `Máximo de ${r.max} números por vez. Divida o arquivo.`) : null,
    r.numbers.length > 0 && !excede && h('div', {},
      h('label', {}, 'Ritmo'), ritmo, tempo,
      h('label', {class: 'check'}, convite, 'Enviar convite no privado para quem bloqueia pela privacidade (como o app do WhatsApp faz — aumenta o risco de bloqueio do número)'),
      h('button', {class: 'primary', onclick: async e => {
        if (!confirm(`Adicionar ${r.numbers.length} número(s) ao grupo?`)) return;
        const ok = await acaoGrupo(e.target, {action: 'addStart', numbers: r.numbers, pace: ritmo.value, sendInvite: convite.checked}, 'Adição iniciada.');
        if (ok) toast(`Adicionando ${r.numbers.length} número(s) em segundo plano.`);
      }}, `➕ Adicionar ${r.numbers.length} número(s)`)));
}
// Seção "Limite de divulgação": quantas vezes por dia cada membro pode divulgar.
const CONTA_DIVULGACAO = [['links', '🔗 Mensagens com link'], ['anuncios', '🛍️ Anúncios do /anunciar'], ['vendas', '💰 Mensagens de venda (vendo, promoção, R$, chama no pv…)']];
function secaoDivulgacao(g) {
  const p = g.promo || {limit: 0, gapHours: 0, count: {}, punish: 'apagar'};
  const salvar = (patch, msg) => salvarGrupo(null, {promo: patch}, msg);
  const limite = h('select', {onchange: e => salvar({limit: Number(e.target.value)}, Number(e.target.value) ? 'Limite salvo.' : 'Limite desligado.')},
    h('option', {value: 0, selected: !p.limit}, 'Sem limite (desligado)'),
    ...[1, 2, 3, 4, 5, 10].map(n => h('option', {value: n, selected: p.limit === n}, `${n} ${n === 1 ? 'vez' : 'vezes'} por dia`)),
    ![0, 1, 2, 3, 4, 5, 10].includes(p.limit) && h('option', {value: p.limit, selected: true}, `${p.limit} vezes por dia`));
  const intervalo = h('select', {onchange: e => salvar({gapHours: Number(e.target.value)}, 'Intervalo salvo.')},
    ...[0, 1, 2, 3, 4, 6, 8, 12].map(n => h('option', {value: n, selected: p.gapHours === n}, n ? `${n} h entre uma e outra` : 'Sem intervalo mínimo')),
    ![0, 1, 2, 3, 4, 6, 8, 12].includes(p.gapHours) && h('option', {value: p.gapHours, selected: true}, `${p.gapHours} h entre uma e outra`));
  const modo = h('select', {onchange: e => salvar({punish: e.target.value}, 'Modo salvo.')},
    h('option', {value: 'apagar', selected: p.punish === 'apagar'}, 'Apagar e avisar (sem advertência)'),
    h('option', {value: 'advertir', selected: p.punish === 'advertir'}, 'Apagar e dar advertência (3 = remoção)'));
  const hoje = g.promoToday || [];
  return h('div', {class: 'section'}, h('h3', {}, '📢 Limite de divulgação por pessoa'),
    h('p', {class: 'muted small'}, 'Cada membro pode divulgar só algumas vezes por dia; o que passar do limite é apagado. Reinicia à meia-noite (Brasília). Administradores e parceiros com cota própria (/autorizado @ N) não entram no limite. No grupo: /divulgacao 2, /divulgacao off; o membro vê o próprio uso com /divulgacao.'),
    h('div', {class: 'row'}, h('label', {}, 'Limite por pessoa', limite), h('label', {}, 'Intervalo mínimo', intervalo)),
    h('label', {}, 'Conta como divulgação'),
    h('div', {class: 'switches'}, ...CONTA_DIVULGACAO.map(([k, label]) => h('label', {class: 'check'},
      h('input', {type: 'checkbox', checked: p.count?.[k] !== false, onchange: e => salvar({count: {[k]: e.target.checked}})}), label))),
    h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: !!p.allowLinks, onchange: e => salvar({allowLinks: e.target.checked, ...(e.target.checked ? {count: {links: true}} : {})}, e.target.checked ? 'Links liberados dentro do limite.' : 'Links seguem só o antilink.')}),
      'Liberar links dentro do limite, mesmo com o antilink ligado (links de golpe continuam bloqueados)'),
    h('label', {}, 'O que fazer com quem passar do limite'), modo,
    p.limit > 0 && h('div', {},
      h('h4', {}, `Divulgações de hoje (${hoje.length} pessoa${hoje.length === 1 ? '' : 's'})`),
      hoje.length ? h('div', {}, ...hoje.map(u => h('div', {class: 'list-item'},
        h('span', {}, `+${u.number} — ${u.used}/${p.limit}${u.used >= p.limit ? ' (limite atingido)' : ''}`),
        h('button', {class: 'ghost', onclick: e => acaoGrupo(e.target, {action: 'resetPromo', id: u.id}, 'Contagem zerada.')}, 'Zerar'))))
        : h('p', {class: 'muted small'}, 'Ninguém divulgou hoje.'),
      hoje.length > 0 && h('button', {class: 'ghost', onclick: e => confirm('Zerar a contagem de hoje de todos?') && acaoGrupo(e.target, {action: 'resetPromo'}, 'Contagens zeradas.')}, 'Zerar todos')));
}
// Seção "Mídias bloqueadas": tipos que membros não podem enviar.
const TIPOS_MIDIA = [['imagem', '🖼️ Imagens'], ['video', '🎬 Vídeos e GIFs'], ['figurinha', '🙂 Figurinhas'], ['audio', '🎤 Áudios'], ['documento', '📄 Documentos']];
function secaoMidia(g) {
  const modo = h('select', {onchange: e => salvarGrupo(null, {mediaPunish: e.target.value}, 'Modo salvo.')},
    h('option', {value: 'apagar', selected: g.mediaPunish === 'apagar'}, 'Apagar e avisar (sem advertência)'),
    h('option', {value: 'advertir', selected: g.mediaPunish === 'advertir'}, 'Apagar e dar advertência (3 = remoção)'));
  return h('div', {class: 'section'}, h('h3', {}, '🚫 Mídias bloqueadas para membros'),
    h('p', {class: 'muted small'}, 'Administradores sempre podem enviar. Fotos com /anunciar ou /s na legenda continuam funcionando. No grupo: /bloquear imagem e /liberar imagem.'),
    h('div', {class: 'switches'}, ...TIPOS_MIDIA.map(([k, label]) => h('label', {class: 'check'},
      h('input', {type: 'checkbox', checked: !!g.blockMedia?.[k], onchange: e => salvarGrupo(null, {blockMedia: {[k]: e.target.checked}}, e.target.checked ? 'Bloqueado.' : 'Liberado.')}), label))),
    h('label', {}, 'O que fazer quando um membro enviar'), modo);
}
// Seção "Interação" do grupo: funções do pacote de engajamento.
async function enviarImagem(file) {
  const res = await fetch('/api/media', {method: 'POST', headers: {'X-Painel': '1', 'Content-Type': 'application/octet-stream'}, body: file, credentials: 'same-origin'});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.erro || `Erro ${res.status}`);
  return data.id;
}
function secaoInteracao(g, sw) {
  const pergunta = h('input', {maxlength: 255, placeholder: 'Pergunta da enquete'});
  const opcoes = h('textarea', {rows: 3, placeholder: 'Uma opção por linha (2 a 12)'});
  const multipla = h('input', {type: 'checkbox'});
  const arquivo = h('input', {type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'hidden', onchange: async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { const id = await enviarImagem(file); await salvarGrupo(null, {welcomeImage: id}, 'Imagem de boas-vindas salva.'); }
    catch (err) { toast(err.message, true); }
  }});
  return h('div', {class: 'section'}, h('h3', {}, '💬 Interação'),
    h('div', {class: 'switches'},
      sw('autoReply', 'Respostas automáticas'), sw('weeklyRanking', 'Ranking semanal (segunda, 9h)'),
      sw('rankingCommand', 'Membros podem usar /ranking'), sw('ads', 'Anúncio padronizado (/anunciar)'),
      sw('adTips', 'Dica para anúncio sem preço'), sw('welcomeIntro', 'Convidar novatos a se apresentar'), sw('welcomeCard', 'Cartão de boas-vindas com a foto de quem entrou')),
    h('label', {}, 'Imagem de boas-vindas'),
    h('div', {class: 'row welcome-img'},
      g.welcomeImage ? h('img', {src: '/api/media/' + g.welcomeImage, alt: 'Imagem de boas-vindas', class: 'welcome-thumb'}) : h('span', {class: 'muted small'}, g.welcomeCard ? 'Com o cartão ligado, esta imagem só é usada quando entram mais de 3 pessoas de uma vez.' : 'Sem imagem — boas-vindas só em texto.'),
      h('label', {class: 'button upload'}, g.welcomeImage ? 'Trocar imagem' : '📷 Escolher imagem', arquivo),
      g.welcomeImage && h('button', {class: 'ghost', onclick: e => salvarGrupo(e.target, {welcomeImage: null}, 'Imagem removida.')}, 'Remover')),
    h('label', {}, `Ranking desta semana${g.rankingTop.length ? '' : ' — ainda sem mensagens contadas'}`),
    ...g.rankingTop.map((p, i) => h('div', {class: 'list-item'}, h('span', {}, `${i + 1}. ${p.number}`), h('span', {class: 'muted'}, `${p.count} mensagens`))),
    h('div', {class: 'actions'}, h('button', {onclick: e => confirm('Publicar o ranking desta semana no grupo?') && acaoGrupo(e.target, {action: 'postRanking'}, 'Ranking publicado.')}, '🏆 Publicar ranking agora')),
    h('label', {}, 'Criar enquete'), pergunta, opcoes,
    h('div', {class: 'row'}, h('label', {class: 'check'}, multipla, 'Permitir várias respostas'),
      h('button', {class: 'primary', onclick: async e => {
        const ok = await acaoGrupo(e.target, {action: 'poll', question: pergunta.value, options: opcoes.value.split('\n'), multiple: multipla.checked}, 'Enquete enviada.');
        if (ok) { pergunta.value = ''; opcoes.value = ''; }
      }}, '📊 Enviar enquete')));
}
function desenharGrupo(g) {
  const sw = (key, label) => h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: !!g[key], onchange: e => salvarGrupo(null, {[key]: e.target.checked})}), label);
  const rules = h('textarea', {rows: 8, maxlength: 3000}); rules.value = g.rules;
  const welcome = h('textarea', {rows: 4, maxlength: 2000, placeholder: 'Vazio = mensagem padrão. Use {membros} e {grupo}.'}); welcome.value = g.welcomeMessage;
  const links = h('textarea', {rows: 3, placeholder: 'Um link por linha'}); links.value = g.allowedLinks.join('\n');
  const words = h('textarea', {rows: 3, placeholder: 'Uma palavra ou expressão por linha'}); words.value = g.bannedWords.join('\n');
  const open = h('input', {type: 'time', value: g.schedule?.open || ''}), close = h('input', {type: 'time', value: g.schedule?.close || ''});
  const msg = h('textarea', {rows: 3, maxlength: 4000, placeholder: 'Mensagem para o grupo'}), msgMark = h('input', {type: 'checkbox'});
  const agHora = h('input', {type: 'time', value: '08:00'}), agTexto = h('textarea', {rows: 3, maxlength: 3000, placeholder: 'Texto da mensagem automática'}), agMark = h('input', {type: 'checkbox'});
  const agDias = DIAS.map((d, i) => h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: true, value: i}), d));

  $('g-corpo').replaceChildren(...[ // filter: itens opcionais desligados não viram texto
    h('div', {class: 'tags'},
      h('span', {class: 'badge ' + (g.active ? 'on' : 'off')}, g.active ? 'Ativo' : 'Inativo'),
      g.botAdmin === false && h('span', {class: 'badge off'}, 'O bot não é admin'),
      g.participants != null && h('span', {class: 'badge'}, `${g.participants} membros`),
      g.closed != null && h('span', {class: 'badge'}, g.closed ? '🔒 Fechado' : '🔓 Aberto'),
      h('span', {class: 'badge'}, g.id)),
    h('div', {class: 'section'}, h('h3', {}, 'Funções'),
      h('div', {class: 'switches'}, sw('active', 'Bot ativo neste grupo'), sw('antiLink', 'Antilink (3 avisos = ban)'), sw('antiVenda', 'Apagar venda em texto e anúncios de quem não é parceiro'), sw('antiFlood', 'Antiflood (5 msgs/5s)'),
        sw('welcome', 'Boas-vindas'), sw('manualApproval', 'Aprovação de entradas'), sw('vip', 'Grupo VIP'), sw('savedGroup', 'Grupo salvo'))),
    secaoExtrair(g),
    secaoAdicionar(g),
    secaoDivulgacao(g),
    secaoMidia(g),
    secaoInteracao(g, sw),
    h('div', {class: 'section'}, h('h3', {}, 'Abrir / fechar agora'),
      h('div', {class: 'actions'},
        h('button', {onclick: e => acaoGrupo(e.target, {action: 'open'}, 'Grupo aberto.')}, '🔓 Abrir grupo'),
        h('button', {onclick: e => acaoGrupo(e.target, {action: 'close'}, 'Grupo fechado.')}, '🔒 Fechar grupo'))),
    h('div', {class: 'section'}, h('h3', {}, 'Horário automático (Brasília)'),
      h('div', {class: 'row'}, h('div', {}, h('label', {}, 'Abrir às'), open), h('div', {}, h('label', {}, 'Fechar às'), close),
        h('button', {class: 'primary', onclick: e => salvarGrupo(e.target, {schedule: {open: open.value, close: close.value}}, 'Horário salvo.')}, 'Salvar'),
        g.schedule && h('button', {class: 'ghost', onclick: e => salvarGrupo(e.target, {schedule: null}, 'Horário desligado.')}, 'Desligar'))),
    h('div', {class: 'section'}, h('h3', {}, 'Enviar mensagem'), msg,
      h('div', {class: 'row'}, h('label', {class: 'check'}, msgMark, 'Marcar todos (menção oculta)'),
        h('button', {class: 'primary', onclick: async e => { if (await acaoGrupo(e.target, {action: 'send', text: msg.value, mention: msgMark.checked}, 'Mensagem enviada.')) msg.value = ''; }}, 'Enviar'))),
    h('div', {class: 'section'}, h('h3', {}, `Mensagens automáticas (${g.scheduledMessages.length}/20)`),
      ...g.scheduledMessages.map(m => h('div', {class: 'list-item'},
        h('div', {}, h('strong', {}, m.time), ' · ', m.days.length === 7 ? 'todos os dias' : m.days.map(d => DIAS[d]).join(', '), m.mention ? ' · marca todos' : '', h('div', {class: 'muted'}, m.text)),
        h('button', {class: 'danger', onclick: e => acaoGrupo(e.target, {action: 'removeScheduled', id: m.id}, 'Removido.')}, 'Remover'))),
      h('label', {}, 'Nova mensagem automática'),
      h('div', {class: 'row'}, h('div', {}, h('label', {}, 'Horário'), agHora)), agTexto,
      h('div', {}, ...agDias), h('label', {class: 'check'}, agMark, 'Marcar todos'),
      h('button', {class: 'primary', onclick: e => acaoGrupo(e.target, {action: 'addScheduled', time: agHora.value, text: agTexto.value, mention: agMark.checked,
        days: agDias.map(l => l.firstChild).filter(c => c.checked).map(c => Number(c.value))}, 'Agendado.')}, 'Agendar')),
    h('div', {class: 'section'}, h('h3', {}, 'Mensagem de boas-vindas'), welcome,
      h('button', {class: 'primary', onclick: e => salvarGrupo(e.target, {welcomeMessage: welcome.value})}, 'Salvar boas-vindas')),
    h('div', {class: 'section'}, h('h3', {}, 'Regras do grupo (/regras)'), rules,
      h('button', {class: 'primary', onclick: e => salvarGrupo(e.target, {rules: rules.value})}, 'Salvar regras')),
    h('div', {class: 'section'}, h('h3', {}, 'Links autorizados'), links,
      h('button', {class: 'primary', onclick: e => salvarGrupo(e.target, {allowedLinks: links.value.split('\n').map(s => s.trim()).filter(Boolean)})}, 'Salvar links')),
    h('div', {class: 'section'}, h('h3', {}, 'Palavras proibidas'), h('p', {class: 'muted small'}, 'Mensagens de membros com estes termos são apagadas e geram advertência.'), words,
      h('button', {class: 'primary', onclick: e => salvarGrupo(e.target, {bannedWords: words.value.split('\n').map(s => s.trim()).filter(Boolean)})}, 'Salvar palavras')),
    h('div', {class: 'section'}, h('h3', {}, `Advertências (${g.warningList.length})`),
      ...g.warningList.map(w => h('div', {class: 'list-item'}, h('span', {}, `${w.number} — ${w.count}/3`),
        h('button', {class: 'ghost', onclick: e => acaoGrupo(e.target, {action: 'clearWarning', id: w.id}, 'Zerado.')}, 'Zerar'))),
      g.warningList.length > 1 && h('button', {class: 'danger', onclick: e => confirm('Zerar todas as advertências?') && acaoGrupo(e.target, {action: 'clearAllWarnings'}, 'Advertências zeradas.')}, 'Zerar todas')),
    g.silenced.length > 0 && h('div', {class: 'section'}, h('h3', {}, 'Silenciados'),
      ...g.silenced.map(s => h('div', {class: 'list-item'}, h('span', {}, `${s.number} — até ${hora(s.until)}`),
        h('button', {class: 'ghost', onclick: e => acaoGrupo(e.target, {action: 'unmute', id: s.id}, 'Liberado.')}, 'Liberar')))),
    h('div', {class: 'section'}, h('h3', {}, `🤝 Autorizados a divulgar (${g.partnerList.length})`),
      h('p', {class: 'muted small'}, 'Quem está autorizado pode mandar links (até a cota por dia), mesmo com o antilink ligado, e não entra no limite de divulgação. No grupo: /autorizado @pessoa 2.'),
      ...g.partnerList.map(p => h('div', {class: 'list-item'}, h('span', {}, `+${p.number}`), h('span', {class: 'muted'}, `${p.used}/${p.limit} hoje`))),
      h('button', {class: 'primary', onclick: () => abrirMembros(g.id, 'divulgar', g.subject)}, '👥 Escolher membros para autorizar')),
  ].filter(Boolean));
}

// ---------- Lista negra ----------
async function carregarListaNegra() { listaNegra = await api('/api/blacklist'); desenharListaNegra(); }
function desenharListaNegra() {
  const f = $('bl-filtro').value.toLowerCase();
  const lista = listaNegra.filter(i => (i.number + ' ' + i.reason).toLowerCase().includes(f));
  $('bl-total').textContent = listaNegra.length;
  $('bl-lista').replaceChildren(...lista.map(i => h('tr', {},
    h('td', {}, i.number), h('td', {}, i.reason), h('td', {class: 'muted'}, i.addedAt ? hora(i.addedAt) : '—'),
    h('td', {}, h('button', {class: 'ghost', onclick: async e => { if (confirm(`Retirar ${i.number} da lista negra?`) && await acao(e.target, () => api('/api/blacklist', {method: 'DELETE', body: {id: i.ids[0]}}), 'Removido.')) carregarListaNegra(); }}, 'Remover')))));
}
on('bl-filtro', 'input', desenharListaNegra);
on('bl-form', 'submit', async e => {
  e.preventDefault();
  if (await acao(e.submitter, () => api('/api/blacklist', {method: 'POST', body: {number: $('bl-numero').value, reason: $('bl-motivo').value}}), 'Adicionado à lista negra.')) {
    $('bl-numero').value = ''; $('bl-motivo').value = ''; carregarListaNegra();
  }
});

// ---------- Atividade e registros ----------
async function carregarEventos() {
  const ev = await api('/api/events');
  $('eventos').replaceChildren(...(ev.length ? ev.map(itemEvento) : [h('li', {class: 'muted'}, 'Nenhuma atividade desde o início.')]));
}
async function carregarLogs() {
  const logs = await api('/api/logs');
  const pre = $('logs');
  pre.replaceChildren(...logs.map(l => h('div', {class: l.level === 'error' ? 'error' : ''}, `[${new Date(l.at).toLocaleTimeString('pt-BR')}] ${l.text}`)));
  pre.scrollTop = pre.scrollHeight;
}
on('atualizar-logs', 'click', carregarLogs);

// ---------- Backup ----------
on('restore', 'click', async e => {
  const file = $('restore-file').files[0];
  if (!file) return toast('Escolha o arquivo de backup.', true);
  if (!confirm('Substituir TODAS as configurações atuais pelo backup?')) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('Arquivo inválido.', true); }
  const r = await acao(e.target, () => api('/api/backup', {method: 'POST', body: data}));
  if (r) toast(`Restaurado: ${r.groups} grupo(s), ${r.blacklist} registro(s) na lista negra.`);
});

// ---------- Início ----------
async function iniciar() {
  $('carregando')?.classList.add('hidden');
  try { await atualizarStatus(); }
  catch (e) {
    // 502: o bot do número escolhido ainda está iniciando (gerenciador de números). O painel abre e tenta de novo.
    if (e.status !== 502) { mostrarLogin(); if (e.status === 403) $('login-erro').textContent = e.message; return; }
    $('conn-dot').className = 'dot warn'; $('conn-text').textContent = 'Iniciando…'; $('conn-detalhe').textContent = e.message;
  }
  $('login').classList.add('hidden'); $('app').classList.remove('hidden');
  carregarResumo().catch(() => {});
  abrirAba(location.hash.slice(1) || 'inicio');
  carregarEu();
  carregarContas();
  clearInterval(statusTimer);
  statusTimer = setInterval(() => {
    atualizarStatus().catch(() => {});
    if (!$('tab-inicio').classList.contains('hidden')) carregarResumo().catch(() => {});
    if (!$('tab-campanhas').classList.contains('hidden') && !$('campanha-dialog').open) carregarCampanhas().catch(() => {});
  }, 4000);
}
iniciar();
