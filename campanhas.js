'use strict';
// Aba Campanhas: imagens + copy enviadas agora, numa data ou em horários fixos.
// Usa $, h, api, acao, toast, hora e DIAS definidos em app.js.
let campanhasDados = {campaigns: [], copies: [], history: [], running: false};
let gruposCampanha = [];
let editando = null; // {id?, media:[], copies:[], groups:Set, times:[], days:Set}

const STATUS = {agendada: ['on', 'Agendada'], enviada: ['', 'Enviada'], perdida: ['off', 'Perdida']};
const imgUrl = id => '/api/media/' + id;

// Formatação do WhatsApp (*negrito*, _itálico_, ~riscado~, ```mono```) montada com nós de texto.
function waFormat(text) {
  const frag = document.createDocumentFragment();
  const re = /```([^`]+)```|\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    const [tag, value] = m[1] != null ? ['code', m[1]] : m[2] != null ? ['strong', m[2]] : m[3] != null ? ['em', m[3]] : ['s', m[4]];
    frag.append(h(tag, {}, value));
    last = re.lastIndex;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}
function exemploCopy(text, grupo = 'Grupo de exemplo') {
  const now = new Date();
  return text.replaceAll('{grupo}', grupo).replaceAll('{data}', now.toLocaleDateString('pt-BR')).replaceAll('{dia}', now.toLocaleDateString('pt-BR', {weekday: 'long'}));
}
const DESTINOS = {todos: 'Todos os grupos', ativos: 'Grupos com o bot ativo'};
const destinoDe = c => c.target || (c.allActive ? 'todos' : 'escolher');
const descreverDestino = c => DESTINOS[destinoDe(c)] || `${c.groups.length} grupo(s)`;
function descreverAgenda(c) {
  const s = c.schedule;
  if (s.type === 'now') return 'Envio imediato';
  if (s.type === 'once') return 'Em ' + hora(s.at);
  const dias = s.days.length === 7 ? 'todos os dias' : s.days.join() === '1,2,3,4,5' ? 'dias úteis' : s.days.join() === '0,6' ? 'fins de semana' : s.days.map(d => DIAS[d]).join(', ');
  return `${s.times.join(', ')} · ${dias}`;
}

async function carregarCampanhas() {
  campanhasDados = await api('/api/campaigns');
  desenharCampanhas();
}
function desenharCampanhas() {
  const {campaigns, copies, history, running} = campanhasDados;
  desenharProgresso();
  desenharAntiban();
  desenharAgendaGeral();
  const lista = [...campaigns].sort((a, b) => (b.nextRun ? 1 : 0) - (a.nextRun ? 1 : 0) || (a.nextRun || 0) - (b.nextRun || 0) || b.updatedAt - a.updatedAt);
  $('lista-campanhas').replaceChildren(...(lista.length ? lista.map(cardCampanha) : [h('div', {class: 'card muted'}, 'Nenhuma campanha ainda. Clique em "+ Nova campanha" para enviar imagens com copy aos grupos.')]));
  $('lista-copies').replaceChildren(...(copies.length ? copies.map(c => h('div', {class: 'list-item'},
    h('div', {class: 'copy-item'}, h('strong', {}, c.title), h('div', {class: 'muted clamp'}, c.text)),
    h('div', {class: 'actions tight'},
      h('button', {class: 'ghost', onclick: () => abrirCopy(c)}, 'Editar'),
      h('button', {class: 'ghost', onclick: async e => { if (confirm(`Excluir a copy "${c.title}"?`) && await acao(e.target, () => api('/api/copies/' + c.id, {method: 'DELETE'}), 'Copy excluída.')) carregarCampanhas(); }}, 'Excluir'))))
    : [h('p', {class: 'muted'}, 'Salve textos de venda para reutilizar nas campanhas.')]));
  $('historico').replaceChildren(...(history.length ? history.map(e => h('li', {},
    h('div', {class: 't'}, `${hora(e.at)} · ${e.name}`), `${e.ok ? '✅' : e.skipped ? '⏭️' : '❌'} ${e.grupo}${e.ok ? '' : ' — ' + (e.error || 'falhou')}${e.note ? ' — ' + e.note : ''}`))
    : [h('li', {class: 'muted'}, 'Nenhum envio ainda.')]));
}
function cardCampanha(c) {
  const [cls, label] = !c.active ? ['off', 'Pausada'] : c.schedule.type === 'daily' ? ['on', 'Ativa'] : STATUS[c.status] || ['', c.status];
  const repetir = c.schedule.type === 'daily';
  return h('div', {class: 'campaign'},
    c.media.length ? h('img', {class: 'campaign-thumb', src: imgUrl(c.media[0]), alt: '', loading: 'lazy'}) : h('div', {class: 'campaign-thumb text-only'}, 'Aa'),
    h('div', {class: 'campaign-info'},
      h('div', {class: 'name'}, c.name),
      h('div', {class: 'tags'},
        h('span', {class: 'badge ' + cls}, label),
        h('span', {class: 'badge'}, descreverAgenda(c)),
        c.media.length > 1 && h('span', {class: 'badge'}, `${c.media.length} imagens${c.mediaMode === 'all' ? '' : ' (alterna)'}`),
        c.copies.length > 1 && h('span', {class: 'badge'}, `${c.copies.length} copies (alterna)`),
        h('span', {class: 'badge'}, descreverDestino(c)),
        c.mention && h('span', {class: 'badge'}, 'Marca todos'),
        c.buttons?.length > 0 && h('span', {class: 'badge'}, `🔗 ${c.buttons.length} botão(ões)`),
        c.speed && c.speed !== 'padrao' && h('span', {class: 'badge'}, {conservador: '🐢 Conservador', equilibrado: '⚖️ Equilibrado', rapido: '⚡ Rápido'}[c.speed])),
      h('div', {class: 'muted small'}, c.nextRun ? `Próximo envio: ${hora(c.nextRun)}` : '', c.runs ? `${c.nextRun ? ' · ' : ''}Enviada ${c.runs}x, última em ${hora(c.lastRunAt)}` : ''),
      c.heldUntil && h('div', {class: 'small aviso-inline'}, `⏳ Aguardando o espaço entre campanhas nos mesmos grupos: envia às ${new Date(c.heldUntil).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo'})}.`),
      conflitosDe(c.id).length > 0 && h('div', {class: 'small conflito-item'}, `⚠️ Muito perto de: ${[...new Set(conflitosDe(c.id).map(k => k.a.id === k.b.id ? 'outro horário dela mesma' : k.a.id === c.id ? k.b.name : k.a.name))].join(', ')}`),
      c.copies[0] && h('div', {class: 'clamp copy-preview'}, c.copies[0].replace(/\s+/g, ' '))),
    h('div', {class: 'campaign-actions'},
      h('button', {onclick: e => confirm(`Enviar "${c.name}" agora para: ${descreverDestino(c).toLowerCase()}?`) && acao(e.target, () => api(`/api/campaigns/${c.id}/run`, {method: 'POST'}), 'Envio iniciado.').then(carregarCampanhas)}, '▶ Enviar agora'),
      h('button', {class: 'ghost', onclick: () => abrirCampanha(c)}, 'Editar'),
      h('button', {class: 'ghost', onclick: () => abrirCampanha({...c, id: undefined, name: c.name + ' (cópia)', schedule: repetir ? c.schedule : {type: 'now'}})}, 'Duplicar'),
      (repetir || c.status === 'agendada') && h('button', {class: 'ghost', onclick: e => acao(e.target, () => api('/api/campaigns/' + c.id, {method: 'PUT', body: {active: !c.active}}), c.active ? 'Campanha pausada.' : 'Campanha retomada.').then(carregarCampanhas)}, c.active ? 'Pausar' : 'Retomar'),
      h('button', {class: 'danger', onclick: e => confirm(`Excluir a campanha "${c.name}"?`) && acao(e.target, () => api('/api/campaigns/' + c.id, {method: 'DELETE'}), 'Campanha excluída.').then(carregarCampanhas)}, 'Excluir')));
}

