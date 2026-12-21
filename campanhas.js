import {readFileSync, writeFileSync, renameSync, mkdirSync, unlinkSync, existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {dailyDate} from './cotas.js';
import {isRateLimit} from './consultas.js';
import {analyzeDraft, autoPlan, findConflicts, targetOf} from './agenda.js';

// Campanhas: imagem(ns) + copy (legenda) enviadas aos grupos agora, numa data
// ou em horários fixos. Copies e imagens podem ter variações que se alternam a cada envio.
export const LIMITS = {campaigns: 100, copies: 200, media: 10, copyVariations: 10, text: 4000, history: 300, mediaBytes: 15 * 1024 * 1024};
const DAILY_WINDOW = 60 * 60 * 1000;      // horário fixo perdido: envia com até 1 h de atraso
const ONCE_WINDOW = 12 * 60 * 60 * 1000;  // data única perdida: envia com até 12 h de atraso
const fail = (message, status = 400) => Object.assign(new Error(message), {status});

// ===== Proteção anti-ban =====
// Perfis de velocidade: intervalos em segundos, pausa entre lotes em minutos.
export const PRESETS = {
  conservador: {delayMin: 25, delayMax: 60, typing: true, batchSize: 5, batchPause: 5},
  equilibrado: {delayMin: 10, delayMax: 25, typing: true, batchSize: 10, batchPause: 3},
  rapido: {delayMin: 5, delayMax: 10, typing: false, batchSize: 20, batchPause: 2},
};
export const DEFAULT_SETTINGS = {
  preset: 'equilibrado', ...PRESETS.equilibrado,
  shuffle: true,            // embaralha a ordem dos grupos a cada envio
  dailyLimit: 300,          // máximo de mensagens por dia (0 = sem limite)
  quietEnabled: true, quietStart: '22:00', quietEnd: '07:00', // sem envios automáticos
  campaignGap: 3,           // minutos entre uma campanha e a próxima
  spacing: 60,              // minutos mínimos entre campanhas no mesmo grupo
  windowStart: '08:00', windowEnd: '21:00', // faixa usada nas sugestões de horário
  jitter: 5,                // atraso aleatório de 0 a N minutos no horário agendado
  stopOnRateLimit: true,    // interrompe se o WhatsApp limitar o número
};
const clamp = (value, min, max, fallback) => { const n = Number(value); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback; };
export function normalizeSettings(input = {}, old = DEFAULT_SETTINGS) {
  const base = {...DEFAULT_SETTINGS, ...old};
  const preset = ['conservador', 'equilibrado', 'rapido', 'personalizado'].includes(input.preset) ? input.preset : base.preset;
  const pace = preset === 'personalizado' ? {
    delayMin: clamp(input.delayMin ?? base.delayMin, 2, 600, base.delayMin),
    delayMax: clamp(input.delayMax ?? base.delayMax, 2, 900, base.delayMax),
    typing: !!(input.typing ?? base.typing),
    batchSize: clamp(input.batchSize ?? base.batchSize, 0, 100, base.batchSize),
    batchPause: clamp(input.batchPause ?? base.batchPause, 0, 120, base.batchPause),
  } : PRESETS[preset];
  if (pace.delayMax < pace.delayMin) pace.delayMax = pace.delayMin;
  const time = (v, fallback) => validTime(v) ? v : fallback;
  return {
    preset, ...pace,
    shuffle: !!(input.shuffle ?? base.shuffle),
    dailyLimit: clamp(input.dailyLimit ?? base.dailyLimit, 0, 5000, base.dailyLimit),
    quietEnabled: !!(input.quietEnabled ?? base.quietEnabled),
    quietStart: time(input.quietStart, base.quietStart), quietEnd: time(input.quietEnd, base.quietEnd),
    campaignGap: clamp(input.campaignGap ?? base.campaignGap, 0, 30, base.campaignGap),
    spacing: clamp(input.spacing ?? base.spacing, 0, 240, base.spacing),
    windowStart: time(input.windowStart, base.windowStart), windowEnd: time(input.windowEnd, base.windowEnd),
    jitter: clamp(input.jitter ?? base.jitter, 0, 30, base.jitter),
    stopOnRateLimit: !!(input.stopOnRateLimit ?? base.stopOnRateLimit),
  };
}
// Ritmo efetivo: o perfil da campanha substitui o padrão, se escolhido.
export function pacing(settings, campaign) {
  return campaign?.speed && PRESETS[campaign.speed] ? {...settings, ...PRESETS[campaign.speed]} : settings;
}
export function inQuietHours(settings, now = Date.now()) {
  if (!settings.quietEnabled || settings.quietStart === settings.quietEnd) return false;
  const minutes = brasilia(now).minutes, start = toMinutes(settings.quietStart), end = toMinutes(settings.quietEnd);
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}
// Minuto do dia (0–1439) dentro do horário de silêncio? Usado pelo planejador.
export function quietMinute(settings) {
  if (!settings.quietEnabled || settings.quietStart === settings.quietEnd) return () => false;
  const start = toMinutes(settings.quietStart), end = toMinutes(settings.quietEnd);
  return m => start < end ? m >= start && m < end : m >= start || m < end;
}
// Atraso determinístico por horário: estável entre verificações, diferente entre campanhas.
export function jitterMinutes(key, max) {
  if (!max) return 0;
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % (max + 1);
}
const randomBetween = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy;
}
export const LINK_MODES = ['ambos', 'texto', 'botoes'];
// Links no fim da copy: o WhatsApp sempre deixa clicar num link escrito no texto.
export const linksText = buttons => buttons.map(b => `👉 *${b.text}*\n${b.url}`).join('\n\n');
export function normalizeButtons(input) {
  if (!Array.isArray(input)) return [];
  const buttons = [];
  for (const b of input.slice(0, 3)) {
    const text = String(b?.text || '').trim().slice(0, 25);
    let url = String(b?.url || '').trim();
    if (!text && !url) continue;
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    let parsed;
    try { parsed = new URL(url); } catch { throw fail(`Link inválido no botão "${text || url}".`); }
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) throw fail(`Link inválido no botão "${text || url}".`);
    if (!text) throw fail('Cada botão precisa de um texto.');
    buttons.push({text, url: parsed.href});
  }
  return buttons;
}

