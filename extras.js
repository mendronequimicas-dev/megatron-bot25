import {aliases, participant} from './moderacao.js';
import {dailyDate} from './cotas.js';
import {t, TEXTS} from './textos.js';
import {memberRows, toCsv, toTxt, exportSummary, fileSlug} from './exportar.js';

// Novas funções V20: boas-vindas personalizadas, /todos, /sorteio, /mutar,
// palavras proibidas por grupo e mensagens automáticas agendadas.
export const extraCommands = ['/bemvindo', '/todos', '/sorteio', '/mutar', '/desmutar', '/palavra', '/palavras', '/agendar', '/agendamentos', '/desagendar', '/bloquear', '/liberar', '/extrair'];

// ---------- Bloqueio de mídia por grupo ----------
export const MEDIA_TYPES = {imagem: 'imagens', video: 'vídeos', figurinha: 'figurinhas', audio: 'áudios', documento: 'documentos'};
export function mediaKind(body) {
  if (body?.imageMessage) return 'imagem';
  if (body?.videoMessage || body?.ptvMessage) return 'video';
  if (body?.stickerMessage) return 'figurinha';
  if (body?.audioMessage) return 'audio';
  if (body?.documentMessage || body?.documentWithCaptionMessage) return 'documento';
  return null;
}
// Legendas com estes comandos passam: o bot usa a própria mídia (anúncio, figurinha).
const MEDIA_EXEMPT = /^\/(anunciar|s|sticker|figurinha|salvarfig)\b/i;
export function blockedMedia(cfg, body, text = '') {
  const kind = mediaKind(body);
  if (!kind || !cfg?.blockMedia?.[kind] || MEDIA_EXEMPT.test(String(text).trim())) return null;
  return kind;
}
export function mediaStatus(cfg) {
  const list = Object.keys(MEDIA_TYPES).filter(k => cfg?.blockMedia?.[k]).map(k => MEDIA_TYPES[k]);
  return list.length ? `${list.join(', ')} (${cfg.mediaPunish === 'advertir' ? 'apaga e adverte' : 'apaga e avisa'})` : 'nenhuma';
}
const MEDIA_ALIASES = {imagem: 'imagem', imagens: 'imagem', foto: 'imagem', fotos: 'imagem', video: 'video', videos: 'video', gif: 'video', gifs: 'video', figurinha: 'figurinha', figurinhas: 'figurinha', sticker: 'figurinha', stickers: 'figurinha', audio: 'audio', audios: 'audio', documento: 'documento', documentos: 'documento', arquivo: 'documento', arquivos: 'documento'};
export const defaultWelcome = TEXTS.boasVindas.padrao;
const MAX_WORDS = 100, MAX_SCHEDULED = 20, LATE_WINDOW = 30 * 60 * 1000;

export function welcomeText(cfg, members, subject = '') {
  const template = cfg?.welcomeMessage || t('boasVindas');
  const tags = members.map(id => '@' + id.split('@')[0]).join(' ');
  const text = template.replaceAll('{membros}', tags).replaceAll('{grupo}', subject || 'o grupo');
  // Sem {membros} no texto, as menções vão no início para avisar quem entrou.
  return template.includes('{membros}') ? text : `${tags}\n${text}`;
}

