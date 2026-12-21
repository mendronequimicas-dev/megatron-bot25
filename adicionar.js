import {inflateRawSync} from 'node:zlib';
import {readFileSync, writeFileSync, renameSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {aliases} from './moderacao.js';
import {blacklistEntry} from './gestao.js';
import {isRateLimit} from './consultas.js';

// Adição de membros em massa: leitura de arquivos (TXT, CSV, VCF de contatos, XLSX)
// e tarefa em segundo plano com ritmo anti-ban, pausa, continuação e relatório.
const fail = (message, status = 400) => Object.assign(new Error(message), {status});

// ---------- Leitura dos números ----------
// Remove prefixo internacional (00) e zero de operadora; sem código do país (10–11 dígitos) usa o DDI padrão.
export function normalizePhone(raw, ddi = '55') {
  const explicit = /^\s*\+/.test(String(raw)); // "+" na frente: já tem o código do país
  let d = String(raw).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (/^0\d{10,11}$/.test(d)) d = d.slice(1);
  if (ddi && !explicit && /^\d{10,11}$/.test(d)) d = ddi + d;
  return /^[1-9]\d{9,14}$/.test(d) ? d : null;
}
// Separa vários números escritos na mesma linha ("5517… 5511…", "+55 17 9… +55 11 9…").
export function splitPhones(raw) {
  const digits = t => t.replace(/\D/g, '').length;
  const byPlus = raw.split(/(?=\+)/).map(t => t.trim()).filter(Boolean);
  if (byPlus.length > 1 && byPlus.every(t => digits(t) >= 10 && digits(t) <= 15)) return byPlus;
  const tokens = raw.split(/[ \t\/]+/).filter(Boolean);
  if (tokens.every(t => digits(t) >= 10)) return tokens;
  // Junta pedaços até formar um número completo: DDD + número (10–11 dígitos) ou 55 + DDD + número (12–13).
  const complete = c => { const d = c.replace(/\D/g, ''); return d.startsWith('55') ? d.length >= 12 : d.length >= 10; };
  const out = [];
  let cur = '';
  for (const t of tokens) {
    if (cur && complete(cur)) { out.push(cur); cur = ''; }
    cur = cur ? `${cur} ${t}` : t;
  }
  if (cur) out.push(cur);
  return out;
}
// Procura sequências com cara de telefone dentro de qualquer texto.
export function extractPhones(text, {ddi = '55'} = {}) {
  const found = [], invalid = [];
  // Sem quebra de linha dentro do número: cada linha/célula é lida separadamente.
  for (const m of String(text).matchAll(/\+?\(?\d[\d \t().\-\/+]{6,80}\d/g)) {
    // Pedaço de identificador interno (ex.: 222@lid) não é telefone.
    if (/^@(lid|g\.us)/.test(String(text).slice(m.index + m[0].length, m.index + m[0].length + 6))) continue;
    const raw = m[0].trim();
    // Vários números completos na mesma linha, separados por espaço ou barra.
    const pieces = raw.replace(/\D/g, '').length > 15 ? splitPhones(raw) : [raw];
    for (const piece of pieces) {
      if (piece.replace(/\D/g, '').length < 8) continue;
      const n = normalizePhone(piece, ddi);
      if (n) found.push(n); else invalid.push(piece);
    }
  }
  return {found, invalid};
}
// Lê arquivos ZIP (XLSX) sem bibliotecas: diretório central + inflate.
export function unzipEntries(buf) {
  const files = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw fail('Arquivo XLSX inválido.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(name)) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files[name] = (method === 8 ? inflateRawSync(data, {maxOutputLength: 50 * 1024 * 1024}) : data).toString('utf8');
  }
  return files;
}
const xmlText = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
export function xlsxText(buf) {
  const files = unzipEntries(buf);
  const shared = [...(files['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => xmlText(t[1])).join(''));
  const lines = [];
  for (const [name, xml] of Object.entries(files)) {
    if (!name.includes('worksheets')) continue;
    for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [...row[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)].map(([, attrs, inner]) => {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(inner)?.[1] ?? '';
        if (/t="s"/.test(attrs)) return shared[Number(v)] ?? '';
        // Número grande pode vir em notação científica (5.517999999999E+12).
        if (/^\d+(\.\d+)?E\+\d+$/i.test(v)) return BigInt(Math.round(Number(v))).toString();
        return xmlText(v);
      });
      lines.push(cells.join(' ; '));
    }
  }
  return lines.join('\n');
}
// Cartões de contato (VCF): só as linhas TEL.
export function vcfText(text) {
  return String(text).split(/\r?\n/).filter(l => /^(item\d+\.)?TEL/i.test(l)).map(l => l.slice(l.lastIndexOf(':') + 1)).join('\n');
}
export function parseNumberFile(buf, filename = '', {ddi = '55'} = {}) {
  const name = String(filename).toLowerCase();
  let text;
  if (name.endsWith('.xlsx') || (buf[0] === 0x50 && buf[1] === 0x4b)) text = xlsxText(buf);
  else if (name.endsWith('.xls')) throw fail('Arquivo .xls (Excel antigo) não é suportado. No Excel, use "Salvar como" → .xlsx ou .csv.', 415);
  else {
    text = buf.toString('utf8');
    if (name.endsWith('.vcf') || /BEGIN:VCARD/i.test(text)) text = vcfText(text);
  }
  return summarizeNumbers(extractPhones(text, {ddi}));
}
export function summarizeNumbers({found, invalid}) {
  const numbers = [...new Set(found)];
  return {numbers, invalid: [...new Set(invalid)].slice(0, 50), invalidCount: new Set(invalid).size, duplicates: found.length - numbers.length};
}

// ---------- Ritmo ----------
export const ADD_PACES = {
  seguro: {nome: 'Seguro', min: 20, max: 40, batch: 15, pause: 10},
  normal: {nome: 'Normal', min: 10, max: 20, batch: 20, pause: 5},
  rapido: {nome: 'Rápido (mais risco)', min: 6, max: 12, batch: 25, pause: 3},
};
export const MAX_JOB = 1000;
const LABELS = {ok: 'adicionado', convite: 'convite enviado no privado', privacidade: 'privacidade: precisa entrar pelo link', saiu: 'saiu do grupo recentemente', ja: 'já estava no grupo', naoexiste: 'sem WhatsApp', listanegra: 'na lista negra', falha: 'não confirmado', tempo: 'sem resposta do WhatsApp', pendente: 'não processado'};
export const statusLabel = s => LABELS[s] || s;

const deadline = (promise, ms) => { let t; return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error('Tempo esgotado'), {code: 'ETIMEDOUT'})), ms); })]).finally(() => clearTimeout(t)); };
const addRequest = node => (Array.isArray(node?.content) ? node.content : []).find(c => c?.tag === 'add_request')?.attrs || null;