// ---------- Editor ----------
const radio = name => document.querySelector(`input[name="${name}"]:checked`).value;
const setRadio = (name, value) => { for (const r of document.querySelectorAll(`input[name="${name}"]`)) r.checked = r.value === value; };

async function abrirCampanha(c = null) {
  gruposCampanha = await api('/api/groups').catch(() => []);
  const daily = c?.schedule?.type === 'daily' ? c.schedule : null;
  editando = {
    id: c?.id, media: [...(c?.media || [])], copies: c?.copies?.length ? [...c.copies] : [''],
    groups: new Set(c?.groups || []), times: daily ? [...daily.times] : ['09:00'], days: new Set(daily ? daily.days : [0, 1, 2, 3, 4, 5, 6]),
    buttons: (c?.buttons || []).map(b => ({...b})),
  };
  $('c-rodape').value = c?.buttonFooter || '';
  $('c-modo-links').value = c?.linkMode || 'ambos';
  $('c-velocidade').value = c?.speed || 'padrao';
  $('c-titulo').textContent = c?.id ? 'Editar campanha' : 'Nova campanha';
  $('c-nome').value = c?.name || '';
  setRadio('c-modo', c?.mediaMode || 'rotate');
  setRadio('c-destino', c ? destinoDe(c) : 'todos');
  $('c-marcar').checked = !!c?.mention;
  const type = c?.schedule?.type || 'now';
  setRadio('c-quando', type);
  const at = c?.schedule?.type === 'once' && c.schedule.at > Date.now() ? c.schedule.at : Date.now() + 3600000;
  $('c-data').value = new Date(at - 3 * 3600000).toISOString().slice(0, 16); // Brasília (UTC−3)
  $('c-erro').textContent = '';
  $('c-grupos-filtro').value = '';
  $('c-usar-copy').replaceChildren(h('option', {value: ''}, 'Usar copy salva…'), ...campanhasDados.copies.map(cp => h('option', {value: cp.id}, cp.title)));
  desenharEditor();
  $('campanha-dialog').showModal();
}
function desenharEditor() {
  desenharImagens(); desenharCopies(); desenharBotoes(); desenharGruposPicker(); desenharAgenda(); desenharPrevia();
}
function desenharBotoes() {
  $('c-botoes').replaceChildren(...editando.buttons.map((b, i) => h('div', {class: 'botao-linha'},
    h('input', {maxlength: 25, placeholder: 'Texto (ex.: Comprar agora)', value: b.text || '', oninput: e => { b.text = e.target.value; desenharPrevia(); }}),
    h('input', {type: 'url', placeholder: 'https://seusite.com/produto', value: b.url || '', oninput: e => { b.url = e.target.value; desenharPrevia(); }}),
    h('button', {class: 'ghost', title: 'Remover botão', onclick: () => { editando.buttons.splice(i, 1); desenharBotoes(); desenharPrevia(); }}, '✕'))));
  $('c-add-botao').disabled = editando.buttons.length >= 3;
  $('c-rodape-box').classList.toggle('hidden', !editando.buttons.length || $('c-modo-links').value === 'texto');
  $('c-modo-links-box').classList.toggle('hidden', !editando.buttons.length);
}
function desenharImagens() {
  $('c-imagens').replaceChildren(...editando.media.map((id, i) => h('div', {class: 'thumb'},
    h('img', {src: imgUrl(id), alt: `Imagem ${i + 1}`}),
    h('button', {class: 'thumb-del', title: 'Remover', onclick: () => { editando.media.splice(i, 1); desenharImagens(); desenharPrevia(); }}, '✕'),
    i > 0 && h('button', {class: 'thumb-move', title: 'Mover para a primeira posição', onclick: () => { editando.media.unshift(...editando.media.splice(i, 1)); desenharImagens(); desenharPrevia(); }}, '★'))));
  $('c-modo-imagens').classList.toggle('hidden', editando.media.length < 2);
}
function desenharCopies() {
  $('c-copies').replaceChildren(...editando.copies.map((text, i) => {
    const area = h('textarea', {rows: 7, maxlength: 4000, placeholder: 'Escreva a copy (legenda) da imagem…', oninput: e => { editando.copies[i] = e.target.value; contador.textContent = `${e.target.value.length}/4000`; if (i === 0) desenharPrevia(); }});
    area.value = text;
    const contador = h('span', {class: 'muted small'}, `${text.length}/4000`);
    const wrap = (pre, post = pre) => () => {
      const {selectionStart: a, selectionEnd: b, value} = area;
      area.value = value.slice(0, a) + pre + value.slice(a, b) + post + value.slice(b);
      area.focus(); area.setSelectionRange(a + pre.length, b + pre.length);
      area.dispatchEvent(new Event('input'));
    };
    return h('div', {class: 'copy-variation'},
      h('div', {class: 'copy-toolbar'},
        h('strong', {}, editando.copies.length > 1 ? `Variação ${i + 1}` : 'Texto'),
        h('button', {class: 'ghost fmt', title: 'Negrito', onclick: wrap('*')}, h('strong', {}, 'B')),
        h('button', {class: 'ghost fmt', title: 'Itálico', onclick: wrap('_')}, h('em', {}, 'I')),
        h('button', {class: 'ghost fmt', title: 'Riscado', onclick: wrap('~')}, h('s', {}, 'S')),
        h('button', {class: 'ghost fmt', title: 'Inserir nome do grupo', onclick: wrap('{grupo}', '')}, '{grupo}'),
        h('button', {class: 'ghost fmt', title: 'Salvar nas copies', onclick: () => abrirCopy({text: area.value})}, '💾'),
        editando.copies.length > 1 && h('button', {class: 'ghost fmt', title: 'Remover variação', onclick: () => { editando.copies.splice(i, 1); desenharCopies(); desenharPrevia(); }}, '✕'),
        contador),
      area);
  }));
  $('c-add-copy').disabled = editando.copies.length >= 10;
}
function desenharGruposPicker() {
  const escolher = radio('c-destino') === 'escolher';
  $('c-grupos-box').classList.toggle('hidden', !escolher);
  const filtro = $('c-grupos-filtro').value.toLowerCase();
  const lista = gruposCampanha.filter(g => g.subject.toLowerCase().includes(filtro));
  $('c-grupos').replaceChildren(...(lista.length ? lista.map(g => h('label', {class: 'check'},
    h('input', {type: 'checkbox', checked: editando.groups.has(g.id), onchange: e => { e.target.checked ? editando.groups.add(g.id) : editando.groups.delete(g.id); desenharPrevia(); agendarAnalise(); }}),
    g.subject, !g.active && h('span', {class: 'badge'}, 'bot inativo'), g.closed && g.botAdmin === false && h('span', {class: 'badge off'}, '🔒 fechado — o bot não consegue enviar')))
    : [h('p', {class: 'muted'}, 'Nenhum grupo encontrado. Conecte o bot ou atualize na aba Grupos.')]));
}
function desenharAgenda() {
  agendarAnalise();
  const quando = radio('c-quando');
  $('c-once-box').classList.toggle('hidden', quando !== 'once');
  $('c-daily-box').classList.toggle('hidden', quando !== 'daily');
  $('c-salvar').textContent = quando === 'now' ? (editando.id ? 'Salvar e enviar agora' : 'Enviar agora') : 'Salvar campanha';
  $('c-horarios').replaceChildren(...editando.times.sort().map(t => h('span', {class: 'chip'}, t,
    h('button', {class: 'chip-del', title: 'Remover', onclick: () => { editando.times = editando.times.filter(x => x !== t); desenharAgenda(); }}, '✕'))));
  $('c-dias').replaceChildren(...DIAS.map((d, i) => h('label', {class: 'check'},
    h('input', {type: 'checkbox', checked: editando.days.has(i), onchange: e => { e.target.checked ? editando.days.add(i) : editando.days.delete(i); agendarAnalise(); }}), d)));
  desenharEstimativa();
}
const modoLinks = () => $('c-modo-links')?.value || 'ambos';
const botoesValidos = () => editando.buttons.filter(b => b.text?.trim() && b.url?.trim());
function desenharPrevia() {
  const copy = editando.copies.find(c => c.trim()) || '';
  const destino = radio('c-destino');
  const grupo = destino === 'escolher' ? gruposCampanha.find(g => editando.groups.has(g.id))?.subject : destino === 'ativos' ? gruposCampanha.find(g => g.active)?.subject : gruposCampanha[0]?.subject;
  $('c-previa').replaceChildren(...[ // filter: replaceChildren escreveria "null" como texto
    ...(editando.media.length ? [h('img', {src: imgUrl(editando.media[0]), alt: ''})] : []),
    copy ? h('div', {class: 'wa-text'}, waFormat(exemploCopy(copy, grupo))) : h('div', {class: 'muted small wa-text'}, editando.media.length ? '(sem legenda)' : 'Adicione uma imagem ou escreva a copy.'),
    ...(modoLinks() !== 'botoes' ? botoesValidos().map(b => h('div', {class: 'wa-text wa-link'}, '👉 ', h('strong', {}, b.text.trim()), h('br'), h('span', {class: 'wa-url'}, b.url.trim()))) : []),
    editando.buttons.length && $('c-rodape').value.trim() ? h('div', {class: 'wa-footer'}, $('c-rodape').value.trim()) : null,
    h('div', {class: 'wa-time'}, new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}))].filter(Boolean));
  const botoes = modoLinks() === 'texto' ? [] : editando.buttons.filter(b => b.text?.trim());
  $('c-previa-botoes')?.remove();
  if (botoes.length) $('c-previa').after(h('div', {id: 'c-previa-botoes', class: 'wa-buttons'}, ...botoes.map(b => h('div', {class: 'wa-button'}, '🔗 ' + b.text.trim()))));
  desenharEstimativa();
}
// ---------- Anti-ban ----------
function ritmo(speed) {
  const s = campanhasDados.settings || {};
  return speed && speed !== 'padrao' && campanhasDados.presets?.[speed] ? {...s, ...campanhasDados.presets[speed]} : s;
}
function estimar(n, p) {
  if (!n || !p.delayMin) return '';
  const intervalos = Math.max(0, n - 1), media = (p.delayMin + p.delayMax) / 2 + (p.typing ? 3 : 0);
  const pausas = p.batchSize > 0 ? Math.floor(intervalos / p.batchSize) : 0;
  const seg = intervalos * media + pausas * p.batchPause * 60;
  const min = Math.round(seg / 60);
  return `${n} grupo(s): cerca de ${min < 1 ? 'menos de 1 minuto' : min + ' min'}${pausas ? ` (com ${pausas} pausa(s) longa(s))` : ''}.`;
}
function desenharEstimativa() {
  const destino = radio('c-destino');
  const n = destino === 'todos' ? gruposCampanha.filter(g => g.participants !== null || g.active).length : destino === 'ativos' ? gruposCampanha.filter(g => g.active).length : editando.groups.size;
  const p = ritmo($('c-velocidade').value);
  const limite = campanhasDados.settings?.dailyLimit;
  $('c-estimativa').textContent = (estimar(n, p) ? 'Tempo estimado para ' + estimar(n, p) : '') + (limite ? ` Limite diário: ${campanhasDados.sentToday || 0}/${limite} mensagens usadas hoje.` : '');
  const s = campanhasDados.settings || {};
  const dentro = t => { if (!s.quietEnabled) return false; const [a, b, x] = [s.quietStart, s.quietEnd, t]; return a < b ? x >= a && x < b : x >= a || x < b; };
  let aviso = '';
  if (radio('c-quando') === 'daily') { const ruins = editando.times.filter(dentro); if (ruins.length) aviso = `⚠️ ${ruins.join(', ')} cai(em) no horário de silêncio (${s.quietStart}–${s.quietEnd}) e não será(ão) enviado(s).`; }
  if (radio('c-quando') === 'once' && $('c-data').value && dentro($('c-data').value.slice(11, 16))) aviso = `⚠️ Esse horário está no horário de silêncio (${s.quietStart}–${s.quietEnd}); a campanha não será enviada.`;
  $('c-aviso-silencio').textContent = aviso;
  $('c-aviso-silencio').classList.toggle('hidden', !aviso);
}
const CAMPOS_AB = ['delayMin', 'delayMax', 'batchSize', 'batchPause', 'dailyLimit', 'campaignGap', 'spacing', 'jitter', 'quietStart', 'quietEnd', 'windowStart', 'windowEnd'];
const CHECKS_AB = ['typing', 'quietEnabled', 'shuffle', 'stopOnRateLimit'];
let antibanEditado = false;
function desenharAntiban() {
  const s = campanhasDados.settings;
  if (!s) return;
  $('ab-hoje').textContent = `Hoje: ${campanhasDados.sentToday || 0}${s.dailyLimit ? '/' + s.dailyLimit : ''} mensagens${campanhasDados.quietNow ? ' · 🌙 silêncio agora' : ''}`;
  if (antibanEditado) return; // não sobrescreve o que está sendo digitado
  $('ab-preset').value = s.preset;
  for (const k of CAMPOS_AB) $('ab-' + k).value = s[k];
  for (const k of CHECKS_AB) $('ab-' + k).checked = !!s[k];
  atualizarAntibanForm();
}
function atualizarAntibanForm() {
  const preset = $('ab-preset').value;
  if (preset !== 'personalizado' && campanhasDados.presets?.[preset]) {
    const p = campanhasDados.presets[preset];
    for (const k of ['delayMin', 'delayMax', 'batchSize', 'batchPause']) $('ab-' + k).value = p[k];
    $('ab-typing').checked = p.typing;
  }
  for (const el of $('ab-custom').querySelectorAll('input')) el.disabled = preset !== 'personalizado';
  const ativos = gruposAtivosCount();
  const p = {delayMin: +$('ab-delayMin').value, delayMax: +$('ab-delayMax').value, batchSize: +$('ab-batchSize').value, batchPause: +$('ab-batchPause').value, typing: $('ab-typing').checked};
  $('ab-estimativa').textContent = ativos ? 'Com este ritmo, uma campanha para todos os ' + estimar(ativos, p) : '';
}
function gruposAtivosCount() { return campanhasDados.activeGroups ?? 0; }
on('ab-preset', 'change', () => { antibanEditado = true; atualizarAntibanForm(); });
for (const id of [...CAMPOS_AB, ...CHECKS_AB]) on('ab-' + id, 'input', () => { antibanEditado = true; atualizarAntibanForm(); });
on('ab-salvar', 'click', async e => {
  const body = {preset: $('ab-preset').value};
  for (const k of CAMPOS_AB) body[k] = /^(quiet|window)/.test(k) ? $('ab-' + k).value : Number($('ab-' + k).value);
  for (const k of CHECKS_AB) body[k] = $('ab-' + k).checked;
  const s = await acao(e.target, () => api('/api/campaign-settings', {method: 'PUT', body}), 'Proteção anti-ban salva.');
  if (s) { campanhasDados.settings = s; antibanEditado = false; carregarCampanhas(); }
});
function desenharProgresso() {
  const p = campanhasDados.progress;
  $('envio-andamento').classList.toggle('hidden', !campanhasDados.running);
  if (!p) return;
  $('prog-titulo').textContent = `📣 Enviando "${p.name}" — ${p.done}/${p.total}`;
  $('prog-barra').style.width = (p.total ? Math.round(p.done / p.total * 100) : 0) + '%';
  const fase = p.phase === 'pausa-lote' ? `🛡️ Pausa anti-ban até ${new Date(p.until).toLocaleTimeString('pt-BR', {timeZone: 'America/Sao_Paulo'})}`
    : p.phase === 'intervalo' && p.until ? `Próximo grupo em ${Math.max(0, Math.round((p.until - Date.now()) / 1000))} s` : 'Enviando…';
  $('prog-detalhe').textContent = `${fase} · ✅ ${p.ok} · ❌ ${p.failed}`;
}
on('prog-parar', 'click', e => confirm('Parar o envio da campanha? Os grupos restantes não receberão.') && acao(e.target, () => api('/api/campaigns/cancel', {method: 'POST'}), 'Parando o envio…'));