function normalizeWord(value) {
  return value.normalize('NFD').replace(/[̀-ͯ​-‍﻿]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
export function addBannedWord(cfg, word) {
  const value = normalizeWord(word || '').slice(0, 60);
  if (value.length < 2) return null;
  cfg.bannedWords ??= [];
  if (!cfg.bannedWords.includes(value)) {
    if (cfg.bannedWords.length >= MAX_WORDS) return null;
    cfg.bannedWords.push(value);
  }
  return value;
}
export function removeBannedWord(cfg, word) {
  const value = normalizeWord(word || '');
  const before = (cfg.bannedWords || []).length;
  cfg.bannedWords = (cfg.bannedWords || []).filter(w => w !== value);
  return cfg.bannedWords.length !== before;
}
export function bannedWordReason(cfg, text) {
  if (!cfg?.bannedWords?.length || !text) return '';
  const t = normalizeWord(text);
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hit = cfg.bannedWords.find(w => new RegExp(`(?:^|[^a-z0-9])${escape(w)}(?:$|[^a-z0-9])`).test(t));
  return hit ? 'Palavra proibida neste grupo' : '';
}

export function isSilenced(cfg, person, now = Date.now()) {
  const map = cfg?.silenced;
  if (!map) return false;
  return aliases(person).some(id => Number.isFinite(map[id]) && map[id] > now);
}
export function cleanSilenced(cfg, now = Date.now()) {
  let changed = false;
  for (const [id, until] of Object.entries(cfg?.silenced || {})) if (!(until > now)) { delete cfg.silenced[id]; changed = true; }
  return changed;
}

function brasiliaTime(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'}).formatToParts(new Date(now));
  const get = t => parts.find(p => p.type === t).value;
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return {minutes: Number(get('hour')) * 60 + Number(get('minute')), weekday, day: dailyDate(now)};
}
export function validTime(value) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(value || ''); }
export function addScheduled(cfg, {time, text, days, mention = false}, now = Date.now()) {
  if (!validTime(time) || typeof text !== 'string' || !text.trim()) return null;
  cfg.scheduledMessages ??= [];
  if (cfg.scheduledMessages.length >= MAX_SCHEDULED) return null;
  const list = Array.isArray(days) && days.length ? [...new Set(days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [0, 1, 2, 3, 4, 5, 6];
  if (!list.length) return null;
  const clock = brasiliaTime(now);
  const [h, m] = time.split(':').map(Number);
  const item = {id: Math.random().toString(36).slice(2, 10), time, text: text.trim().slice(0, 3000), days: list, mention: !!mention,
    // Não dispara hoje um horário que já passou no momento do cadastro.
    lastSent: h * 60 + m <= clock.minutes ? clock.day : ''};
  cfg.scheduledMessages.push(item);
  return item;
}
export function removeScheduled(cfg, ref) {
  const list = cfg.scheduledMessages || [];
  const index = /^\d+$/.test(String(ref)) && String(ref).length < 4 ? Number(ref) - 1 : list.findIndex(item => item.id === ref);
  if (index < 0 || index >= list.length) return false;
  list.splice(index, 1);
  return true;
}
// Mensagens devidas agora: no dia configurado, após o horário e com até 30 min de atraso.
export function dueScheduled(cfg, now = Date.now()) {
  const clock = brasiliaTime(now);
  return (cfg?.scheduledMessages || []).filter(item => {
    if (!validTime(item.time) || item.lastSent === clock.day || !item.days?.includes(clock.weekday)) return false;
    const [h, m] = item.time.split(':').map(Number);
    const delay = (clock.minutes - (h * 60 + m)) * 60000;
    return delay >= 0 && delay <= LATE_WINDOW;
  }).map(item => ({item, day: clock.day}));
}
export async function sendScheduled(sock, group, cfg, save, now = Date.now()) {
  if (!cfg?.active) return 0;
  let sent = 0;
  for (const {item, day} of dueScheduled(cfg, now)) {
    item.lastSent = day; save(); // Marca antes: uma falha não gera repetição em loop.
    let mentions = [];
    if (item.mention) mentions = (await sock.groupMetadata(group)).participants.map(p => p.id);
    await sock.sendMessage(group, {text: item.text, ...(mentions.length ? {mentions} : {})});
    sent++;
  }
  return sent;
}

export function drawWinner(people, me, random = Math.random) {
  const candidates = people.filter(p => !p.admin && !aliases(p).some(id => aliases(me).includes(id)));
  return candidates.length ? candidates[Math.floor(random() * candidates.length)] : null;
}

const DAY_NAMES = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
export function parseDays(value) {
  const v = normalizeWord(value || '');
  if (!v || v === 'todos' || v === 'diario') return [0, 1, 2, 3, 4, 5, 6];
  if (v === 'uteis') return [1, 2, 3, 4, 5];
  if (v === 'fds') return [0, 6];
  const days = v.split(',').map(d => DAY_NAMES.indexOf(d));
  return days.includes(-1) ? null : days;
}
export function describeDays(days) {
  if (!days || days.length === 7) return 'todos os dias';
  if (days.join() === '1,2,3,4,5') return 'dias úteis';
  return days.map(d => DAY_NAMES[d]).join(', ');
}

export async function extraCommand({command, args, raw, context, group, cfg, admin, botAdmin, people, me, owner, sock, save, sender, now = Date.now()}) {
  if (!extraCommands.includes(command)) return false;
  const reply = text => sock.sendMessage(group, {text});
  if (!admin) { await reply('🔒 Somente administradores podem usar este comando.'); return true; }
  // /extrair [txt]: lista de participantes enviada no privado de quem pediu (não expõe os números no grupo).
  if (command === '/extrair') {
    const rows = memberRows({id: group, subject: cfg.subject, participants: people});
    const {total, visible, hidden} = exportSummary(rows);
    const txt = /^(txt|numeros|números|lista)$/i.test(args[0] || '');
    try {
      await sock.sendMessage(sender.id, {
        document: Buffer.from(txt ? toTxt(rows) : toCsv(rows), 'utf8'),
        fileName: `membros-${fileSlug(cfg.subject)}.${txt ? 'txt' : 'csv'}`,
        mimetype: txt ? 'text/plain' : 'text/csv',
        caption: `📤 ${total} participantes de ${cfg.subject || 'grupo'}: ${visible} com número visível${hidden ? `, ${hidden} oculto(s) pela privacidade do WhatsApp` : ''}.`,
      });
      await reply('📤 Lista de participantes enviada no seu privado.');
    } catch { await reply('Não consegui enviar no seu privado. Use o painel web: Grupos → (grupo) → Extrair números.'); }
    return true;
  }
  if (command === '/bloquear' || command === '/liberar') {
    const arg = (args[0] || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (command === '/bloquear' && arg === 'modo') {
      const mode = (args[1] || '').toLowerCase();
      if (!['apagar', 'advertir'].includes(mode)) { await reply('Use /bloquear modo apagar (apaga e avisa) ou /bloquear modo advertir (apaga e dá advertência).'); return true; }
      cfg.mediaPunish = mode; save();
      await reply(mode === 'advertir' ? '⚠️ Mídia bloqueada agora gera advertência (3 advertências = remoção).' : '🗑️ Mídia bloqueada agora só é apagada, com um aviso.');
      return true;
    }
    const kinds = arg === 'tudo' || arg === 'midia' || arg === 'midias' ? Object.keys(MEDIA_TYPES) : MEDIA_ALIASES[arg] ? [MEDIA_ALIASES[arg]] : null;
    if (!kinds) { await reply(`🖼️ Mídias bloqueadas: ${mediaStatus(cfg)}.\n\nUse /bloquear imagem (ou video, figurinha, audio, documento, tudo) e /liberar imagem.\n/bloquear modo advertir — também dá advertência.`); return true; }
    if (command === '/bloquear' && !botAdmin) { await reply('O bot precisa ser administrador para apagar mensagens.'); return true; }
    cfg.blockMedia ??= {};
    for (const k of kinds) cfg.blockMedia[k] = command === '/bloquear';
    save();
    const names = kinds.map(k => MEDIA_TYPES[k]).join(', ');
    await reply(command === '/bloquear' ? `🚫 Envio de ${names} bloqueado para membros. Administradores continuam podendo enviar.` : `✅ Envio de ${names} liberado.`);
    return true;
  }
  if (command === '/bemvindo') {
    if (!raw) { await reply(`👋 Mensagem de boas-vindas atual:\n\n${cfg.welcomeMessage || t('boasVindas')}\n\nUse /bemvindo texto para alterar ou /bemvindo padrao para restaurar. Variáveis: {membros} e {grupo}.`); return true; }
    if (['padrao', 'padrão', 'reset'].includes(raw.toLowerCase())) delete cfg.welcomeMessage;
    else cfg.welcomeMessage = raw.slice(0, 2000);
    save();
    await reply('✅ Mensagem de boas-vindas atualizada.' + (cfg.welcome ? '' : ' As boas-vindas estão desligadas: use /boasvindas on.'));
    return true;
  }
  if (command === '/todos') {
    const mentions = people.map(p => p.id);
    // Menção oculta: todos recebem a notificação, sem uma lista enorme de @.
    await sock.sendMessage(group, {text: raw || '📢 Atenção, pessoal!', mentions});
    return true;
  }
  if (command === '/sorteio') {
    const winner = drawWinner(people, me);
    if (!winner) { await reply('Não há participantes elegíveis para o sorteio (administradores não participam).'); return true; }
    await sock.sendMessage(group, {text: `🎉 *SORTEIO*${raw ? `\n🎁 Prêmio: ${raw.slice(0, 200)}` : ''}\n\n🏆 Ganhador(a): @${winner.id.split('@')[0]}\nParabéns!`, mentions: [winner.id]});
    return true;
  }
  if (command === '/mutar' || command === '/desmutar') {
    const target = participant(people, [context?.mentionedJid?.[0], context?.participant]);
    if (!target) { await reply('Marque a pessoa com @ ou responda à mensagem dela.'); return true; }
    if (command === '/desmutar') {
      for (const id of aliases(target)) delete cfg.silenced?.[id];
      save();
      await sock.sendMessage(group, {text: `🔊 @${target.id.split('@')[0]} pode voltar a enviar mensagens.`, mentions: [target.id]});
      return true;
    }
    if (target.admin || aliases(target).some(id => aliases(me).includes(id) || id === owner)) { await reply('Não silencio administradores, o dono do grupo ou o próprio bot.'); return true; }
    if (!botAdmin) { await reply('O bot precisa ser administrador para apagar mensagens.'); return true; }
    const minutesArg = args.find(a => /^\d{1,5}$/.test(a));
    const minutes = Math.min(10080, Math.max(1, Number(minutesArg || 30)));
    cfg.silenced ??= {};
    for (const id of aliases(target)) cfg.silenced[id] = now + minutes * 60000;
    save();
    await sock.sendMessage(group, {text: `🔇 @${target.id.split('@')[0]} foi silenciado(a) por ${minutes} minuto(s). As mensagens serão apagadas até o fim do prazo.`, mentions: [target.id]});
    return true;
  }
  if (command === '/palavras' || (command === '/palavra' && (!args.length || args[0] === 'listar'))) {
    const words = cfg.bannedWords || [];
    await reply(words.length ? `🚫 Palavras proibidas (${words.length}):\n${words.map(w => '• ' + w).join('\n')}` : 'Nenhuma palavra proibida personalizada. Use /palavra add termo.');
    return true;
  }
  if (command === '/palavra') {
    const word = args.slice(1).join(' ');
    if (args[0] === 'add') {
      const added = addBannedWord(cfg, word);
      if (!added) { await reply('Informe um termo com pelo menos 2 letras (limite de 100 termos).'); return true; }
      save(); await reply(`✅ Termo proibido adicionado: ${added}\nMensagens de membros com esse termo serão apagadas e advertidas.`); return true;
    }
    if (args[0] === 'del') {
      const removed = removeBannedWord(cfg, word); if (removed) save();
      await reply(removed ? '✅ Termo removido.' : 'Termo não encontrado.'); return true;
    }
    await reply('Use /palavra add termo, /palavra del termo ou /palavras.');
    return true;
  }
  if (command === '/agendamentos') {
    const list = cfg.scheduledMessages || [];
    await reply(list.length
      ? `⏰ Mensagens agendadas (horário de Brasília):\n${list.map((m, i) => `${i + 1}. ${m.time} — ${describeDays(m.days)}${m.mention ? ' (marca todos)' : ''}\n   ${m.text.slice(0, 80)}${m.text.length > 80 ? '…' : ''}`).join('\n')}\n\nRemova com /desagendar NÚMERO.`
      : 'Nenhuma mensagem agendada. Use /agendar 08:00 texto.');
    return true;
  }
  if (command === '/desagendar') {
    const ok = removeScheduled(cfg, args[0]); if (ok) save();
    await reply(ok ? '✅ Agendamento removido.' : 'Use /desagendar NÚMERO (veja em /agendamentos).');
    return true;
  }
  // /agendar HH:MM [dias] [todos] texto — dias: uteis, fds, seg,qua,sex
  const [time, ...rest] = args;
  let days = null, mention = false, index = 0;
  if (rest[index] && parseDays(rest[index]) && !/^todos$/i.test(rest[index])) { days = parseDays(rest[index]); index++; }
  if (/^@?todos$/i.test(rest[index] || '')) { mention = true; index++; }
  const textStart = raw.indexOf(time) + (time || '').length;
  let text = raw.slice(textStart).trim();
  for (let i = 0; i < index; i++) text = text.replace(/^\S+\s*/, '');
  const item = validTime(time) && text ? addScheduled(cfg, {time, text, days, mention}, now) : null;
  if (!item) { await reply('Use /agendar 08:00 Bom dia, pessoal!\nOpcional: /agendar 08:00 uteis texto, /agendar 20:00 seg,qua,sex todos texto (todos = marca todos). Máximo 20 agendamentos.'); return true; }
  save();
  await reply(`⏰ Mensagem agendada para ${item.time} (Brasília), ${describeDays(item.days)}${item.mention ? ', marcando todos' : ''}.`);
  return true;
}