// Adiciona um número e informa o resultado (sem mensagens no grupo).
export async function addNumber(sock, group, number, {blacklist = [], members = [], timeoutMs = 20000} = {}) {
  const pn = `${number}@s.whatsapp.net`;
  if (blacklistEntry(blacklist, {id: pn})) return {status: 'listanegra'};
  if (members.some(m => aliases(m).includes(pn))) return {status: 'ja'};
  let accounts;
  try { accounts = await deadline(sock.onWhatsApp(pn), timeoutMs); }
  catch (e) { if (isRateLimit(e) || e.cooldown) throw e; return {status: e.code === 'ETIMEDOUT' ? 'tempo' : 'falha', error: e.message}; }
  const account = accounts?.find(a => a.exists);
  if (!account) return {status: 'naoexiste'};
  const jid = account.jid || pn;
  if (blacklistEntry(blacklist, {id: jid, phoneNumber: pn})) return {status: 'listanegra'};
  let result;
  try { result = await deadline(sock.groupParticipantsUpdate(group, [jid], 'add'), timeoutMs); }
  catch (e) {
    if (isRateLimit(e) || e.cooldown) throw e;
    if (/not-authorized|forbidden|401/i.test(e.message)) throw Object.assign(new Error('O bot não é mais administrador do grupo.'), {stop: true});
    return {status: e.code === 'ETIMEDOUT' ? 'tempo' : 'falha', error: e.message};
  }
  const item = result?.[0];
  const code = String(item?.status || '');
  if (code === '200') return {status: 'ok', jid: item.jid || jid};
  if (code === '409') return {status: 'ja'};
  if (code === '408') return {status: 'saiu'};
  if (code === '403') return {status: 'privacidade', jid, invite: addRequest(item?.content)};
  if (code === '401') throw Object.assign(new Error('O bot não é mais administrador do grupo.'), {stop: true});
  if (code === '429') throw Object.assign(new Error('rate-overlimit'), {data: 429});
  return {status: 'falha', error: `código ${code || 'vazio'}`};
}