// Reduz fotos grandes antes do envio (o WhatsApp comprime de qualquer forma).
async function prepararImagem(file) {
  if (file.size <= 1.5 * 1024 * 1024) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob || file), 'image/jpeg', 0.86));
}
on('c-arquivo', 'change', async e => {
  const files = [...e.target.files].slice(0, 10 - editando.media.length);
  e.target.value = '';
  if (!files.length) return toast('Máximo de 10 imagens por campanha.', true);
  for (const file of files) {
    try {
      const body = await prepararImagem(file);
      const res = await fetch('/api/media', {method: 'POST', headers: {'X-Painel': '1', 'Content-Type': 'application/octet-stream'}, body, credentials: 'same-origin'});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.erro || `Erro ${res.status}`);
      editando.media.push(data.id);
      desenharImagens(); desenharPrevia();
    } catch (err) { toast(`${file.name}: ${err.message}`, true); }
  }
});
on('c-add-copy', 'click', () => { editando.copies.push(''); desenharCopies(); });
on('c-add-botao', 'click', () => { if (editando.buttons.length < 3) editando.buttons.push({text: '', url: ''}); desenharBotoes(); desenharPrevia(); });
on('c-rodape', 'input', desenharPrevia);
on('c-modo-links', 'change', () => { desenharBotoes(); desenharPrevia(); });
on('c-velocidade', 'change', desenharEstimativa);
on('c-data', 'input', () => { desenharEstimativa(); agendarAnalise(); });
on('c-usar-copy', 'change', e => {
  const copy = campanhasDados.copies.find(c => c.id === e.target.value);
  e.target.value = '';
  if (!copy) return;
  const vazia = editando.copies.findIndex(c => !c.trim());
  if (vazia >= 0) editando.copies[vazia] = copy.text; else if (editando.copies.length < 10) editando.copies.push(copy.text);
  desenharCopies(); desenharPrevia();
});
for (const r of document.querySelectorAll('input[name="c-destino"]')) r.addEventListener('change', () => { desenharGruposPicker(); desenharPrevia(); agendarAnalise(); });
for (const r of document.querySelectorAll('input[name="c-quando"]')) r.addEventListener('change', desenharAgenda);
on('c-grupos-filtro', 'input', desenharGruposPicker);
on('c-grupos-todos', 'click', () => {
  const filtro = $('c-grupos-filtro').value.toLowerCase();
  const visiveis = gruposCampanha.filter(g => g.subject.toLowerCase().includes(filtro));
  const todos = visiveis.every(g => editando.groups.has(g.id));
  for (const g of visiveis) todos ? editando.groups.delete(g.id) : editando.groups.add(g.id);
  desenharGruposPicker(); desenharPrevia();
});
on('c-add-horario', 'click', () => {
  const t = $('c-novo-horario').value;
  if (t && !editando.times.includes(t)) editando.times.push(t);
  desenharAgenda();
});
for (const b of document.querySelectorAll('[data-dias]')) b.addEventListener('click', () => { editando.days = new Set(b.dataset.dias.split(',').map(Number)); desenharAgenda(); });