export function detectImage(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return {ext: 'jpg', mimetype: 'image/jpeg'};
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return {ext: 'png', mimetype: 'image/png'};
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return {ext: 'webp', mimetype: 'image/webp'};
  return null;
}

function brasilia(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'}).formatToParts(new Date(now));
  const get = t => parts.find(p => p.type === t).value;
  return {minutes: Number(get('hour')) * 60 + Number(get('minute')), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')), day: dailyDate(now)};
}
const toMinutes = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const validTime = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '');
// "2026-10-13T08:30" digitado no painel é horário de Brasília (UTC−3, sem horário de verão).
export function parseLocalDateTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || '')) return null;
  const at = Date.parse(value + ':00-03:00');
  return Number.isFinite(at) ? at : null;
}

export function normalizeSchedule(input) {
  if (!input || input.type === 'now') return {type: 'now'};
  if (input.type === 'once') {
    const at = typeof input.at === 'number' ? input.at : parseLocalDateTime(input.at);
    if (!at) throw fail('Informe a data e o horário do envio.');
    return {type: 'once', at};
  }
  if (input.type === 'daily') {
    const times = [...new Set((input.times || []).filter(validTime))].sort();
    if (!times.length || times.length > 24) throw fail('Informe de 1 a 24 horários válidos (HH:MM).');
    const days = [...new Set((input.days || []).map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (!days.length) throw fail('Escolha pelo menos um dia da semana.');
    return {type: 'daily', times, days};
  }
  throw fail('Tipo de agendamento inválido.');
}

export function normalizeCampaign(input, {mediaExists = () => true, old = {}, now = Date.now()} = {}) {
  const copies = (Array.isArray(input.copies) ? input.copies : old.copies || []).map(c => String(c).trim().slice(0, LIMITS.text)).filter(Boolean).slice(0, LIMITS.copyVariations);
  // Sem nome, usa o começo da copy.
  const name = String(input.name ?? old.name ?? '').trim().slice(0, 80) || copies[0]?.replace(/[*_~`]/g, '').split('\n')[0].trim().slice(0, 50) || 'Campanha com imagem';
  const media = (Array.isArray(input.media) ? input.media : old.media || []).map(String).filter(id => /^[a-f0-9]{24}$/.test(id)).slice(0, LIMITS.media);
  if (media.some(id => !mediaExists(id))) throw fail('Uma das imagens não foi encontrada. Envie-a novamente.');
  if (!copies.length && !media.length) throw fail('Adicione uma imagem ou uma copy.');
  // Destino: 'todos' (todo grupo em que o bot está), 'ativos' (bot ativado) ou 'escolher'.
  // Campanhas antigas com allActive passam a ir para todos os grupos.
  const target = ['todos', 'ativos', 'escolher'].includes(input.target) ? input.target
    : input.allActive !== undefined ? (input.allActive ? 'todos' : 'escolher')
    : Array.isArray(input.groups) ? 'escolher'
    : old.target || (old.allActive ? 'todos' : old.groups?.length ? 'escolher' : 'todos');
  const allActive = target !== 'escolher';
  const groups = allActive ? [] : [...new Set((Array.isArray(input.groups) ? input.groups : old.groups || []).filter(g => /^[\d-]+@g\.us$/.test(g)))];
  if (!allActive && !groups.length) throw fail('Escolha pelo menos um grupo.');
  const schedule = normalizeSchedule(input.schedule ?? old.schedule);
  if (schedule.type === 'once' && schedule.at < now - 60000 && schedule.at !== old.schedule?.at) throw fail('A data escolhida já passou.');
  return {
    id: old.id || randomBytes(6).toString('hex'), name, copies, media, target, allActive, groups, schedule,
    mediaMode: (input.mediaMode ?? old.mediaMode) === 'all' ? 'all' : 'rotate',
    mention: !!(input.mention ?? old.mention),
    speed: ['conservador', 'equilibrado', 'rapido'].includes(input.speed ?? old.speed) ? (input.speed ?? old.speed) : 'padrao',
    buttons: normalizeButtons(input.buttons ?? old.buttons),
    buttonFooter: String(input.buttonFooter ?? old.buttonFooter ?? '').trim().slice(0, 60),
    // Como os links vão: 'ambos' (link no texto + botão), 'texto' (só no texto) ou 'botoes'.
    // O botão de link não é oficial do WhatsApp: em alguns aparelhos aparece mas não abre.
    linkMode: [input.linkMode, old.linkMode].find(m => LINK_MODES.includes(m)) || 'ambos',
    active: input.active ?? old.active ?? true,
    copyIndex: old.copyIndex || 0, mediaIndex: old.mediaIndex || 0,
    sentSlots: schedule.type === old.schedule?.type && JSON.stringify(schedule) === JSON.stringify(old.schedule) ? old.sentSlots || [] : [],
    // Horário fixo cadastrado depois do horário de hoje não dispara atrasado.
    ...(schedule.type === 'daily' && JSON.stringify(schedule) !== JSON.stringify(old.schedule) ? {sentSlots: pastSlots(schedule, now)} : {}),
    status: old.status && schedule.type === old.schedule?.type && schedule.at === old.schedule?.at ? old.status : 'agendada',
    runs: old.runs || 0, lastRunAt: old.lastRunAt || null, createdAt: old.createdAt || now, updatedAt: now,
  };
}
function pastSlots(schedule, now) {
  const clock = brasilia(now);
  return schedule.times.filter(t => toMinutes(t) <= clock.minutes).map(t => `${clock.day} ${t}`);
}

// Retorna a chave do envio devido agora (ou null). Marca campanhas únicas perdidas.
export function dueSlot(campaign, now = Date.now(), {jitter = 0, window = DAILY_WINDOW} = {}) {
  if (!campaign.active) return null;
  const s = campaign.schedule;
  if (s.type === 'once') {
    if (campaign.status !== 'agendada' || now < s.at + jitterMinutes(campaign.id + s.at, jitter) * 60000) return null;
    if (now - s.at > ONCE_WINDOW) { campaign.status = 'perdida'; return null; }
    return `once ${s.at}`;
  }
  if (s.type !== 'daily') return null;
  const clock = brasilia(now);
  if (!s.days.includes(clock.weekday)) return null;
  for (const time of s.times) {
    const late = (clock.minutes - toMinutes(time)) * 60000;
    const key = `${clock.day} ${time}`;
    if (late >= jitterMinutes(campaign.id + key, jitter) * 60000 && late <= window && !campaign.sentSlots.includes(key)) return key;
  }
  return null;
}
export function nextRun(campaign, now = Date.now()) {
  if (!campaign.active) return null;
  const s = campaign.schedule;
  if (s.type === 'once') return campaign.status === 'agendada' ? s.at : null;
  if (s.type !== 'daily') return null;
  for (let offset = 0; offset < 8; offset++) {
    const dayStart = now + offset * 86400000;
    const clock = brasilia(dayStart);
    if (!s.days.includes(clock.weekday)) continue;
    for (const time of s.times) {
      const diff = toMinutes(time) - (offset ? 0 : clock.minutes);
      if (offset === 0 && (diff < 0 || campaign.sentSlots.includes(`${clock.day} ${time}`))) continue;
      const base = offset ? Date.parse(`${clock.day}T00:00:00-03:00`) : now - (now % 60000);
      return base + (offset ? toMinutes(time) : diff) * 60000;
    }
  }
  return null;
}

export function renderCopy(text, {grupo = '', now = Date.now()} = {}) {
  const date = new Intl.DateTimeFormat('pt-BR', {timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric'}).format(now);
  const weekday = new Intl.DateTimeFormat('pt-BR', {timeZone: 'America/Sao_Paulo', weekday: 'long'}).format(now);
  return text.replaceAll('{grupo}', grupo).replaceAll('{data}', date).replaceAll('{dia}', weekday);
}
// Conteúdo do próximo envio; avança a rotação de copies e imagens.
export function nextContent(campaign) {
  const copy = campaign.copies.length ? campaign.copies[campaign.copyIndex % campaign.copies.length] : '';
  const media = !campaign.media.length ? [] : campaign.mediaMode === 'all' ? [...campaign.media] : [campaign.media[campaign.mediaIndex % campaign.media.length]];
  if (campaign.copies.length) campaign.copyIndex = (campaign.copyIndex + 1) % campaign.copies.length;
  if (campaign.media.length && campaign.mediaMode !== 'all') campaign.mediaIndex = (campaign.mediaIndex + 1) % campaign.media.length;
  return {copy, media};
}

export function createCampaigns({dir = 'dados', now = Date.now, log = console, extraUsed = () => []} = {}) {
  const file = join(dir, 'campanhas.json'), mediaDir = join(dir, 'midia');
  mkdirSync(mediaDir, {recursive: true});
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw new Error('Arquivo campanhas.json inválido; preserve o arquivo e revise antes de iniciar.'); data = {}; }
  data.campaigns ??= []; data.copies ??= []; data.history ??= []; data.mediaInfo ??= {};
  data.settings = normalizeSettings(data.settings || {}, DEFAULT_SETTINGS);
  data.sentToday ??= {day: '', count: 0};
  data.lastPost ??= {}; // grupo → último envio de campanha (espaçamento entre campanhas)
  const save = () => { writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); renameSync(file + '.tmp', file); };
  const mediaFile = id => { const info = data.mediaInfo[id]; return info ? join(mediaDir, `${id}.${info.ext}`) : null; };
  const mediaExists = id => { const f = mediaFile(id); return !!f && existsSync(f); };
  const find = id => { const c = data.campaigns.find(item => item.id === id); if (!c) throw fail('Campanha não encontrada.', 404); return c; };
  let running = false, cancel = false, progress = null, lastRunEnd = 0;
  const held = new Map(); // campanha → horário em que o espaçamento libera o envio
  const sentToday = () => data.sentToday.day === dailyDate(now()) ? data.sentToday.count : 0;
  const countSent = n => { const day = dailyDate(now()); data.sentToday = {day, count: (data.sentToday.day === day ? data.sentToday.count : 0) + n}; };

  function removeUnusedMedia() {
    const used = new Set([...data.campaigns.flatMap(c => c.media), ...extraUsed()]);
    for (const id of Object.keys(data.mediaInfo)) {
      // Mantém por 1 dia imagens recém-enviadas que ainda não foram salvas numa campanha.
      if (used.has(id) || now() - data.mediaInfo[id].at < 86400000) continue;
      try { unlinkSync(mediaFile(id)); } catch {}
      delete data.mediaInfo[id];
    }
  }

  // Grupos de destino da campanha entre os grupos conhecidos.
  function targetsOf(campaign, known) {
    const target = targetOf(campaign);
    return target === 'todos' ? known.filter(g => g.member !== false)
      : target === 'ativos' ? known.filter(g => g.active && g.member !== false)
      : campaign.groups.map(id => known.find(g => g.id === id) || {id, subject: id.split('@')[0]});
  }
  // Quando o espaçamento libera a campanha (0 = já pode enviar).
  function spacingUntil(campaign, known) {
    const spacing = data.settings.spacing * 60000;
    if (!spacing) return 0;
    const last = Math.max(0, ...targetsOf(campaign, known).map(g => data.lastPost[g.id] || 0));
    return last && now() - last < spacing ? last + spacing : 0;
  }
  const planOptions = (activeIds = null) => ({spacing: data.settings.spacing, activeIds, now: now(), windowStart: data.settings.windowStart, windowEnd: data.settings.windowEnd, quiet: quietMinute(data.settings)});

  const api = {
    data: () => data,
    mediaFile, mediaExists,
    saveMedia(bytes) {
      if (bytes.length > LIMITS.mediaBytes) throw fail('Imagem grande demais (máximo 15 MB).', 413);
      const type = detectImage(bytes);
      if (!type) throw fail('Formato não suportado. Envie JPG, PNG ou WEBP.', 415);
      const id = randomBytes(12).toString('hex');
      writeFileSync(join(mediaDir, `${id}.${type.ext}`), bytes, {mode: 0o600});
      data.mediaInfo[id] = {ext: type.ext, mimetype: type.mimetype, size: bytes.length, at: now()};
      save();
      return {id, ...data.mediaInfo[id]};
    },
    readMedia: async id => { const f = /^[a-f0-9]{24}$/.test(id) && mediaFile(id); if (!f) throw fail('Imagem não encontrada.', 404); return {bytes: await readFile(f), mimetype: data.mediaInfo[id].mimetype}; },
    create(input) {
      if (data.campaigns.length >= LIMITS.campaigns) throw fail('Limite de 100 campanhas. Exclua campanhas antigas.');
      const campaign = normalizeCampaign(input, {mediaExists, now: now()});
      if (campaign.schedule.type === 'now') campaign.status = 'agendada';
      data.campaigns.push(campaign); save();
      return campaign;
    },
    update(id, input) {
      const old = find(id);
      const campaign = normalizeCampaign(input, {mediaExists, old, now: now()});
      data.campaigns[data.campaigns.indexOf(old)] = campaign;
      removeUnusedMedia(); save();
      return campaign;
    },
    remove(id) { data.campaigns.splice(data.campaigns.indexOf(find(id)), 1); removeUnusedMedia(); save(); return {ok: true}; },
    find,
    saveCopy({id, title, text}) {
      text = String(text || '').trim().slice(0, LIMITS.text);
      if (!text) throw fail('Escreva o texto da copy.');
      title = String(title || '').trim().slice(0, 80) || text.split('\n')[0].slice(0, 40);
      const old = id && data.copies.find(c => c.id === id);
      if (old) Object.assign(old, {title, text, updatedAt: now()});
      else { if (data.copies.length >= LIMITS.copies) throw fail('Limite de 200 copies salvas.'); data.copies.push({id: randomBytes(6).toString('hex'), title, text, createdAt: now()}); }
      save(); return data.copies;
    },
    removeCopy(id) { data.copies = data.copies.filter(c => c.id !== id); save(); return data.copies; },
    settings: () => data.settings,
    saveSettings(input) { data.settings = normalizeSettings(input, data.settings); save(); return data.settings; },
    cancel() { if (!running) throw fail('Nenhuma campanha está sendo enviada.', 409); cancel = true; return {ok: true}; },
    // Envia a campanha com a proteção anti-ban. groups(): grupos conhecidos [{id, subject, active}].
    // interactive (opcional): {prepare(file) → cabeçalho de imagem, send(jid, payload)} para botões de link.
    // sock e interactive podem ser funções que devolvem a conexão ATUAL (ela muda quando o número reconecta).
    // online (opcional): se a conexão cair no meio, espera até 5 min pela volta antes de desistir.
    async run(campaign, {sock: sockArg, groups, interactive: interactiveArg = null, online = null, offlineWaitMs = 300000, wait = ms => new Promise(r => setTimeout(r, ms)), slot = 'manual', random = randomBetween}) {
      if (running) throw fail('Já há uma campanha sendo enviada. Aguarde terminar.', 409);
      running = true; cancel = false;
      const automatic = slot !== 'manual';
      const pace = pacing(data.settings, campaign);
      const record = (group, ok, extra = {}) => {
        data.history.push({at: now(), campaign: campaign.id, name: campaign.name, group: group.id, grupo: group.subject, ok, ...extra});
        data.history = data.history.slice(-LIMITS.history);
      };
      // Espera em partes de 1 s para atender "Parar envio" sem demora.
      const pause = async (ms, phase) => {
        progress.phase = phase; progress.until = now() + ms;
        for (let left = ms; left > 0 && !cancel; left -= 1000) await wait(Math.min(1000, left));
        progress.phase = 'enviando'; progress.until = null;
      };
      const isOnline = () => !online || online();
      const waitOnline = async () => {
        if (isOnline()) return true;
        progress.phase = 'sem-conexao'; progress.until = now() + offlineWaitMs;
        for (let left = offlineWaitMs; left > 0 && !cancel && !isOnline(); left -= 1000) await wait(Math.min(1000, left));
        progress.phase = 'enviando'; progress.until = null;
        return isOnline();
      };
      const lostConnection = e => !!online && (!online() || /connection closed|connection lost|connection failure/i.test(String(e?.message)) || [408, 428].includes(e?.output?.statusCode));
      const OFFLINE = 'Conexão com o WhatsApp caiu e não voltou em 5 minutos; campanha interrompida';
      try {
        let targets = targetsOf(campaign, await groups());
        // Grupo fechado (só admins enviam) em que o bot não é admin: o WhatsApp recusaria.
        const closed = targets.filter(g => g.closed && g.botAdmin === false);
        targets = targets.filter(g => !closed.includes(g));
        if (pace.shuffle) targets = shuffled(targets);
        const {copy, media} = nextContent(campaign);
        const files = [];
        for (const id of media) { const f = mediaFile(id); if (f && existsSync(f)) files.push({path: f, mimetype: data.mediaInfo[id].mimetype}); }
        if (media.length && !files.length && !copy) throw fail('As imagens desta campanha não estão mais no servidor. Edite a campanha e envie-as novamente.', 410);
        campaign.runs++; campaign.lastRunAt = now();
        if (automatic) { campaign.sentSlots = [...campaign.sentSlots, slot].slice(-60); if (campaign.schedule.type === 'once') campaign.status = 'enviada'; }
        if (campaign.schedule.type === 'now') campaign.status = 'enviada';
        save();
        for (const g of closed) record(g, false, {skipped: true, error: 'Grupo fechado: só administradores podem enviar mensagens'});
        progress = {campaign: campaign.id, name: campaign.name, total: targets.length, done: 0, ok: 0, failed: 0, phase: 'enviando', until: null};
        const linkMode = campaign.linkMode || 'ambos';
        const buttons = interactiveArg && campaign.buttons?.length && linkMode !== 'texto' ? campaign.buttons : [];
        const links = campaign.buttons?.length ? linksText(campaign.buttons) : '';
        const headers = new Map(); // imagem enviada ao servidor uma vez e reaproveitada nos grupos
        let ok = 0, failed = 0, skipped = 0, stopReason = '';
        for (const [index, group] of targets.entries()) {
          if (index) {
            const batch = pace.batchSize > 0 && index % pace.batchSize === 0 && pace.batchPause > 0;
            await pause(batch ? pace.batchPause * 60000 : random(pace.delayMin, pace.delayMax) * 1000, batch ? 'pausa-lote' : 'intervalo');
          }
          if (cancel) stopReason = 'Envio interrompido pelo painel';
          else if (data.settings.dailyLimit && sentToday() >= data.settings.dailyLimit) stopReason = `Limite diário de ${data.settings.dailyLimit} mensagens atingido`;
          else if (automatic && inQuietHours(data.settings, now())) stopReason = 'Horário de silêncio';
          if (!stopReason && !(await waitOnline())) stopReason = cancel ? 'Envio interrompido pelo painel' : OFFLINE;
          if (stopReason) { for (const g of targets.slice(index)) record(g, false, {skipped: true, error: stopReason}); skipped = targets.length - index; break; }
          const caption = copy ? renderCopy(copy, {grupo: group.subject, now: now()}) : '';
          let note = '', retried = false;
          for (;;) try {
            const sock = typeof sockArg === 'function' ? sockArg() : sockArg;
            const interactive = typeof interactiveArg === 'function' ? interactiveArg() : interactiveArg;
            const mentions = campaign.mention ? (await sock.groupMetadata(group.id)).participants.map(p => p.id) : undefined;
            const extra = mentions ? {mentions} : {};
            if (pace.typing) {
              await sock.sendPresenceUpdate?.('composing', group.id).catch?.(() => {});
              await wait(Math.min(6000, 1500 + caption.length * 25));
              await sock.sendPresenceUpdate?.('paused', group.id).catch?.(() => {});
            }
            let sentFirst = false, count = 0;
            if (buttons.length) {
              try {
                let header = null;
                if (files[0]) { if (!headers.has(files[0].path)) headers.set(files[0].path, await interactive.prepare(files[0])); header = headers.get(files[0].path); }
                await interactive.send(group.id, {text: linkMode === 'ambos' ? [caption, links].filter(Boolean).join('\n\n') : caption, footer: campaign.buttonFooter, buttons, mentions: mentions || [], header});
                sentFirst = true; count++;
              } catch (e) {
                if (isRateLimit(e) || e.cooldown) throw e;
                note = 'Botões recusados pelo WhatsApp; enviado com os links no texto';
                log.error(`Botões de link recusados em ${group.subject}:`, e.message);
              }
            }
            // Sem botões (modo "texto" ou o WhatsApp recusou): links vão no fim da copy.
            const linkText = !sentFirst ? links : '';
            const fullCaption = [caption, linkText].filter(Boolean).join('\n\n');
            if (!files.length && !sentFirst) { await sock.sendMessage(group.id, {text: fullCaption, ...extra}); count++; }
            for (const [i, file] of files.entries()) {
              if (i === 0 && sentFirst) continue;
              if (i > 0) await wait(random(2, 4) * 1000);
              // A copy vai na primeira imagem.
              await sock.sendMessage(group.id, {image: {url: file.path}, mimetype: file.mimetype, ...(i === 0 && fullCaption ? {caption: fullCaption} : {}), ...(i === 0 ? extra : {})});
              count++;
            }
            countSent(count);
            data.lastPost[group.id] = now();
            ok++; progress.ok++;
            record(group, true, note ? {note} : {});
            break;
          } catch (e) {
            // Caiu a conexão: espera o número voltar e tenta o mesmo grupo de novo (uma vez).
            if (!retried && lostConnection(e)) {
              retried = true;
              log.error(`Campanha "${campaign.name}": conexão caiu ao enviar para ${group.subject}. Aguardando reconectar…`);
              if (await waitOnline()) continue;
              stopReason = cancel ? 'Envio interrompido pelo painel' : OFFLINE;
              for (const g of targets.slice(index)) record(g, false, {skipped: true, error: stopReason});
              skipped = targets.length - index;
              break;
            }
            failed++; progress.failed++;
            record(group, false, {error: String(e.message).slice(0, 200)});
            log.error(`Falha ao enviar a campanha "${campaign.name}" para ${group.subject}:`, e.message);
            if (data.settings.stopOnRateLimit && (isRateLimit(e) || e.cooldown)) {
              stopReason = 'WhatsApp limitou os envios; campanha interrompida para proteger o número';
              for (const g of targets.slice(index + 1)) record(g, false, {skipped: true, error: stopReason});
              skipped = targets.length - index - 1;
              save(); break;
            }
            break;
          }
          if (stopReason) { save(); break; }
          progress.done++;
          save();
        }
        if (stopReason) log.error(`Campanha "${campaign.name}": ${stopReason}.`);
        return {ok, failed, skipped: skipped + closed.length, total: targets.length + closed.length, ...(stopReason ? {stopReason} : {})};
      } finally { running = false; cancel = false; progress = null; lastRunEnd = now(); save(); }
    },
    get running() { return running; },
    // Chamado periodicamente: envia a primeira campanha devida.
    async tick(context) {
      if (running) return null;
      // Fila entre campanhas, horário de silêncio e limite diário.
      if (now() - lastRunEnd < data.settings.campaignGap * 60000) return null;
      if (inQuietHours(data.settings, now())) return null;
      if (data.settings.dailyLimit && sentToday() >= data.settings.dailyLimit) return null;
      let changed = false, known = null;
      // Com o espaçamento, um horário atrasado pela espera ainda vale por (espaçamento + 30 min).
      const window = Math.max(DAILY_WINDOW, (data.settings.spacing + 30) * 60000);
      for (const campaign of data.campaigns) {
        const before = campaign.status;
        const slot = dueSlot(campaign, now(), {jitter: data.settings.jitter, window});
        if (campaign.status !== before) changed = true;
        if (!slot) { held.delete(campaign.id); continue; }
        // Os mesmos grupos receberam outra campanha há pouco: espera e tenta a próxima campanha.
        known ??= await context.groups();
        const until = spacingUntil(campaign, known);
        if (until) { held.set(campaign.id, until); continue; }
        held.delete(campaign.id);
        if (changed) save();
        const result = await api.run(campaign, {...context, slot});
        return {campaign, result};
      }
      if (changed) save();
      return null;
    },
    // Planejador: análise de um rascunho no editor e reorganização automática.
    analyze(input, activeIds = null) {
      const draft = {...input, schedule: normalizeSchedule(input.schedule), target: ['todos', 'ativos', 'escolher'].includes(input.target) ? input.target : 'todos', groups: Array.isArray(input.groups) ? input.groups.map(String) : []};
      const count = Number.isInteger(input.count) && input.count > 0 ? Math.min(24, input.count) : undefined;
      return analyzeDraft(draft, data.campaigns, {...planOptions(activeIds), count});
    },
    plan(keep = [], activeIds = null) { return autoPlan(data.campaigns, {...planOptions(activeIds), keep: new Set(keep)}); },
    applyPlan(keep = [], activeIds = null) {
      const result = api.plan(keep, activeIds);
      for (const ch of result.changes.filter(c => c.changed)) api.update(ch.id, {schedule: {...find(ch.id).schedule, times: ch.to}});
      return result;
    },
    view(groupNames = {}, activeIds = null) {
      return {
        campaigns: data.campaigns.map(c => ({...c, nextRun: nextRun(c, now()), heldUntil: held.get(c.id) || null, groupNames: c.groups.map(id => groupNames[id] || id.split('@')[0])})),
        conflicts: findConflicts(data.campaigns, planOptions(activeIds)),
        copies: data.copies,
        history: [...data.history].reverse().slice(0, 150),
        running, progress, settings: data.settings, presets: PRESETS,
        sentToday: sentToday(), quietNow: inQuietHours(data.settings, now()),
      };
    },
    backup: async () => {
      const media = {};
      for (const id of new Set(data.campaigns.flatMap(c => c.media))) { const f = mediaFile(id); if (f && existsSync(f)) media[id] = {...data.mediaInfo[id], base64: (await readFile(f)).toString('base64')}; }
      return {campaigns: data.campaigns, copies: data.copies, settings: data.settings, media};
    },
    restore(input) {
      if (!input) return;
      if (!Array.isArray(input.campaigns) || !Array.isArray(input.copies)) throw fail('Backup inválido: campanhas.');
      for (const [id, item] of Object.entries(input.media || {})) {
        if (!/^[a-f0-9]{24}$/.test(id)) continue;
        const bytes = Buffer.from(String(item.base64 || ''), 'base64');
        const type = detectImage(bytes);
        if (!type) continue;
        writeFileSync(join(mediaDir, `${id}.${type.ext}`), bytes, {mode: 0o600});
        data.mediaInfo[id] = {ext: type.ext, mimetype: type.mimetype, size: bytes.length, at: now()};
      }
      data.campaigns = input.campaigns; data.copies = input.copies;
      if (input.settings) data.settings = normalizeSettings(input.settings, DEFAULT_SETTINGS);
      save();
    },
  };
  removeUnusedMedia(); save();
  return api;
}