export function createAddJobs({dir = 'dados', now = Date.now, log = console, random = Math.random} = {}) {
  const file = join(dir, 'adicoes.json');
  mkdirSync(dir, {recursive: true});
  let jobs = {};
  try { jobs = JSON.parse(readFileSync(file, 'utf8')); } catch {}
  // Depois de reiniciar, tarefas em andamento ficam pausadas até alguém continuar.
  for (const j of Object.values(jobs)) if (j.state === 'rodando') { j.state = 'pausado'; j.phase = 'Bot reiniciado — clique em Continuar'; }
  const save = () => { try { writeFileSync(file + '.tmp', JSON.stringify(jobs)); renameSync(file + '.tmp', file); } catch (e) { log.error('Falha ao salvar adições:', e.message); } };
  const control = {};
  const between = (a, b) => (a + random() * (b - a)) * 1000;

  function view(j) {
    if (!j) return null;
    const counts = {};
    for (const r of j.results) counts[r.status] = (counts[r.status] || 0) + 1;
    return {group: j.group, subject: j.subject, state: j.state, phase: j.phase, until: j.until || null, pace: j.pace, sendInvite: j.sendInvite,
      total: j.total, done: j.results.length, pending: j.queue.length, counts, startedAt: j.startedAt, finishedAt: j.finishedAt || null, origin: j.origin};
  }
  async function loop(group, deps) {
    const j = jobs[group], c = control[group];
    const pace = ADD_PACES[j.pace] || ADD_PACES.normal;
    const sleep = async (ms, phase) => {
      j.phase = phase; j.until = now() + ms;
      for (let left = ms; left > 0 && !c.stop; left -= 1000) await deps.wait(Math.min(1000, left));
      j.until = null;
    };
    let members = [];
    try {
      const meta = await deps.sock().groupMetadata(group);
      members = meta.participants || [];
      j.subject = meta.subject || j.subject;
      if (!deps.isBotAdmin(meta)) throw Object.assign(new Error('O bot precisa ser administrador do grupo para adicionar membros.'), {stop: true});
    } catch (e) {
      j.state = 'pausado'; j.phase = e.stop ? e.message : 'Não consegui ler o grupo: ' + e.message; save(); return;
    }
    let sinceBatch = 0;
    while (j.queue.length && !c.stop) {
      const number = j.queue[0];
      j.phase = `Adicionando ${number}`;
      let r;
      try { r = await addNumber(deps.sock(), group, number, {blacklist: deps.blacklist(), members}); }
      catch (e) {
        j.state = 'pausado';
        j.phase = e.stop ? e.message : 'WhatsApp limitou as ações: tarefa pausada para proteger o número. Continue mais tarde.';
        save(); log.error(`Adição em ${j.subject}: ${j.phase}`);
        return;
      }
      if (r.status === 'privacidade' && j.sendInvite && r.invite?.code) {
        try {
          await deps.sock().sendMessage(r.jid, {groupInvite: {jid: group, inviteCode: r.invite.code, inviteExpiration: Number(r.invite.expiration) || 0, subject: j.subject, text: `Convite para o grupo ${j.subject}`}});
          r.status = 'convite';
        } catch (e) { log.error('Falha ao enviar convite:', e.message); }
      }
      j.queue.shift();
      j.results.push({number, status: r.status, ...(r.error ? {error: r.error} : {})});
      save();
      const acted = !['ja', 'listanegra', 'naoexiste'].includes(r.status);
      if (acted) sinceBatch++;
      if (!j.queue.length || c.stop) break;
      if (sinceBatch >= pace.batch) { sinceBatch = 0; await sleep(pace.pause * 60000, 'Pausa anti-ban'); }
      else await sleep(acted ? between(pace.min, pace.max) : 1500, 'Intervalo');
    }
    if (c.stop === 'cancel') { j.state = 'cancelado'; j.phase = 'Cancelado'; for (const n of j.queue) j.results.push({number: n, status: 'pendente'}); j.queue = []; }
    else if (c.stop) { j.state = 'pausado'; j.phase = 'Pausado'; }
    else { j.state = 'concluido'; j.phase = 'Concluído'; }
    j.finishedAt = now(); save();
    if (j.state === 'concluido') await deps.onFinish?.(j).catch?.(() => {});
  }
  const api = {
    view: group => view(jobs[group]),
    raw: group => jobs[group],
    running: group => jobs[group]?.state === 'rodando',
    start(group, numbers, {pace = 'normal', sendInvite = false, subject = '', origin = 'painel'} = {}, deps) {
      if (jobs[group]?.state === 'rodando') throw fail('Já há uma adição em andamento neste grupo. Pause ou cancele antes.', 409);
      const list = [...new Set(numbers)].filter(n => /^[1-9]\d{9,14}$/.test(n));
      if (!list.length) throw fail('Nenhum número válido para adicionar.');
      if (list.length > MAX_JOB) throw fail(`No máximo ${MAX_JOB} números por vez (o arquivo tem ${list.length}). Divida em partes.`);
      jobs[group] = {group, subject, pace: ADD_PACES[pace] ? pace : 'normal', sendInvite: !!sendInvite, origin, total: list.length, queue: list, results: [], state: 'rodando', phase: 'Iniciando', startedAt: now()};
      save();
      return api.resume(group, deps, true);
    },
    resume(group, deps, fresh = false) {
      const j = jobs[group];
      if (!j) throw fail('Nenhuma adição neste grupo.', 404);
      if (!fresh && j.state === 'rodando') throw fail('A adição já está em andamento.', 409);
      if (!j.queue.length) throw fail('Não há números pendentes.', 409);
      j.state = 'rodando'; j.phase = 'Retomando'; delete j.finishedAt;
      control[group] = {stop: false};
      save();
      void loop(group, deps).catch(e => { j.state = 'pausado'; j.phase = 'Erro: ' + e.message; save(); });
      return view(j);
    },
    pause(group) { if (jobs[group]?.state !== 'rodando') throw fail('Nenhuma adição em andamento.', 409); control[group].stop = 'pause'; return view(jobs[group]); },
    cancel(group) {
      const j = jobs[group];
      if (!j) throw fail('Nenhuma adição neste grupo.', 404);
      if (j.state === 'rodando') control[group].stop = 'cancel';
      else { j.state = 'cancelado'; j.phase = 'Cancelado'; for (const n of j.queue) j.results.push({number: n, status: 'pendente'}); j.queue = []; save(); }
      return view(j);
    },
    report(group) {
      const j = jobs[group];
      if (!j) throw fail('Nenhuma adição neste grupo.', 404);
      const rows = [...j.results, ...j.queue.map(number => ({number, status: 'pendente'}))];
      return '﻿' + ['Número;Resultado;Detalhe', ...rows.map(r => `${r.number};${statusLabel(r.status)};${String(r.error || '').replace(/[;\r\n]/g, ' ')}`)].join('\r\n') + '\r\n';
    },
  };
  return api;
}