on('c-salvar', 'click', async e => {
  const quando = radio('c-quando');
  const body = {
    name: $('c-nome').value, media: editando.media, mediaMode: radio('c-modo'),
    copies: editando.copies.filter(c => c.trim()), mention: $('c-marcar').checked,
    target: radio('c-destino'), groups: radio('c-destino') === 'escolher' ? [...editando.groups] : [],
    buttons: editando.buttons.filter(b => b.text?.trim() || b.url?.trim()), buttonFooter: $('c-rodape').value, linkMode: $('c-modo-links').value, speed: $('c-velocidade').value,
    schedule: quando === 'now' ? {type: 'now'} : quando === 'once' ? {type: 'once', at: $('c-data').value} : {type: 'daily', times: editando.times, days: [...editando.days]},
  };
  if (quando === 'now' && !confirm(`Enviar agora para: ${descreverDestino(body).toLowerCase()}?`)) return;
  $('c-erro').textContent = '';
  e.target.disabled = true;
  try {
    if (editando.id) {
      await api('/api/campaigns/' + editando.id, {method: 'PUT', body});
      if (quando === 'now') await api(`/api/campaigns/${editando.id}/run`, {method: 'POST'});
    } else await api('/api/campaigns', {method: 'POST', body});
    $('campanha-dialog').close();
    toast(quando === 'now' ? 'Envio iniciado. Acompanhe no histórico.' : 'Campanha salva.');
    carregarCampanhas();
  } catch (err) { $('c-erro').textContent = err.message; }
  finally { e.target.disabled = false; }
});
on('nova-campanha', 'click', () => abrirCampanha());