export function jobSummary(v, invite = '') {
  const c = v.counts;
  const parts = [['✅ Adicionados', c.ok], ['📨 Convite no privado', c.convite], ['🔒 Privacidade (precisam do link)', c.privacidade], ['🚪 Saíram recentemente', c.saiu], ['👥 Já estavam', c.ja], ['❌ Sem WhatsApp', c.naoexiste], ['🚫 Lista negra', c.listanegra], ['⚠️ Não confirmados', (c.falha || 0) + (c.tempo || 0)]]
    .filter(([, n]) => n).map(([l, n]) => `${l}: ${n}`);
  const link = invite && c.privacidade ? `\n\n🔗 Link do grupo para quem precisa entrar pelo convite:\n${invite}` : '';
  return `📋 *Adição de membros concluída* — ${c.ok || 0} de ${v.total}\n\n${parts.join('\n')}${link}`;
}

// ---------- /adicionar no grupo: arquivo, contato compartilhado ou lista grande ----------
const estimate = (n, pace) => { const p = ADD_PACES[pace] || ADD_PACES.normal; return Math.ceil((n * (p.min + p.max) / 2 + Math.floor(n / p.batch) * p.pause * 60) / 60); };
function chatSource(body) {
  const own = body?.documentMessage || body?.documentWithCaptionMessage?.message?.documentMessage;
  const ctx = body?.extendedTextMessage?.contextInfo || own?.contextInfo;
  const q = ctx?.quotedMessage;
  const qDoc = q?.documentMessage || q?.documentWithCaptionMessage?.message?.documentMessage;
  const vcards = [q?.contactMessage?.vcard, ...(q?.contactsArrayMessage?.contacts || []).map(c => c.vcard)].filter(Boolean);
  if (own) return {doc: own, media: null};
  if (qDoc) return {doc: qDoc, media: {key: {remoteJid: ctx.remoteJid, id: ctx.stanzaId, participant: ctx.participant}, message: q.documentMessage ? {documentMessage: qDoc} : q}};
  if (vcards.length) return {vcards};
  return null;
}
export async function addFromChat({command, args, body, msg, group, admin, botAdmin, cfg, people = [], sock, jobs, deps, download}) {
  if (command !== '/adicionar' || !admin || !cfg?.active) return false;
  const reply = text => sock.sendMessage(group, {text}, {quoted: msg});
  const sub = (args[0] || '').toLowerCase();
  if (['status', 'pausar', 'continuar', 'cancelar', 'relatorio'].includes(sub) && args.length === 1) {
    try {
      const v = sub === 'pausar' ? jobs.pause(group) : sub === 'continuar' ? jobs.resume(group, deps) : sub === 'cancelar' ? jobs.cancel(group) : jobs.view(group);
      if (!v) { await reply('Nenhuma adição em massa neste grupo.'); return true; }
      await reply(`➕ Adição em massa: ${v.state} — ${v.done}/${v.total} processados, ${v.counts.ok || 0} adicionados${v.pending ? `, ${v.pending} pendentes` : ''}.\n${v.phase || ''}`);
    } catch (e) { await reply(e.message); }
    return true;
  }
  const source = chatSource(body);
  const typed = args.join(' ');
  let parsed;
  if (source) {
    if (source.vcards) parsed = summarizeNumbers(extractPhones(source.vcards.map(vcfText).join('\n')));
    else {
      if (Number(source.doc.fileLength || 0) > 5 * 1024 * 1024) { await reply('Arquivo grande demais (máximo 5 MB).'); return true; }
      let bytes;
      try { bytes = await download(source.media || msg, 'buffer', {}); } catch { await reply('Não consegui baixar o arquivo. Envie de novo.'); return true; }
      try { parsed = parseNumberFile(bytes, source.doc.fileName || ''); } catch (e) { await reply(e.message); return true; }
    }
  } else {
    parsed = summarizeNumbers(extractPhones(typed));
    if (parsed.numbers.length <= 20) return false; // listas pequenas: /adicionar normal
  }
  if (!botAdmin) { await reply('O bot precisa ser administrador do grupo para adicionar membros.'); return true; }
  const inGroup = new Set(people.flatMap(p => [p.id, p.phoneNumber]).filter(Boolean).map(j => j.split('@')[0]));
  const numbers = parsed.numbers.filter(n => !inGroup.has(n));
  const members = parsed.numbers.length - numbers.length;
  if (!numbers.length) { await reply(parsed.numbers.length ? 'Todos os números do arquivo já estão no grupo.' : 'Não encontrei números de telefone. Use TXT, CSV, VCF (contatos) ou XLSX, com DDD (o 55 é colocado automaticamente).'); return true; }
  try { jobs.start(group, numbers, {pace: 'normal', subject: cfg.subject, origin: 'grupo'}, deps); }
  catch (e) { await reply(e.message); return true; }
  await reply(`➕ Adicionando *${numbers.length}* número(s) em segundo plano.\n` +
    [members && `👥 ${members} já estão no grupo`, parsed.duplicates && `🔁 ${parsed.duplicates} repetido(s) ignorado(s)`, parsed.invalidCount && `❓ ${parsed.invalidCount} inválido(s)`].filter(Boolean).join(' · ') +
    `\n⏱️ Tempo estimado: ~${estimate(numbers.length, 'normal')} min (ritmo normal, com pausas anti-ban).\n\nO resumo sai aqui no final. Comandos: /adicionar status · /adicionar pausar · /adicionar continuar · /adicionar cancelar`);
  return true;
}