// ---------- Agenda dos envios (planejador) ----------
// Mostra os envios do dia escolhido numa linha do tempo, os conflitos e a reorganização automática.
let diaAgenda = null, planoManter = new Set();
const minutos = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const relogio = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const brasiliaDe = ms => { const d = new Date(ms - 3 * 3600000); return {dia: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes()}; };
const conflitosDe = id => (campanhasDados.conflicts || []).filter(k => k.a.id === id || k.b.id === id);
const nomesDias = dias => dias.length === 7 ? 'todos os dias' : dias.map(d => DIAS[d]).join(', ');
// Envios previstos em um dia da semana.
function enviosDoDia(dia) {
  const lista = [];
  for (const c of campanhasDados.campaigns) {
    if (!c.active) continue;
    const s = c.schedule;
    if (s.type === 'daily' && s.days.includes(dia)) for (const t of s.times) lista.push({c, t, min: minutos(t)});
    if (s.type === 'once' && c.status === 'agendada' && s.at > Date.now() - 3600000 && s.at < Date.now() + 7 * 86400000) {
      const b = brasiliaDe(s.at);
      if (b.dia === dia) lista.push({c, t: relogio(b.min), min: b.min, once: true});
    }
  }
  return lista.sort((a, b) => a.min - b.min);
}
const emConflito = (e, dia) => conflitosDe(e.c.id).some(k => k.days.includes(dia) && ((k.a.id === e.c.id && k.timeA === e.t) || (k.b.id === e.c.id && k.timeB === e.t)));
function desenharAgendaGeral() {
  const s = campanhasDados.settings || {};
  if (diaAgenda === null) diaAgenda = brasiliaDe(Date.now()).dia;
  const conflitos = campanhasDados.conflicts || [];
  $('ag-espaco').textContent = s.spacing ?? 60;
  $('ag-resumo').textContent = !s.spacing ? 'espaço entre campanhas desligado' : conflitos.length ? `⚠️ ${conflitos.length} conflito(s)` : '✅ sem conflitos';
  $('ag-resumo').className = 'badge ' + (conflitos.length ? 'off' : 'on');
  $('ag-organizar').disabled = !campanhasDados.campaigns.some(c => c.active && c.schedule.type === 'daily');
  $('ag-dias').replaceChildren(...DIAS.map((d, i) => h('button', {class: 'ghost' + (i === diaAgenda ? ' on' : ''), onclick: () => { diaAgenda = i; desenharAgendaGeral(); }},
    d, conflitos.some(k => k.days.includes(i)) ? ' ⚠️' : '')));
  const envios = enviosDoDia(diaAgenda);
  const pos = (el, a, b) => { el.style.left = (a / 1440 * 100) + '%'; if (b !== undefined) el.style.width = ((b - a) / 1440 * 100) + '%'; return el; };
  const faixas = [];
  if (s.windowStart && s.windowEnd && s.windowStart < s.windowEnd) faixas.push(pos(h('div', {class: 'faixa', title: `Faixa das sugestões: ${s.windowStart}–${s.windowEnd}`}), minutos(s.windowStart), minutos(s.windowEnd)));
  if (s.quietEnabled && s.quietStart !== s.quietEnd) {
    const [a, b] = [minutos(s.quietStart), minutos(s.quietEnd)];
    for (const [x, y] of a < b ? [[a, b]] : [[a, 1440], [0, b]]) faixas.push(pos(h('div', {class: 'silencio', title: `Horário de silêncio: ${s.quietStart}–${s.quietEnd}`}), x, y));
  }
  $('ag-linha').replaceChildren(...faixas, ...envios.map(e => pos(h('div', {class: 'marca' + (emConflito(e, diaAgenda) ? ' conflito' : ''), title: `${e.t} · ${e.c.name}`}), e.min)));
  $('ag-lista').replaceChildren(...(envios.length ? envios.map(e => h('li', {class: emConflito(e, diaAgenda) ? 'conflito-item' : ''},
    `${emConflito(e, diaAgenda) ? '⚠️ ' : ''}${e.t} — ${e.c.name} · ${descreverDestino(e.c)}${e.once ? ' (data única)' : ''}`))
    : [h('li', {class: 'muted'}, `Nenhum envio agendado para ${DIAS[diaAgenda]}.`)]));
  $('ag-conflitos').replaceChildren(...(conflitos.length ? [h('h3', {}, 'Envios muito próximos nos mesmos grupos'),
    ...conflitos.slice(0, 12).map(k => h('div', {class: 'conflito-item'},
      `⚠️ ${k.a.name} ${k.timeA} × ${k.b.name} ${k.timeB} — ${k.gap} min (${nomesDias(k.days)})`)),
    conflitos.length > 12 && h('p', {class: 'muted small'}, `…e mais ${conflitos.length - 12}.`),
    h('p', {class: 'muted small'}, 'Use "Organizar horários automaticamente" ou edite os horários. Até lá, o bot segura a campanha seguinte até completar o espaço mínimo.')].filter(Boolean) : []));
}
async function carregarPlano() {
  const r = await api('/api/campaigns/plan', {method: 'POST', body: {keep: [...planoManter]}});
  const daily = campanhasDados.campaigns.filter(c => c.active && c.schedule.type === 'daily');
  const st = campanhasDados.settings || {};
  if (r.after === 0) $('pl-resumo').replaceChildren(`✅ Conflitos: ${r.before} agora → nenhum depois de organizar.`);
  else {
    // Não cabe: explica o porquê e oferece o espaço mínimo que esta organização atende.
    const envios = daily.reduce((n, c) => n + c.schedule.times.length, 0);
    const ajuste = r.menorIntervalo >= 15 && h('button', {class: 'primary', onclick: async e => {
      const s = await acao(e.target, () => api('/api/campaign-settings', {method: 'PUT', body: {spacing: r.menorIntervalo}}), `Espaço mínimo agora é ${r.menorIntervalo} min.`);
      if (s) { campanhasDados.settings = s; await carregarPlano().catch(err => toast(err.message, true)); }
    }}, `Usar ${r.menorIntervalo} min de espaço mínimo`);
    $('pl-resumo').replaceChildren(h('div', {class: 'aviso'},
      h('strong', {}, `Conflitos: ${r.before} agora → ${r.after} depois de organizar.`),
      h('p', {class: 'small'}, `São ${envios} envios por dia para os mesmos grupos na faixa ${st.windowStart || '08:00'}–${st.windowEnd || '21:00'}: não cabem todos com ${st.spacing ?? 60} min de distância. Para zerar: diminua o espaço mínimo, aumente a faixa de horários (Proteção anti-ban), reduza horários por campanha ou pause campanhas.`),
      r.restantes?.length > 0 && h('ul', {class: 'small'}, ...r.restantes.slice(0, 5).map(k => h('li', {}, `${k.a.name} ${k.timeA} × ${k.b.name} ${k.timeB} — ${k.gap} min${k.once ? ' (data única: não é movida)' : ''}`))),
      ajuste || ''));
  }
  $('pl-lista').replaceChildren(...daily.map(c => {
    const ch = r.changes.find(x => x.id === c.id);
    return h('label', {class: 'plano-item'},
      h('input', {type: 'checkbox', checked: !planoManter.has(c.id), onchange: e => { e.target.checked ? planoManter.delete(c.id) : planoManter.add(c.id); carregarPlano().catch(err => toast(err.message, true)); }}),
      h('div', {}, h('strong', {}, c.name), h('div', {class: 'small'},
        ch ? [ch.changed ? h('span', {class: 'de'}, ch.from.join(', ')) : null, ch.changed ? ' → ' : '', h('span', {}, ch.to.join(', ')), ch.changed ? '' : ' (sem mudança)'] : h('span', {class: 'muted'}, `${c.schedule.times.join(', ')} (mantida)`))));
  }));
  $('pl-aplicar').disabled = !r.changes.some(c => c.changed);
}
on('ag-organizar', 'click', async () => {
  planoManter = new Set();
  try { await carregarPlano(); $('plano-dialog').showModal(); } catch (err) { toast(err.message, true); }
});
on('pl-aplicar', 'click', async e => {
  const r = await acao(e.target, () => api('/api/campaigns/plan', {method: 'POST', body: {keep: [...planoManter], apply: true}}), 'Horários reorganizados.');
  if (r) { $('plano-dialog').close(); carregarCampanhas(); }
});

// Análise no editor: conflitos do rascunho e horários livres sugeridos.
let timerAnalise = null, quantidadeSugerida = null;
function agendarAnalise() {
  clearTimeout(timerAnalise);
  timerAnalise = setTimeout(() => analisarRascunho().catch(() => {}), 350);
}
function rascunhoAgenda() {
  const quando = radio('c-quando');
  if (quando === 'now' || !editando) return null;
  if (quando === 'once' && !$('c-data').value) return null;
  if (quando === 'daily' && (!editando.days.size)) return null;
  return {id: editando.id, name: $('c-nome').value, target: radio('c-destino'), groups: [...editando.groups],
    schedule: quando === 'once' ? {type: 'once', at: $('c-data').value} : {type: 'daily', times: editando.times.length ? editando.times : ['09:00'], days: [...editando.days]},
    ...(quando === 'daily' && quantidadeSugerida ? {count: quantidadeSugerida} : {})};
}
async function analisarRascunho() {
  const box = $('c-analise');
  const body = rascunhoAgenda();
  if (!body || !$('campanha-dialog').open) { box.classList.add('hidden'); return; }
  const r = await api('/api/campaigns/analyze', {method: 'POST', body});
  const daily = body.schedule.type === 'daily';
  const sugestoes = r.suggestions.map(s => s.time);
  const n = quantidadeSugerida || (daily ? editando.times.length || 1 : 1);
  const quantos = daily && h('select', {onchange: e => { quantidadeSugerida = Number(e.target.value); agendarAnalise(); }},
    ...[1, 2, 3, 4, 5, 6, 8].map(k => h('option', {value: k, selected: k === n}, `${k} horário(s) por dia`)));
  const usar = h('button', {class: 'ghost', onclick: () => {
    if (daily) { editando.times = [...sugestoes]; quantidadeSugerida = null; desenharAgenda(); }
    else { $('c-data').value = $('c-data').value.slice(0, 11) + sugestoes[0]; desenharEstimativa(); agendarAnalise(); }
  }}, daily ? `✨ Usar ${sugestoes.join(', ')}` : `✨ Mudar para ${sugestoes[0]}`);
  box.className = 'analise ' + (r.conflicts.length ? 'ruim' : 'ok');
  box.replaceChildren(...[
    !r.spacing ? h('div', {class: 'muted'}, 'O espaço mínimo entre campanhas está desligado na proteção anti-ban.')
      : r.conflicts.length ? h('div', {}, h('strong', {}, `⚠️ ${r.conflicts.length} envio(s) muito perto de outras campanhas nos mesmos grupos (mínimo ${r.spacing} min):`),
        h('ul', {}, ...r.conflicts.slice(0, 8).map(k => h('li', {}, `${k.timeA} fica a ${k.gap} min de "${k.a.id === k.b.id ? 'outro horário desta campanha' : k.b.name}" (${k.timeB}, ${nomesDias(k.days)})`))))
      : h('div', {}, `✅ Nenhuma outra campanha a menos de ${r.spacing} min nos mesmos grupos.`),
    sugestoes.length > 0 && h('div', {class: 'row'},
      h('span', {class: 'muted small'}, daily ? 'Horários livres e espalhados:' : 'Horário mais livre neste dia:'),
      quantos, usar),
    r.spacing && r.suggestions.some(s => s.gap !== null && s.gap < r.spacing) && h('p', {class: 'small aviso-inline'},
      `A agenda está cheia: não sobra horário com ${r.spacing} min de folga (o melhor fica a ${Math.min(...r.suggestions.map(s => s.gap ?? Infinity))} min). Salve a campanha e use "Organizar horários automaticamente" para redistribuir todas, ou aumente a faixa de horários.`),
  ].filter(Boolean));
}
$('campanha-dialog')?.addEventListener('close', () => { quantidadeSugerida = null; });

// ---------- Copies salvas ----------
let copyEditando = null;
function abrirCopy(c = {}) {
  copyEditando = c.id || null;
  $('cp-titulo').value = c.title || '';
  $('cp-texto').value = c.text || '';
  $('copy-dialog').showModal();
}
on('nova-copy', 'click', () => abrirCopy());
on('cp-salvar', 'click', async e => {
  const copies = await acao(e.target, () => api('/api/copies', {method: 'POST', body: {id: copyEditando, title: $('cp-titulo').value, text: $('cp-texto').value}}), 'Copy salva.');
  if (!copies) return;
  campanhasDados.copies = copies;
  $('copy-dialog').close();
  if ($('campanha-dialog').open) $('c-usar-copy').replaceChildren(h('option', {value: ''}, 'Usar copy salva…'), ...copies.map(cp => h('option', {value: cp.id}, cp.title)));
  desenharCampanhas();
});
