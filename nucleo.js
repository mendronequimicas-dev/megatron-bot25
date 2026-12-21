import './silencio.js'; // primeiro: cala os registros enormes da criptografia do WhatsApp
import {connectionLifecycle} from './conexao.js';
import {createVersionSource} from './versao.js';
import {createInternetHandler, internetIntent} from './internet.js';
import {groupCommand, nextBoundary, parseNumbers} from './grupo.js';
import {createAdminSwaps} from './trocaadm.js';
import {createNames} from './nomes.js';
import {createAddJobs, parseNumberFile, summarizeNumbers, extractPhones, jobSummary, addFromChat, ADD_PACES, MAX_JOB} from './adicionar.js';
import {approvalInput, sendApprovalNotice, sendLinkButtons} from './botoes.js';
import {protectQueries} from './consultas.js';
import {managePending, handleApproval, entryCheckNeeded} from './aprovacao.js';
import {partnerCommand} from './parcerias.js';
import {showMenu} from './menus.js';
import {rememberMedia, messageCommand} from './mensagens.js';
import {positiveLimit, permissionFor, setPermission, linkDecision, consumeLink, dailyDate} from './cotas.js';
import {approvePending} from './entrada.js';
import {blacklistEntry, addBlacklist, removeBlacklist, enforceBlacklist, parseSchedule, applySchedule} from './gestao.js';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, Browsers, normalizeMessageContent, downloadMediaMessage, generateWAMessageFromContent, prepareWAMessageMedia } from '@whiskeysockets/baileys';
import pino from 'pino';
import qr from 'qrcode-terminal';
import { readFileSync, writeFileSync, renameSync, mkdirSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { aliases, links, forbidden, participant, canBan, contentReason, repeated, scamReason, canonicalCommand, authorizationLink, flood, isMuted, warningMessage, floodMessage, removalMessage, normalizedLink } from './moderacao.js';
import {extraCommands, extraCommand, drawWinner, blockedMedia, mediaStatus, MEDIA_TYPES, welcomeText, bannedWordReason, isSilenced, cleanSilenced, sendScheduled, addScheduled, removeScheduled, addBannedWord} from './extras.js';
import {archiveSession} from './sessao.js';
import {createCampaigns} from './campanhas.js';
import {createInteraction, interactionCommand, looksLikeIncompleteAd} from './interacao.js';
import {createStickerLibrary, stickerCommand} from './figurinhas.js';
import {loadKeys, listKeys, saveKeys} from './chaves.js';
import {memberRows, toCsv, toTxt, fileSlug, participantNumber} from './exportar.js';
import {COMMANDS, commandsText, commandsMessages, commandsPart, MEMBER_ALLOWED} from './comandos.js';
import {salesText, hiddenText, adMessage, antiVendaOn} from './divulgacao.js';
import {promoCommand, isPromotion, promoExempt, promoCheck, promoConsume, promoNotice, promoAllowsLink, promoSettings, promoStatus, setPromo, promoReset, promoToday} from './divulgacao.js';
import {t, tag, loadTexts, listTexts, saveTexts, textsBackup, restoreTexts} from './textos.js';
import {startPanel} from './painel/servidor.js';
import {captureLogs} from './painel/registro.js';
import {createIA} from './ia.js';
import {createCalls} from './ligacao.js';
import {renderCard, fetchPhoto, cardAvailable} from './cartao.js';

const VERSION = '27.10';
const waVersion = createVersionSource({log: m => console.log(m)});
const serverErrors = {count: 0}; // códigos 500 seguidos sem conectar
const logs = captureLogs(console, 500);

process.umask(0o077);
// Variáveis em .env (BOT_NUMBER, PAINEL_SENHA, BRAVE_API_KEY…), se o arquivo existir.
try { process.loadEnvFile?.('.env'); } catch (e) { if (e.code !== 'ENOENT') console.error('Falha ao ler .env:', e.message); }
mkdirSync('dados', {recursive: true});
// Erros soltos (comuns na conexão do WhatsApp) não derrubam o bot. Sob o gerenciador, um erro
// grave encerra esta cópia para ela ser reiniciada limpa; sozinho, o bot segue funcionando.
process.on('unhandledRejection', e => console.error('Falha não tratada (continuando):', e?.message || e));
process.on('uncaughtException', e => {
  console.error('Erro inesperado:', e?.stack || e);
  if (process.env.PAINEL_TOKEN) process.exit(1);
});
loadKeys(); // chaves de API cadastradas no painel (KLIPY, Pixabay, Brave)
let db;
try { db = JSON.parse(readFileSync('dados/grupos.json', 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') throw e; db = {}; }
let blacklist;
try { blacklist = JSON.parse(readFileSync('dados/lista-negra.json', 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') throw e; blacklist = []; }
if (!Array.isArray(blacklist) || blacklist.some(item => !Array.isArray(item.ids) || typeof item.reason !== 'string')) throw new Error('Arquivo lista-negra.json inválido; preserve o arquivo e revise antes de iniciar.');
function saveBlacklist() {
  writeFileSync('dados/lista-negra.tmp', JSON.stringify(blacklist, null, 2));
  renameSync('dados/lista-negra.tmp', 'dados/lista-negra.json');
}
function save() {
  writeFileSync('dados/grupos.tmp', JSON.stringify(db, null, 2));
  renameSync('dados/grupos.tmp', 'dados/grupos.json');
}
const logger = pino({level: 'silent'});
const seen = new Map();
const mediaReferences = new Map();
const repeats = new Map();
const floodHistory = new Map();
const groupRules = readFileSync(new URL('./regras.txt', import.meta.url), 'utf8');
const newGroupConfig = () => ({active: false, autoApprove: false, manualApproval: true, approvalVersion: 18, antiLink: true, antiFlood: true, mutedUntil: {}, welcome: true, allowed: [], allowedLinks: [], warnings: {}, rules: groupRules, rulesVersion: 5});
// Contadores e eventos recentes exibidos no painel web (somente em memória).
const stats = {mensagens: 0, apagadas: 0, advertencias: 0, banimentos: 0, startedAt: Date.now()};
const events = [];
function registrar(tipo, group, texto) {
  events.push({at: Date.now(), tipo, group, grupo: db[group]?.subject || '', texto: String(texto).slice(0, 300)});
  if (events.length > 300) events.shift();
}
for (const cfg of Object.values(db)) {
  if (cfg.approvalVersion !== 18) { cfg.manualApproval = cfg.autoApprove !== false; cfg.autoApprove = false; cfg.approvalVersion = 18; }
  cfg.antiFlood ??= true;
  cfg.mutedUntil ??= {};
  if (cfg.rulesVersion !== 5) { cfg.rules = groupRules; cfg.rulesVersion = 5; }
}
save();
// Imagens de boas-vindas ficam no mesmo armazenamento das campanhas.
const campaigns = createCampaigns({extraUsed: () => Object.values(db).map(c => c.welcomeImage).filter(Boolean)});
const interaction = createInteraction();
// Adição de membros em massa (arquivo, lista colada ou /adicionar no grupo).
const addJobs = createAddJobs();
const adminSwaps = createAdminSwaps();
const names = createNames();
const ia = createIA();
// Ligação de voz ao vivo com a IA pelo navegador (link enviado a quem liga para o número).
const calls = createCalls({ia});
// Ações da IA no WhatsApp: texto, "digitando…"/"gravando…", baixar mídia recebida, áudio de voz e cartão de contato.
const iaWa = {
  send: (jid, text, quoted) => sock.sendMessage(jid, {text}, quoted ? {quoted} : undefined),
  typing: jid => sock?.sendPresenceUpdate('composing', jid).catch(() => {}),
  download: m => downloadMediaMessage(m, 'buffer', {}),
  recording: jid => sock?.sendPresenceUpdate('recording', jid).catch(() => {}),
  sendAudio: (jid, audio) => sock.sendMessage(jid, {audio, mimetype: 'audio/ogg; codecs=opus', ptt: true}),
  // Cartão de contato (vCard) da equipe, com botão para chamar no WhatsApp.
  sendContact: (jid, {nome, numero}) => sock.sendMessage(jid, {contacts: {displayName: nome, contacts: [{vcard: ['BEGIN:VCARD', 'VERSION:3.0', `FN:${String(nome).replace(/[\r\n;]/g, ' ')}`, `TEL;type=CELL;type=VOICE;waid=${numero}:+${numero}`, 'END:VCARD'].join('\n')}]}}),
};
const swapContext = () => ({sock: () => sock, online: () => online(), groups: () => fetchGroups(true), botIds: () => aliases({id: sock?.user?.id, lid: sock?.user?.lid}), sleep: ms => new Promise(r => setTimeout(r, ms))});
const addDeps = {
  sock: () => sock, blacklist: () => blacklist, isBotAdmin: meta => botAdminIn(meta), wait: ms => new Promise(r => setTimeout(r, ms)),
  async onFinish(job) {
    const v = addJobs.view(job.group);
    registrar('painel', job.group, `Adição de membros concluída: ${v.counts.ok || 0} de ${v.total}`);
    liveGroups.at = 0;
    if (job.origin !== 'grupo') return;
    let invite = '';
    if (v.counts.privacidade) try { invite = `https://chat.whatsapp.com/${await sock.groupInviteCode(job.group)}`; } catch {}
    await sock.sendMessage(job.group, {text: jobSummary(v, invite)}).catch(() => {});
  },
};
const stickers = createStickerLibrary();
const internetCommand = createInternetHandler({library: stickers});
loadTexts();
let sock, queue = Promise.resolve(), reconnect, approvalTimer, stopping = false;
// Estado da conexão exibido no painel. Cada nova conexão recebe uma geração;
// eventos de conexões antigas são ignorados após um novo vínculo pelo painel.
const panelEnabled = process.env.PAINEL !== 'off';
const link = {connection: 'iniciando', qr: null, code: null, number: '', closeCode: null, message: '', since: Date.now()};
let generation = 0;
let linkNumber = (process.env.BOT_NUMBER || '').replace(/\D/g, '');
let approvalSweepQueued = false, queryGuard;
const nextMaintenance=new Map(), nextEntries=new Map();
function scheduleApprovalSweep() {
  if (approvalSweepQueued || stopping) return;
  approvalSweepQueued = true;
  queue = queue.then(async () => {
    if(queryGuard?.paused()) return;
    const now=Date.now();
    for (const [group, cfg] of Object.entries(db)) {
      if(!cfg.active)continue;
      const maintenance=now>=(nextMaintenance.get(group)||0);
      const entries=entryCheckNeeded(cfg,now,nextEntries.get(group)||0);
      const tasks=[];
      if(maintenance){
        nextMaintenance.set(group,now+60000);
        tasks.push(()=>applySchedule(sock,group,cfg),()=>enforceBlacklist(sock,group,cfg,blacklist));
        tasks.push(async()=>{const post=interaction.weeklyDue(group,cfg);if(post){await sock.sendMessage(group,post);registrar('ranking',group,'Ranking semanal publicado');}});
        tasks.push(async()=>{if(cleanSilenced(cfg,now))save();const sent=await sendScheduled(sock,group,cfg,save,now);if(sent)registrar('agendada',group,`${sent} mensagem(ns) agendada(s) enviada(s)`);});
      }
      if(entries){nextEntries.set(group,now+60000);tasks.push(async()=>{await managePending(sock,group,cfg,blacklist,save);if(cfg.entryEventPending){cfg.entryEventPending=false;save();}});}
      for(const task of tasks){
        if(queryGuard?.paused())return;
        try{await task();}catch(e){if(!e.cooldown)console.error('Falha na gestão do grupo:',e.message);}
      }
    }
  }).finally(() => { approvalSweepQueued = false; });
}

// A mesma operação atende /ban e o banimento automático na terceira advertência.
async function banParticipant(group, id) {
  const results = await sock.groupParticipantsUpdate(group, [id], 'remove');
  if (!results?.some(r => String(r.status) === '200')) throw new Error('WhatsApp não confirmou o banimento; confira as permissões do bot.');
}
async function banAndBlacklist(group, person, reason) {
  await banParticipant(group, person.id);
  stats.banimentos++;
  registrar('banimento', group, `${person.id.split('@')[0]} — ${reason}`);
  addBlacklist(blacklist, person, reason);
  saveBlacklist();
  scheduleApprovalSweep();
}
// Privado: atendimento com IA (ia.js). Mensagens do próprio celular pausam a IA naquele contato.
async function handlePrivate(msg) {
  const chat = msg.key.remoteJid;
  if (!sock?.user || /@(broadcast|newsletter)$/.test(chat)) return;
  const dedup = `${chat}:${msg.key.id}`;
  if (seen.has(dedup)) return;
  seen.set(dedup, true);
  if (seen.size > 5000) seen.delete(seen.keys().next().value);
  const body = normalizeMessageContent(msg.message);
  if (body?.protocolMessage || body?.reactionMessage) return;
  const input = {chat, msg, body, fromMe: !!msg.key.fromMe, pushName: msg.pushName || '', wa: iaWa};
  // Enviada por este número: espera o envio da IA ser registrado antes de decidir se foi uma pessoa da equipe.
  if (input.fromMe) { setTimeout(() => ia.handlePrivate(input).catch(e => console.error('Falha na IA do privado:', e.message)), 4000); return; }
  await ia.handlePrivate(input);
}
async function handle(msg, receivedAt = Date.now()) {
  const group = msg.key.remoteJid;
  if (group && !group.endsWith('@g.us') && msg.message && msg.key.id) return handlePrivate(msg);
  if (!group?.endsWith('@g.us') || !msg.message || !msg.key.id) return;
  const dedup = `${group}:${msg.key.participant}:${msg.key.id}`;
  if (seen.has(dedup)) return;
  seen.set(dedup, true);
  if (seen.size > 5000) seen.delete(seen.keys().next().value);
  const body = normalizeMessageContent(msg.message);
  const buttonInput=approvalInput(body,db[group]);
  const text = buttonInput?.text || body?.conversation || body?.extendedTextMessage?.text || body?.imageMessage?.caption || body?.videoMessage?.caption || body?.documentMessage?.caption || body?.buttonsResponseMessage?.selectedButtonId || body?.buttonsResponseMessage?.selectedDisplayText || body?.templateButtonReplyMessage?.selectedId || body?.templateButtonReplyMessage?.selectedDisplayText || hiddenText(body) || (adMessage(body) ? '[anúncio]' : '');
  const [cmd, ...args] = text.trim().split(/\s+/);
  let command = canonicalCommand(cmd);
  if(args.length && ['a','f'].includes(cmd.toLowerCase()))command='';
  if (!db[group]?.active && !['/ativar', '/menu', '/savegp', '/addvip', '/adicionar'].includes(command)) return;
  // Consulta atual: nunca confia em um cache antigo de administradores.
  const metadata = await sock.groupMetadata(group);
  stats.mensagens++;
  if (db[group] && metadata.subject && db[group].subject !== metadata.subject) { db[group].subject = metadata.subject; save(); }
  const people = metadata.participants;
  const me = participant(people, [sock.user?.id, sock.user?.lid]);
  const sender = msg.key.fromMe ? me : participant(people, [msg.key.participant, msg.key.participantAlt]);
  if (!sender) return; // Identidade desconhecida: nenhuma punição.
  if (!msg.key.fromMe) names.remember(sender, msg.pushName, msg.key.participantAlt);
  const admin = !!sender.admin;
  const botAdmin = !!me?.admin;
  const reply = text => sock.sendMessage(group, {text});
  const activeCfg = db[group];
  // Interação: conta participação para o ranking e responde perguntas cadastradas.
  const contar = () => { if (!msg.key.fromMe && activeCfg?.active) interaction.count(group, sender.id); };
  const responder = async () => {
    if (msg.key.fromMe || !activeCfg?.active || !text) return;
    const answer = interaction.answer(group, activeCfg, text, sender.id);
    if (answer) await sock.sendMessage(group, {text: answer}, {quoted: msg}).catch(e => console.error('Falha na resposta automática:', e.message));
  };
  // IA nos grupos: roda fora da fila (a resposta leva alguns segundos) e só depois da moderação.
  const conversarIA = () => {
    if (msg.key.fromMe || !activeCfg?.active || !text || !ia.groupEnabled(group)) return;
    void ia.handleGroup({group, groupName: metadata.subject || '', sender: sender.id, senderName: msg.pushName || names.get(sender)?.nome || '', text, msg,
      context: body?.extendedTextMessage?.contextInfo || body?.imageMessage?.contextInfo, botIds: [sock.user?.id, sock.user?.lid, me?.id, me?.lid, me?.phoneNumber], wa: iaWa})
      .catch(e => console.error('Falha na IA do grupo:', e.message));
  };
  if (activeCfg?.active && !msg.key.fromMe && !admin && botAdmin && blacklistEntry(blacklist, sender)) {
    await enforceBlacklist(sock, group, activeCfg, blacklist, metadata);
    return;
  }
  if (activeCfg?.active && !msg.key.fromMe && !admin && botAdmin && isSilenced(activeCfg, sender)) {
    await sock.sendMessage(group, {delete: msg.key});
    stats.apagadas++;
    return; // Silenciado por /mutar ou pelo painel.
  }
  const userContent = text || body?.imageMessage || body?.videoMessage || body?.audioMessage || body?.documentMessage || body?.stickerMessage || body?.contactMessage || body?.contactsArrayMessage || body?.locationMessage || body?.pollCreationMessage || body?.pollCreationMessageV3;
  if (activeCfg?.active && activeCfg.antiFlood && !msg.key.fromMe && !admin && botAdmin && userContent) {
    const now = Date.now();
    activeCfg.mutedUntil ??= {};
    if (isMuted(activeCfg.mutedUntil[sender.id], now)) {
      await sock.sendMessage(group, {delete: msg.key});
      return; // Sem novos avisos durante o bloqueio, inclusive para comandos.
    }
    if (activeCfg.mutedUntil[sender.id]) { delete activeCfg.mutedUntil[sender.id]; save(); }
    if (flood(floodHistory, `${group}:${sender.id}`, receivedAt)) {
      await sock.sendMessage(group,{react:{text:'❌',key:msg.key}}).catch(()=>{});
      await sock.sendMessage(group, {delete: msg.key});
      stats.apagadas++;
      registrar('flood', group, `${sender.id.split('@')[0]} silenciado por 10 minutos`);
      activeCfg.mutedUntil[sender.id] = now + 10 * 60 * 1000;
      save();
      floodHistory.delete(`${group}:${sender.id}`);
      await sock.sendMessage(group, {text: floodMessage(sender.id), mentions: [sender.id]}).catch(e => console.error('Falha no aviso de flood:', e.message));
      return;
    }
  }
  // Mídia bloqueada no grupo (imagem, vídeo, figurinha, áudio ou documento) enviada por membro.
  // Parceiros (autorizados a divulgar) podem mandar a mídia bloqueada.
  const blockedKind = activeCfg?.active && !msg.key.fromMe && !admin && botAdmin && !promoExempt(activeCfg, sender) ? blockedMedia(activeCfg, body, text) : null;
  if (blockedKind) {
    await sock.sendMessage(group, {delete: msg.key});
    stats.apagadas++;
    const tipo = MEDIA_TYPES[blockedKind];
    registrar('midia', group, `${sender.id.split('@')[0]} — envio de ${tipo} bloqueado`);
    if (activeCfg.mediaPunish === 'advertir') {
      activeCfg.warnings ??= {};
      const count = activeCfg.warnings[sender.id] = Math.min(3, (activeCfg.warnings[sender.id] || 0) + 1);
      save(); stats.advertencias++;
      await sock.sendMessage(group, {text: t('advertenciaConteudo', {membro: tag(sender.id), contador: count, limite: 3, motivo: `envio de ${tipo} não permitido`}), mentions: [sender.id]}).catch(() => {});
      if (count >= 3 && canBan({admin: true, botAdmin, target: sender, me, owner: metadata.owner})) {
        try { await banAndBlacklist(group, sender, `Três advertências. Última infração: envio de ${tipo}`); await sock.sendMessage(group, {text: removalMessage(sender.id)}).catch(() => {}); }
        catch (e) { console.error('Falha no /ban automático:', e.message); }
      }
    } else if (interaction.cooled(`midia:${group}:${sender.id}`, 60000)) {
      await sock.sendMessage(group, {text: t('midiaBloqueada', {membro: tag(sender.id), tipo}), mentions: [sender.id]}).catch(() => {});
    }
    return;
  }
  if (!text) { contar(); rememberMedia(mediaReferences, msg, normalizeMessageContent); return; }
  const react = emoji => sock.sendMessage(group,{react:{text:emoji,key:msg.key}}).catch(e=>console.error('Falha na reação:',e.message));
  const warnCommand = async (person,reason) => {
    await react('❌');
    if(!activeCfg?.active){await reply(t('somenteAdmins'));return;}
    activeCfg.warnings ??= {};
    const count=activeCfg.warnings[person.id]=Math.min(3,(activeCfg.warnings[person.id]||0)+1);
    save();
    stats.advertencias++;
    registrar('advertencia', group, `${person.id.split('@')[0]} — ${reason} (${count}/3)`);
    await sock.sendMessage(group,{text:t('advertenciaComando',{membro:tag(person.id),contador:count,limite:3,motivo:reason}),mentions:[person.id]});
    if(count>=3 && canBan({admin:true,botAdmin,target:person,me,owner:metadata.owner})){
      try{await banAndBlacklist(group,person,`Três advertências: ${reason}`);}
      catch(e){console.error('Falha ao remover por comando não autorizado:',e.message);return;}
      await sock.sendMessage(group,{text:removalMessage(person.id)}).catch(()=>{});
    }
  };
  if(activeCfg?.active && await handleApproval({text,context:buttonInput?.context || body?.extendedTextMessage?.contextInfo || body?.buttonsResponseMessage?.contextInfo || body?.templateButtonReplyMessage?.contextInfo,group,cfg:activeCfg,admin,sender,sock,blacklist,save,warn:person=>warnCommand(person,'somente administradores podem aprovar ou recusar entradas')})){
    if(admin)await react(buttonInput?.action==='reject' || /^(2|\/recusar|recusar|❌[\uFE0E\uFE0F]? recusar)$/i.test(text.trim())?'❌':'✅');
    return;
  }
  // /comandos (também /ajuda e /help): lista para todos; membros com pausa de 2 min por grupo.
  // Comandos também funcionam digitados no próprio celular do bot (fromMe); as respostas
  // que o bot envia chegam como 'append' e não passam por aqui.
  if(activeCfg?.active && ['/comandos','/ajuda','/help'].includes(command)){
    if(admin || interaction.cooled(`comandos:${group}`,120000)){
      const [first,...rest]=commandsMessages(activeCfg,commandsPart(args[0]));
      await sock.sendMessage(group,{text:first},{quoted:msg});
      for(const text of rest){await new Promise(r=>setTimeout(r,1200));await sock.sendMessage(group,{text});}
    }
    contar();
    return;
  }
  if(activeCfg?.active && await stickerCommand({command,raw:text.trim().slice(cmd.length).trim(),group,admin,sender,sock,msg,body,download:downloadMediaMessage,library:stickers,cooled:interaction.cooled})){
    contar();
    return;
  }
  if(activeCfg?.active && await interactionCommand({command,raw:text.trim().slice(cmd.length).trim(),group,cfg:activeCfg,admin,botAdmin,sender,sock,msg,body,interaction,download:downloadMediaMessage,save,
    blocked:raw=>{const d=linkDecision(activeCfg,sender,raw);return !!(scamReason(raw)||contentReason(raw)||bannedWordReason(activeCfg,raw)||(d.blocked&&!promoAllowsLink(activeCfg,d)));}})){
    contar();
    return;
  }
  if(activeCfg?.active && await promoCommand({command,args,group,cfg:activeCfg,admin,people,sender,context:body?.extendedTextMessage?.contextInfo,sock,msg,save,cooled:interaction.cooled})){
    contar();
    return;
  }
  const knownCommands=[...extraCommands,'/enquete','/salvarfig','/abrir','/fechar','/promover','/rebaixar','/adicionar','/menu','/savegp','/addvip','/ativar','/desativar','/antilink','/flood','/boasvindas','/autorizar','/revogar','/cotalinks','/avisos','/zerar','/regras','/ban','/entrada','/aprovar-pessoas','/listanegra','/horario','/status','/revelar','/deletar','/addparceiro','/rmparceiro','/aprovar','/recusar','/divulgacao','/ia'];
  if(activeCfg?.active && internetIntent(text) &&
     (admin || (!scamReason(text) && !linkDecision(activeCfg,sender,text).blocked && !contentReason(text)))) {
    // Executa fora da fila de moderação: buscas não atrasam entradas nem punições.
    void internetCommand({text,group,sender,sock,msg}).catch(e=>console.error('Falha na busca:',e.message));
    return;
  }
  // /regras liberado para membros (somente leitura), com pausa de 2 min por grupo.
  if(command && !admin && activeCfg?.active && MEMBER_ALLOWED.includes(command)){
    if(command==='/regras' && interaction.cooled(`regras:${group}`,120000))await sock.sendMessage(group,{text:activeCfg.rules},{quoted:msg});
    contar();
    return;
  }
  if(command && !admin){
    if(knownCommands.includes(command)){await warnCommand(sender,'somente administradores podem usar os comandos do Megatron');return;}
    command='';
  }
  if(command==='/adicionar' && !activeCfg?.active)return reply('O bot está pausado neste grupo. Envie /ativar e depois repita /adicionar número.');
  if(admin && knownCommands.includes(command) && command!=='/adicionar')await react('✅');
  // /ia on | off | status: liga a conversa com IA neste grupo (somente administradores).
  if(admin && activeCfg?.active && command==='/ia'){
    const op=(args[0]||'status').toLowerCase();
    if(op==='on'||op==='off'){ia.setGroup(group,op==='on');}
    const st=ia.groupStatus(group);
    await reply(st.ligada
      ? `🤖 IA ligada neste grupo. Para conversar, marque o bot, responda a uma mensagem dele ou comece com "${st.nome}".${st.chave?'':'\n⚠️ Falta cadastrar a chave da IA no painel (aba IA e atendimento).'}`
      : `🤖 IA desligada neste grupo.${op==='off'?'':' Use /ia on para ligar.'}`);
    return;
  }
  if (command === '/menu') return showMenu({args, admin, sender, group, sock});
  if (['/savegp', '/addvip'].includes(command)) {
    if (!admin) return;
    if (args.length) return reply(`Use ${command} sem argumentos neste grupo.`);
    db[group] ??= newGroupConfig();
    if (command === '/savegp') {
      db[group].savedGroup = true;
      db[group].savedAt ??= Date.now();
      save();
      return reply('✅ *Grupo Vinculado com Sucesso!*\n\nEste grupo e suas configurações foram salvos no Megatron e serão mantidos ao reiniciar.');
    }
    db[group].vip = true;
    save();
    return reply('✅ Grupo marcado como VIP. A marcação foi salva. Os comandos administrativos continuam exclusivos dos administradores.');
  }
  if (command === '/ativar') {
    if (!admin) return;
    if (!botAdmin) return reply('Promova o número do bot a administrador antes de ativar.');
    db[group] ??= newGroupConfig();
    db[group].active = true; save();
    scheduleApprovalSweep();
    return reply(t('ativado'));
  }
  const cfg = db[group];
  if (!cfg?.active) return;
  if(await addFromChat({command,args,body,msg,group,admin,botAdmin,cfg,people,sock,jobs:addJobs,deps:addDeps,download:downloadMediaMessage}))return;
  if(await groupCommand({command,args,context:body?.extendedTextMessage?.contextInfo,group,cfg,admin,botAdmin,people,me,owner:metadata.owner,sock,save,blacklist,react}))return;
  if (await messageCommand({command, msg, body, group, sender, me, people, admin, botAdmin, sock, store: mediaReferences, normalize: normalizeMessageContent, download: downloadMediaMessage})) return;
  if (await partnerCommand({command, raw: text.trim().slice(cmd.length).trim(), context: body?.extendedTextMessage?.contextInfo, people, cfg, admin, group, sock, save})) return;
  if (await extraCommand({command, args, raw: text.trim().slice(cmd.length).trim(), context: body?.extendedTextMessage?.contextInfo, group, cfg, admin, botAdmin, people, me, owner: metadata.owner, sock, save, sender})) return;
  if (command === '/status') return reply(`🤖 Ativo\nGrupo salvo: ${cfg.savedGroup ? 'sim' : 'não'}\nVIP: ${cfg.vip ? 'sim' : 'não'}\nAntilink: ${cfg.antiLink ? 'ligado (modo 3)' : 'desligado'}\nAntiflood: ${cfg.antiFlood ? 'ligado' : 'desligado'} (5 msgs/5s; 10 min)\nBoas-vindas: ${cfg.welcome ? 'ligado' : 'desligado'}\nEntrada: admins + decisão automática após 1 minuto: ${cfg.manualApproval ? 'ligada' : 'desligada'}\nBot administrador: ${botAdmin ? 'sim' : 'não'}\nLinks autorizados: ${(cfg.allowedLinks || []).join(', ') || 'nenhum'}\nLimite: 3 advertências\nLista negra compartilhada: ${blacklist.length} registro(s)\nHorário: ${cfg.schedule ? `${cfg.schedule.open} → ${cfg.schedule.close} (Brasília)` : 'desligado'}\nBoas-vindas personalizadas: ${cfg.welcomeMessage ? 'sim' : 'não'}\nPalavras proibidas: ${(cfg.bannedWords || []).length}\nMensagens agendadas: ${(cfg.scheduledMessages || []).length}\nMídias bloqueadas: ${mediaStatus(cfg)}\nLimite de divulgação: ${promoStatus(cfg)}`);
  if (command === '/regras' && !args.length) return reply(cfg.rules);
  const adminCommands = ['/desativar', '/antilink', '/flood', '/boasvindas', '/autorizar', '/revogar', '/cotalinks', '/avisos', '/zerar', '/regras', '/ban', '/entrada', '/aprovar-pessoas', '/listanegra', '/horario'];
  if (adminCommands.includes(command) && admin) {
    if (command === '/desativar') { cfg.active = false; save(); return reply(t('pausado')); }
    if (command === '/horario') {
      if (!args.length) return reply(cfg.schedule ? `🕒 Todos os dias: abrir ${cfg.schedule.open}, fechar ${cfg.schedule.close}. Horário de Brasília.` : 'Horário automático desligado. Use /horario 06:00 23:59.');
      if (args.length === 1 && args[0] === 'off') { delete cfg.schedule; delete cfg.scheduleOverride; save(); return reply('Horário automático desligado. A configuração atual de envio do grupo foi mantida.'); }
      const schedule = args.length === 2 ? parseSchedule(args[0], args[1]) : null;
      if (!schedule) return reply('Use /horario HH:MM HH:MM — primeiro abrir, depois fechar. Horários diferentes, entre 00:00 e 23:59.');
      if (!botAdmin) return reply('O bot precisa ser administrador para abrir e fechar o grupo.');
      cfg.schedule = schedule; delete cfg.scheduleOverride; save();
      await reply(`• Horário configurado para todos os dias:\nAbrir: ${schedule.open}\nFechar: ${schedule.close}\nHorário de Brasília.`);
      try { await applySchedule(sock, group, cfg); }
      catch (e) { await reply(`Horário salvo, mas a alteração atual falhou: ${e.message}`); }
      return;
    }
    if (command === '/listanegra') {
      const action = args[0];
      if (!action || action === 'listar') {
        if (!blacklist.length) return reply('Lista negra vazia.');
        const lines = blacklist.slice(0, 30).map((item, i) => `${i + 1}. ${item.ids.find(id => id.endsWith('@s.whatsapp.net'))?.split('@')[0] || 'ID ' + item.ids[0].split('@')[0]} — ${item.reason}`);
        return reply(`🚫 Lista negra compartilhada (${blacklist.length}):\n${lines.join('\n')}${blacklist.length > 30 ? '\nExibindo os primeiros 30 registros.' : ''}`);
      }
      if (!['add', 'del'].includes(action)) return reply('Use /listanegra add @pessoa motivo, /listanegra del NÚMERO ou /listanegra listar.');
      const context = body?.extendedTextMessage?.contextInfo;
      let target = participant(people, [context?.mentionedJid?.[0], context?.participant]);
      let reasonStart = context?.participant && !context?.mentionedJid?.length ? 1 : 2;
      if (!target && /^\d+@lid$/.test(args[1] || '') && action === 'del') {
        target = {id: args[1]}; reasonStart = 2;
      }
      if (!target && /^\d{10,15}$/.test(args[1] || '')) {
        const numberId = `${args[1]}@s.whatsapp.net`;
        target = participant(people, [numberId]) || {id: numberId};
        reasonStart = 2;
      }
      if (!target) return reply('Marque a pessoa, responda à mensagem dela ou informe o número completo com país e DDD, só dígitos.');
      if (action === 'del') {
        const before = blacklist.length;
        removeBlacklist(blacklist, target); saveBlacklist();
        return reply(before === blacklist.length ? 'Participante não encontrado na lista negra.' : '✅ Participante retirado da lista negra. Não é readicionado automaticamente aos grupos.');
      }
      if (!canBan({admin, botAdmin: true, target, me, owner: metadata.owner})) return reply('Não incluo administradores, dono do grupo ou o bot na lista negra.');
      const reason = args.slice(reasonStart).join(' ').trim();
      if (!reason) return reply('Informe o motivo. Exemplo: /listanegra add @pessoa links não autorizados.');
      addBlacklist(blacklist, target, reason); saveBlacklist();
      await reply(`🚫 Participante incluído na lista negra compartilhada.\nMotivo: ${reason.slice(0, 300)}`);
      scheduleApprovalSweep();
      return;
    }
    if (command === '/regras') { cfg.rules = args.join(' ').slice(0, 3000); save(); return reply('Regras atualizadas.'); }
    if (command === '/antilink' && args.length === 1 && args[0] === '3') {
      if (!botAdmin) return reply('O bot precisa ser administrador para apagar mensagens e remover participantes.');
      cfg.antiLink = true;
      save();
      return reply('• antilink ativado no modo 3 (Apaga + Adverte — 3 avisos = Ban)!');
    }
    if (['/entrada','/aprovar-pessoas'].includes(command)) {
      const numeric=command==='/aprovar-pessoas';
      const valid=numeric?['1','0']:['on','manual','off'];
      if(args.length!==1 || !valid.includes(args[0]))return reply(numeric?'Use Aprovar-pessoas 1 para ligar ou Aprovar-pessoas 0 para desligar.':'Use /entrada on ou /entrada off.');
      const enabled=numeric?args[0]==='1':args[0]!=='off';
      if(enabled && !botAdmin)return reply('O Megatron precisa ser administrador para ligar a aprovação de entradas.');
      cfg.manualApproval=enabled;cfg.autoApprove=false;cfg.approvalVersion=18;save();
      return reply(enabled
        ? '🚦 Sistema de Aprovação de Entrada ✅ *LIGADO* com sucesso.\n\n⚠️ *Importante:* Ative "Aprovar novos participantes" nas configurações do grupo do WhatsApp e mantenha o bot como administrador.\n\nQuando alguém pedir entrada, o bot enviará um aviso no grupo. Um administrador deve responder a esse aviso com *1 para aprovar* ou *2 para recusar*.\n\n⏳ Sem decisão em 1 minuto, o Megatron aprova quem estiver fora da lista negra. A checagem ocorre somente quando há solicitação conhecida.'
        : '🚦 Sistema de Aprovação de Entrada ❌ *DESLIGADO*. Avisos e aprovação automática após 1 minuto foram desativados.');
    }
    if (['/antilink', '/flood', '/boasvindas'].includes(command)) {
      if (!['on', 'off'].includes(args[0])) return reply(command === '/antilink' ? 'Use /antilink on, /antilink off ou /antilink 3.' : `Use ${command} on ou ${command} off.`);
      cfg[command === '/antilink' ? 'antiLink' : command === '/flood' ? 'antiFlood' : command === '/entrada' ? 'autoApprove' : 'welcome'] = args[0] === 'on';
      if (command === '/flood' && !cfg.antiFlood) {
        cfg.mutedUntil = {};
        for (const key of floodHistory.keys()) if (key.startsWith(`${group}:`)) floodHistory.delete(key);
      }
      save();
      return reply('Configuração atualizada.');
    }
    if (['/autorizar', '/revogar', '/cotalinks'].includes(command)) {
      const ctx = body?.extendedTextMessage?.contextInfo;
      const target = participant(people, [ctx?.mentionedJid?.[0], ctx?.participant]);
      const explicitPerson = !!ctx?.mentionedJid?.length || args.some(a => /^@?\d{10,15}$/.test(a));
      const typedLink = /(?:https?:\/\/|www\.)/i.test(args.join(' '));
      // Sem URL explícita, menção/número ou resposta com quantidade seleciona a pessoa.
      const personMode = command === '/cotalinks' || explicitPerson ||
        (target && !typedLink && (args.length > 0 || command === '/revogar'));
      if (personMode) {
        const number = args.find(a => /^@?\d{10,15}$/.test(a));
        const person = target || (number ? participant(people, [`${number.replace(/^@/, '')}@s.whatsapp.net`]) : null);
        if (!person) return reply('Marque um participante do grupo ou responda à mensagem dele.');
        if (command === '/cotalinks') {
          const p = permissionFor(cfg, person);
          if (!p || (!p.unlimited && !p.limit)) return reply('Essa pessoa não possui cota diária de links.');
          return reply(`📊 Cota diária: ${p.day === dailyDate() ? p.used : 0}/${p.unlimited ? 'ilimitado' : p.limit} mensagens com links. Reinicia à meia-noite de Brasília.`);
        }
        if (command === '/revogar') {
          const p = permissionFor(cfg, person);
          if (p) { p.limit = 0; p.unlimited = false; } // Preserva consumo para eventual reautorização no mesmo dia.
          save(); return reply('🚫 Autorização diária de links retirada.');
        }
        const limitArgs = args.filter(a => !a.startsWith('@') && a !== number);
        const limit = limitArgs.length === 1 ? positiveLimit(limitArgs[0]) : null;
        if (!limit) return reply('Use /autorizado @pessoa 1, 2, 3 ou outro inteiro positivo; ou responda à pessoa com /autorizado 2.');
        setPermission(cfg, person, limit); save();
        return sock.sendMessage(group, {text: t('parceiro', {membro: tag(person.id), cota: `até *${limit} link(s) por dia*`}), mentions: [person.id]});
      }

      const quoted = normalizeMessageContent(body?.extendedTextMessage?.contextInfo?.quotedMessage);
      const quotedText = quoted?.conversation || quoted?.extendedTextMessage?.text || quoted?.imageMessage?.caption || quoted?.videoMessage?.caption || quoted?.documentMessage?.caption || '';
      const link = authorizationLink(args.join(' '), quotedText);
      if (!link) return reply('Envie /autorizado seguido de um único link ou responda à mensagem com /autorizado.');
      cfg.allowedLinks = (cfg.allowedLinks || []).filter(v => v !== link);
      if (command === '/autorizar') cfg.allowedLinks.push(link);
      save(); return reply(command === '/autorizar' ? `✅ Link autorizado: ${link}` : `🚫 Autorização retirada: ${link}`);
    }
    const context = body?.extendedTextMessage?.contextInfo;
    const target = participant(people, [context?.mentionedJid?.[0], context?.participant]);
    if (!target) return reply('Marque a pessoa com @ ou responda a uma mensagem dela.');
    if (command === '/ban') {
      if (!botAdmin) return reply('O bot precisa ser administrador para remover participantes.');
      if (!canBan({admin, botAdmin, target, me, owner: metadata.owner})) return reply('Não removo administradores, o dono do grupo ou a própria conta do bot.');
      try { await banAndBlacklist(group, target, 'Removido pelo administrador com /ban'); }
      catch (e) { return reply(`Falha no /ban: ${e.message}`); }
      return sock.sendMessage(group, {text: removalMessage(target.id)});
    }
    if (command === '/zerar') { delete cfg.warnings[target.id]; save(); return reply('Advertências zeradas.'); }
    return reply(`Advertências: ${cfg.warnings[target.id] || 0}/3`);
  }
  // Mensagens do próprio bot são ignoradas para evitar ciclos de resposta.
  if (msg.key.fromMe || admin || !botAdmin) {
    if (msg.key.fromMe || admin) rememberMedia(mediaReferences, msg, normalizeMessageContent);
    contar();
    if (!admin) await responder();
    conversarIA();
    return;
  }
  const scam = scamReason(text);
  if (scam) {
    await react('❌');
    await sock.sendMessage(group, {delete: msg.key});
    stats.apagadas++;
    try {
      await banAndBlacklist(group, sender, scam);
    } catch (e) { console.error('Falha no /ban automático:', e.message); return; }
    await sock.sendMessage(group, {text: removalMessage(sender.id)}).catch(e => console.error('Falha no aviso de remoção:', e.message));
    return;
  }
  // Depois de apagar divulgação não autorizada: lembra no grupo como divulgar (1 vez a cada 5 min por grupo).
  const avisoParceria = async () => {
    const aviso = t('divulgacaoParceria');
    if (aviso.trim() && aviso.trim() !== '-' && interaction.cooled(`parceria-aviso:${group}`, 5 * 60000))
      await sock.sendMessage(group, {text: aviso}).catch(e => console.error('Falha no aviso de parceria:', e.message));
  };
  let decision = linkDecision(cfg, sender, text);
  // "Liberar links" do limite de divulgação: o link conta como divulgação em vez de ser apagado pelo antilink.
  if (promoAllowsLink(cfg, decision)) decision = {blocked: false};
  const blockedLink = decision.blocked;
  // Venda em texto (sem link) ou anúncio de catálogo/botões de quem não é parceiro. Com o limite de
  // divulgação por pessoa ligado, quem decide é o limite (mais abaixo).
  const vendaSemParceria = antiVendaOn(cfg) && !promoSettings(cfg).limit && !promoExempt(cfg, sender) && (adMessage(body) || salesText(text));
  const reason = blockedLink
    ? (decision.exceeded ? `Limite diário de links excedido (${decision.used}/${decision.permission.limit})` : 'Regra de links: link não autorizado')
    : contentReason(text) || bannedWordReason(cfg, text) || (repeated(repeats, `${group}:${sender.id}`, text, Date.now()) ? 'Regra 4: mensagem repetida três vezes em 60 segundos' : '')
      || (vendaSemParceria ? (adMessage(body) ? 'Divulgação sem parceria (anúncio, catálogo ou convite)' : 'Divulgação sem parceria (mensagem de venda)') : '');
  // Limite de divulgação por pessoa (/divulgacao): links e mensagens de venda contam.
  if (!reason && isPromotion(cfg, text) && !promoExempt(cfg, sender)) {
    const check = promoCheck(cfg, sender);
    if (!check.ok) {
      await react('❌');
      await sock.sendMessage(group, {delete: msg.key});
      stats.apagadas++;
      registrar('divulgacao', group, `${sender.id.split('@')[0]} — divulgação acima do limite (${check.used}/${check.limit} hoje)`);
      if (promoSettings(cfg).punish === 'advertir') {
        const count = cfg.warnings[sender.id] = Math.min(3, (cfg.warnings[sender.id] || 0) + 1);
        save(); stats.advertencias++;
        await sock.sendMessage(group, {text: t('advertenciaConteudo', {membro: tag(sender.id), contador: count, limite: 3, motivo: `limite de ${check.limit} divulgação(ões) por dia`}), mentions: [sender.id]}).catch(() => {});
        if (count >= 3 && canBan({admin: true, botAdmin, target: sender, me, owner: metadata.owner})) {
          try { await banAndBlacklist(group, sender, 'Três advertências. Última infração: divulgação acima do limite'); await sock.sendMessage(group, {text: removalMessage(sender.id)}).catch(() => {}); }
          catch (e) { console.error('Falha no /ban automático:', e.message); }
        }
      } else if (interaction.cooled(`divulgacao-aviso:${group}:${sender.id}`, 60000)) {
        await sock.sendMessage(group, {text: promoNotice(check, tag(sender.id)), mentions: [sender.id]}).catch(() => {});
      }
      return;
    }
    if (promoConsume(cfg, sender)) save();
  }
  if (!reason) {
    contar();
    await responder();
    conversarIA();
    // Dica gentil para "vendo…" sem preço (uma por pessoa por dia).
    if (cfg.adTips && cfg.ads !== false && looksLikeIncompleteAd(text) && interaction.tipDue(group, sender.id)) {
      await sock.sendMessage(group, {text: t('dicaAnuncio', {membro: tag(sender.id)}), mentions: [sender.id]}, {quoted: msg}).catch(() => {});
    }
    if (consumeLink(decision)) save();
    const partnership=permissionFor(cfg,sender);
    if(links(text).length && partnership && (partnership.unlimited || partnership.limit>0))await react('✅');
    rememberMedia(mediaReferences,msg,normalizeMessageContent);
    return;
  }
  // Só contabiliza uma infração depois que a exclusão foi aceita.
  await react('❌');
  await sock.sendMessage(group, {delete: msg.key});
  const count = cfg.warnings[sender.id] = Math.min(3, (cfg.warnings[sender.id] || 0) + 1);
  save();
  stats.apagadas++; stats.advertencias++;
  registrar('advertencia', group, `${sender.id.split('@')[0]} — ${reason} (${count}/3)`);
  await sock.sendMessage(group, {text: warningMessage(sender.id, count, blockedLink && !decision.exceeded, reason), mentions: [sender.id]}).catch(e => console.error('Falha no aviso:', e.message));
  if ((blockedLink && !decision.exceeded) || vendaSemParceria) await avisoParceria();
  if (count >= 3) {
    try {
      await banAndBlacklist(group, sender, `Três advertências de moderação. Última infração: ${reason}`);
    } catch (e) { console.error('Falha no /ban automático:', e.message); return; }
    await sock.sendMessage(group, {text: removalMessage(sender.id)}).catch(e => console.error('Falha no aviso de remoção:', e.message));
  }
}
async function connect() {
  const gen = ++generation;
  const {state, saveCreds} = await useMultiFileAuthState('sessao');
  if (gen !== generation) return;
  let number;
  // Vínculo por QR preenche creds.me sem marcar registered; ambos indicam sessão vinculada.
  const linked = !!(state.creds.registered || state.creds.me);
  if (!linked) {
    number = linkNumber;
    if (!number && process.stdin.isTTY && !process.env.SEM_PERGUNTA) {
      const rl = createInterface({input: process.stdin, output: process.stdout});
      number = (await rl.question('Número do BOT com país e DDD, só dígitos (Enter para QR): ')).trim();
      rl.close();
      if (gen !== generation) return;
    }
    if (number && !/^\d{10,15}$/.test(number)) {
      console.error('Número inválido para vínculo. Exemplo: 5517999999999. Usando QR code.');
      number = '';
    }
    if (panelEnabled) console.log(number ? 'Aguardando código de vínculo. Ele aparece aqui e no painel web.' : 'Sessão não vinculada: escaneie o QR no painel web (ou aqui no terminal).');
  }
  Object.assign(link, {connection: linked ? 'conectando' : 'aguardando-vinculo', qr: null, code: null, number: number || '', message: '', since: Date.now()});
  const version = await waVersion.get();
  if (gen !== generation) return;
  sock = makeWASocket({...(version && {version}), auth: state, logger, browser: Browsers.ubuntu('Chrome'), markOnlineOnConnect: false, syncFullHistory: false, shouldSyncHistoryMessage: () => false, connectTimeoutMs:60000, defaultQueryTimeoutMs:30000, keepAliveIntervalMs:10000, cachedGroupMetadata: async id=>queryGuard?.cached(id)});
  queryGuard=protectQueries(sock,{onLimit:delay=>console.log(`WhatsApp limitou as consultas. Pausa automática de ${Math.ceil(delay/60000)} minuto(s).`)});
  sock.sendApprovalNotice=(group,payload)=>sendApprovalNotice(sock,group,payload,generateWAMessageFromContent);
  sock.ev.on('groups.update',events=>{for(const event of events)queryGuard.invalidate(event.id);});
  const connectionSocket=sock;
  const current = () => gen === generation;
  const lifecycle=connectionLifecycle({
    socket:connectionSocket,state,number,saveCreds,reasons:DisconnectReason,streak:serverErrors,
    stopping:()=>stopping || !current(),
    onQR:value=>{link.qr=value;link.connection='aguardando-vinculo';if(process.stdout.isTTY||!panelEnabled)qr.generate(value,{small:true});},
    onCode:code=>{link.code=code;link.connection='aguardando-vinculo';console.log('Código para vincular no WhatsApp:',code);},
    onOpen:()=>{
        Object.assign(link,{connection:'conectado',qr:null,code:null,closeCode:null,message:'',since:Date.now()});
        console.log(`MEGATRON V${VERSION} — LISTA NEGRA + HORÁRIOS + COTAS + MENSAGENS + VIP + MENUS + PARCERIAS + APROVAÇÃO + FIGURINHAS + AGENDAMENTOS + PAINEL WEB — CONECTADO`);
        console.log('Avisos sem regras. Flood: 5 mensagens em 5s, bloqueio por 10 minutos.');
        clearInterval(approvalTimer);
        scheduleApprovalSweep();
        approvalTimer = setInterval(scheduleApprovalSweep, 10000);
    },
    onClosed:()=>{clearInterval(approvalTimer);link.connection='desconectado';},
    onStop:()=>{
      clearTimeout(reconnect);clearInterval(approvalTimer);
      connectionSocket.ev.removeAllListeners('creds.update');
      connectionSocket.end(new Error('A conexão precisa de intervenção do usuário'));
      Object.assign(link,{connection:'parado',qr:null,code:null,message:link.closeCode===403?'O WhatsApp recusou este número (código 403): ele pode estar bloqueado ou restrito. Confira no celular e use "Novo vínculo por QR".':'Sessão encerrada ou substituída. Gere um novo vínculo pelo painel ou com npm run reconectar.'});
      // Com o painel ativo, o processo continua no ar para permitir um novo vínculo.
      if(!panelEnabled){stopping=true;process.exitCode=1;}
    },
    onReconnect:()=>{
      connectionSocket.ev.removeAllListeners('creds.update');
      link.connection='reconectando';
      clearTimeout(reconnect);reconnect=setTimeout(()=>connect().catch(fatal),5000);
    },
    log:message=>{console.log(message);const code=/Código: (\d+)/.exec(message);if(code){link.closeCode=Number(code[1]);if(link.closeCode===405)waVersion.invalidate();}}
  });
  connectionSocket.ev.on('creds.update',lifecycle.save);
  connectionSocket.ev.on('connection.update',update=>{
    void lifecycle.update(update).catch(e=>console.error('Falha ao tratar a conexão:',e.message));
  });
  sock.ev.on('messages.upsert', ({messages, type}) => {
    // Mensagens enviadas do celular do bot no privado podem chegar como 'append': servem para a IA
    // saber que uma pessoa da equipe assumiu a conversa (só as recentes, nunca histórico).
    if (type === 'append') {
      for (const msg of messages) {
        const ts = Number(msg.messageTimestamp || 0) * 1000;
        if (msg.key?.fromMe && msg.message && !msg.key.remoteJid?.endsWith('@g.us') && Date.now() - ts < 120000 && !ia.isOwnMessage(msg.key.id))
          void handlePrivate(msg).catch(e => console.error('Falha na IA do privado:', e.message));
      }
      return;
    }
    if (type !== 'notify') return; // Ignora histórico sincronizado.
    const receivedAt = Date.now();
    for (const msg of messages) queue = queue.then(() => queryGuard?.paused() ? undefined : handle(msg, receivedAt)).catch(e => console.error('Falha ao processar mensagem:', e.message));
  });
  sock.ev.on('call', list => {
    for (const call of list || []) void calls.onCall(call, {send: (jid, text) => iaWa.send(jid, text), reject: (id, from) => sock.rejectCall(id, from)}).catch(e => console.error('Falha ao tratar ligação:', e.message));
  });
  sock.ev.on('group.join-request', event => {
    const cfg=db[event.id];
    if(!cfg?.active)return;
    cfg.entryEventPending=true;save();
    queue = queue.then(async () => {if(queryGuard?.paused())return; nextEntries.set(event.id,Date.now()+60000); await managePending(sock,event.id,cfg,blacklist,save); cfg.entryEventPending=false;save();}).catch(e => console.error('Falha ao aprovar solicitação:', e.message));
  });
  sock.ev.on('group-participants.update', event => {
    queryGuard.invalidate(event.id);
    queue = queue.then(async () => {
      if (event.action !== 'add' || !db[event.id]?.active) return;
      const removed = await enforceBlacklist(sock, event.id, db[event.id], blacklist);
      const members = event.participants.map(p => typeof p === 'string' ? p : p.id).filter(id => id && !removed.includes(id));
      if (!db[event.id]?.welcome) return;
      if (!members.length) return;
      const cfgW = db[event.id];
      const welcome = welcomeText(cfgW, members, cfgW.subject) + (cfgW.welcomeIntro ? '\n\n' + t('convitePresentacao') : '');
      // Cartão com a foto de quem entrou (gerado aqui, sem IA): até 3 pessoas por vez, um cartão para cada.
      if (cfgW.welcomeCard !== false && cardAvailable() && members.length <= 3) {
        const meta = await sock.groupMetadata(event.id).catch(() => null);
        const total = meta?.participants?.length || 0;
        for (const [i, id] of members.entries()) {
          const raw = event.participants.find(p => (typeof p === 'string' ? p : p.id) === id);
          const person = participant(meta?.participants || [], [id, raw?.phoneNumber]) || {id, ...(typeof raw === 'object' ? raw : {})};
          const phoneJid = [person.phoneNumber, raw?.phoneNumber, id].find(j => typeof j === 'string' && j.endsWith('@s.whatsapp.net'));
          const url = await Promise.race([sock.profilePictureUrl(phoneJid || id, 'image'), delay(6000).then(() => null)]).catch(() => null);
          let card = null;
          try { card = renderCard({photo: await fetchPhoto(url), nome: names.get(person)?.nome || '', numero: phoneJid ? phoneJid.split('@')[0] : '', grupo: meta?.subject || cfgW.subject, posicao: total ? total - members.length + i + 1 : 0}); }
          catch (e) { console.error('Falha no cartão de boas-vindas:', e.message); }
          const caption = welcomeText(cfgW, [id], cfgW.subject) + (cfgW.welcomeIntro ? '\n\n' + t('convitePresentacao') : '');
          await sock.sendMessage(event.id, card ? {image: card, caption, mentions: [id]} : {text: caption, mentions: [id]});
        }
        return;
      }
      const image = cfgW.welcomeImage && campaigns.mediaExists(cfgW.welcomeImage) ? campaigns.mediaFile(cfgW.welcomeImage) : null;
      await sock.sendMessage(event.id, image ? {image: {url: image}, caption: welcome, mentions: members} : {text: welcome, mentions: members});
    }).catch(e => console.error('Falha nas boas-vindas:', e.message));
  });
}
function fatal(e) { console.error(e.message); link.connection = 'erro'; link.message = e.message; if (!panelEnabled) process.exitCode = 1; }
// Novo vínculo pelo painel: encerra a conexão atual e, se pedido, arquiva a sessão.
async function relink({number = '', fresh = true} = {}) {
  number = String(number || '').replace(/\D/g, '');
  if (number && !/^\d{10,15}$/.test(number)) throw Object.assign(new Error('Número inválido. Use país + DDD + número, só dígitos.'), {status: 400});
  const old = sock;
  serverErrors.count = 0;
  generation++;
  clearTimeout(reconnect); clearInterval(approvalTimer);
  Object.assign(link, {connection: 'reiniciando', qr: null, code: null, message: ''});
  if (old) {
    old.ev.removeAllListeners('creds.update');
    if (fresh && old.user) await Promise.race([old.logout('Novo vínculo pelo painel'), new Promise(r => setTimeout(r, 5000))]).catch(() => {});
    try { old.end(new Error('Reinício solicitado pelo painel')); } catch {}
  }
  if (fresh) {
    // Só guarda backup de uma sessão que chegou a ser vinculada; as demais são descartadas.
    let registered = false;
    try { const creds = JSON.parse(readFileSync('sessao/creds.json', 'utf8')); registered = !!(creds.registered || creds.me); } catch {}
    if (registered) {
      const backup = await archiveSession('sessao');
      if (backup) console.log('Sessão antiga preservada em:', backup);
    } else rmSync('sessao', {recursive: true, force: true});
  }
  linkNumber = number;
  stopping = false;
  await connect();
}

// ===== Painel web: operações expostas ao servidor HTTP (painel/servidor.js) =====
let liveGroups = {at: 0, data: {}};
const online = () => link.connection === 'conectado' && !!sock?.user;
function requireOnline() {
  if (!online()) throw Object.assign(new Error('O bot não está conectado ao WhatsApp.'), {status: 409});
  if (queryGuard?.paused()) throw Object.assign(new Error('Consultas pausadas pelo limite do WhatsApp. Tente em alguns minutos.'), {status: 429});
}
async function fetchGroups(force = false) {
  if (!online() || queryGuard?.paused()) return liveGroups.data;
  if (!force && Date.now() - liveGroups.at < 60000) return liveGroups.data;
  try { liveGroups = {at: Date.now(), data: await sock.groupFetchAllParticipating()}; }
  catch (e) { console.error('Falha ao listar grupos:', e.message); }
  return liveGroups.data;
}
function botAdminIn(meta) {
  return !!participant(meta?.participants || [], [sock?.user?.id, sock?.user?.lid])?.admin;
}
function knownGroup(id) {
  if (typeof id !== 'string' || !/^[\d-]+@g\.us$/.test(id)) throw Object.assign(new Error('Grupo inválido.'), {status: 400});
  return id;
}
function groupView(id, cfg, meta) {
  return {
    id, subject: meta?.subject || cfg?.subject || id.split('@')[0], saved: !!cfg, active: !!cfg?.active,
    participants: meta?.participants?.length ?? null, botAdmin: meta ? botAdminIn(meta) : null, closed: meta ? !!meta.announce : null,
    vip: !!cfg?.vip, savedGroup: !!cfg?.savedGroup, antiLink: !!cfg?.antiLink, antiFlood: !!cfg?.antiFlood, welcome: !!cfg?.welcome,
    manualApproval: !!cfg?.manualApproval, schedule: cfg?.schedule || null,
    warnings: Object.values(cfg?.warnings || {}).filter(Boolean).length,
    partners: (cfg?.linkPermissions || []).filter(p => p.unlimited || p.limit > 0).length,
    scheduled: (cfg?.scheduledMessages || []).length,
    autoReply: cfg?.autoReply !== false, weeklyRanking: !!cfg?.weeklyRanking, ads: cfg?.ads !== false, adTips: !!cfg?.adTips,
    welcomeIntro: !!cfg?.welcomeIntro, welcomeCard: cfg?.welcomeCard !== false, antiVenda: antiVendaOn(cfg), rankingCommand: cfg?.rankingCommand !== false, welcomeImage: cfg?.welcomeImage || null,
    blockMedia: Object.fromEntries(Object.keys(MEDIA_TYPES).map(k => [k, !!cfg?.blockMedia?.[k]])), mediaPunish: cfg?.mediaPunish === 'advertir' ? 'advertir' : 'apagar',
    promo: promoSettings(cfg),
  };
}
const delay = ms => new Promise(r => setTimeout(r, ms));
// Grupos conhecidos (do WhatsApp e salvos) para as campanhas.
async function knownGroups() {
  const live = await fetchGroups();
  const hasLive = Object.keys(live).length > 0;
  return [...new Set([...Object.keys(live), ...Object.keys(db)])].map(id => ({
    id, subject: live[id]?.subject || db[id]?.subject || id.split('@')[0], active: !!db[id]?.active,
    // member: o bot ainda participa; closed/botAdmin: grupo fechado só para admins.
    member: hasLive ? !!live[id] : true, closed: !!live[id]?.announce, botAdmin: live[id] ? botAdminIn(live[id]) : null,
  }));
}
const activeGroupIds = () => new Set(Object.keys(db).filter(id => db[id].active));
function groupNames() {
  const names = {};
  for (const [id, cfg] of Object.entries(db)) if (cfg.subject) names[id] = cfg.subject;
  for (const [id, meta] of Object.entries(liveGroups.data)) if (meta.subject) names[id] = meta.subject;
  return names;
}
// Botões de link: a imagem é enviada ao servidor do WhatsApp e reaproveitada como cabeçalho.
function interactive() {
  const current = sock;
  return {
    prepare: async file => prepareWAMessageMedia({image: {url: file.path}, mimetype: file.mimetype}, {upload: current.waUploadToServer, logger}),
    send: (jid, payload) => sendLinkButtons(current, jid, payload, generateWAMessageFromContent),
  };
}
function campaignSummary(result) {
  return `${result.ok}/${result.total} grupo(s)${result.failed ? `, ${result.failed} falha(s)` : ''}${result.stopReason ? ` — ${result.stopReason}` : ''}`;
}
function startCampaign(campaign) {
  return campaigns.run(campaign, {sock: () => sock, online, groups: knownGroups, interactive}).then(result => {
    console.log(`Campanha "${campaign.name}" enviada para ${campaignSummary(result)}.`);
    registrar('campanha', '', `"${campaign.name}" enviada para ${campaignSummary(result)}`);
    return result;
  });
}
// Agendador das campanhas: confere a cada 30 segundos.
async function campaignTick() {
  if (!online() || queryGuard?.paused() || campaigns.running) return;
  try {
    const due = await campaigns.tick({sock: () => sock, online, groups: knownGroups, interactive});
    if (due) {
      console.log(`Campanha agendada "${due.campaign.name}" enviada para ${campaignSummary(due.result)}.`);
      registrar('campanha', '', `"${due.campaign.name}" (agendada) enviada para ${campaignSummary(due.result)}`);
    }
  } catch (e) { console.error('Falha no envio da campanha:', e.message); }
}
setInterval(() => void campaignTick(), 30000);
const controller = {
  version: VERSION,
  status() {
    const cfgs = Object.values(db);
    return {
      version: VERSION, connection: link.connection, qr: link.qr, code: link.code, linkNumber: link.number,
      message: link.message, closeCode: link.closeCode, since: link.since,
      account: sock?.user ? {id: sock.user.id.split(':')[0].split('@')[0], name: sock.user.name || ''} : null,
      paused: !!queryGuard?.paused(), uptime: Math.round(process.uptime()), memory: Math.round(process.memoryUsage().rss / 1048576),
      groupsSaved: cfgs.length, groupsActive: cfgs.filter(c => c.active).length, blacklist: blacklist.length, stats,
    };
  },
  async groups(force) {
    const live = await fetchGroups(force);
    const ids = [...new Set([...Object.keys(live), ...Object.keys(db)])];
    return ids.map(id => groupView(id, db[id], live[id])).sort((a, b) => b.active - a.active || a.subject.localeCompare(b.subject));
  },
  async group(id) {
    knownGroup(id);
    const live = await fetchGroups();
    const cfg = db[id];
    const meta = live[id];
    return {
      ...groupView(id, cfg, meta),
      rules: cfg?.rules || '', welcomeMessage: cfg?.welcomeMessage || '', allowedLinks: cfg?.allowedLinks || [],
      bannedWords: cfg?.bannedWords || [], scheduledMessages: cfg?.scheduledMessages || [],
      warningList: Object.entries(cfg?.warnings || {}).filter(([, n]) => n).map(([pid, n]) => ({id: pid, number: pid.split('@')[0], count: n})),
      partnerList: (cfg?.linkPermissions || []).filter(p => p.unlimited || p.limit > 0).map(p => ({number: (p.ids.find(i => i.endsWith('@s.whatsapp.net')) || p.ids[0]).split('@')[0], limit: p.unlimited ? 'ilimitado' : p.limit, used: p.day === dailyDate() ? p.used : 0})),
      rankingTop: interaction.top(id, 10),
      promoToday: cfg ? promoToday(cfg).slice(0, 50) : [],
      addJob: addJobs.view(id),
      silenced: Object.entries(cfg?.silenced || {}).filter(([, until]) => until > Date.now()).map(([pid, until]) => ({id: pid, number: pid.split('@')[0], until})),
    };
  },
  async updateGroup(id, patch) {
    knownGroup(id);
    const meta = (await fetchGroups())[id];
    if (!db[id] && !meta) throw Object.assign(new Error('O bot não participa desse grupo.'), {status: 404});
    if ((patch.active === true || patch.manualApproval === true) && meta && !botAdminIn(meta)) throw Object.assign(new Error('Promova o bot a administrador do grupo antes de ativar.'), {status: 409});
    const cfg = db[id] ??= newGroupConfig();
    for (const key of ['active', 'antiLink', 'antiFlood', 'welcome', 'manualApproval', 'vip', 'savedGroup', 'autoReply', 'weeklyRanking', 'ads', 'adTips', 'welcomeIntro', 'welcomeCard', 'rankingCommand', 'antiVenda']) if (typeof patch[key] === 'boolean') cfg[key] = patch[key];
    if (patch.blockMedia && typeof patch.blockMedia === 'object') {
      cfg.blockMedia ??= {};
      for (const k of Object.keys(MEDIA_TYPES)) if (typeof patch.blockMedia[k] === 'boolean') cfg.blockMedia[k] = patch.blockMedia[k];
    }
    if (['apagar', 'advertir'].includes(patch.mediaPunish)) cfg.mediaPunish = patch.mediaPunish;
    if (patch.promo && typeof patch.promo === 'object') setPromo(cfg, patch.promo);
    if (patch.welcomeImage === null) delete cfg.welcomeImage;
    else if (typeof patch.welcomeImage === 'string') {
      if (!campaigns.mediaExists(patch.welcomeImage)) throw Object.assign(new Error('Imagem não encontrada. Envie novamente.'), {status: 400});
      cfg.welcomeImage = patch.welcomeImage;
    }
    if (typeof patch.manualApproval === 'boolean') { cfg.autoApprove = false; cfg.approvalVersion = 18; }
    if (patch.antiFlood === false) { cfg.mutedUntil = {}; for (const key of floodHistory.keys()) if (key.startsWith(`${id}:`)) floodHistory.delete(key); }
    if (patch.savedGroup) cfg.savedAt ??= Date.now();
    if (meta?.subject) cfg.subject = meta.subject;
    if (typeof patch.rules === 'string') cfg.rules = patch.rules.slice(0, 3000) || groupRules;
    if (typeof patch.welcomeMessage === 'string') { if (patch.welcomeMessage.trim()) cfg.welcomeMessage = patch.welcomeMessage.slice(0, 2000); else delete cfg.welcomeMessage; }
    if (Array.isArray(patch.allowedLinks)) cfg.allowedLinks = [...new Set(patch.allowedLinks.map(v => normalizedLink(String(v))).filter(Boolean))].slice(0, 200);
    if (Array.isArray(patch.bannedWords)) { cfg.bannedWords = []; for (const w of patch.bannedWords) addBannedWord(cfg, String(w)); }
    if (patch.schedule === null) { delete cfg.schedule; delete cfg.scheduleOverride; }
    else if (patch.schedule) {
      const schedule = parseSchedule(patch.schedule.open, patch.schedule.close);
      if (!schedule) throw Object.assign(new Error('Horário inválido. Use HH:MM diferentes para abrir e fechar.'), {status: 400});
      cfg.schedule = schedule; delete cfg.scheduleOverride;
    }
    save();
    nextMaintenance.delete(id);
    if (online()) scheduleApprovalSweep();
    return controller.group(id);
  },
  async groupAction(id, action, data = {}) {
    knownGroup(id);
    const cfg = db[id];
    if (action === 'clearWarning') { if (cfg?.warnings) delete cfg.warnings[data.id]; save(); return {ok: true}; }
    if (action === 'resetPromo') { if (cfg) promoReset(cfg, typeof data.id === 'string' ? data.id : undefined); save(); return {ok: true}; }
    if (action === 'clearAllWarnings') { if (cfg) cfg.warnings = {}; save(); return {ok: true}; }
    if (action === 'unmute') { if (cfg?.silenced) delete cfg.silenced[data.id]; if (cfg?.mutedUntil) delete cfg.mutedUntil[data.id]; save(); return {ok: true}; }
    if (action === 'addScheduled') {
      if (!cfg) throw Object.assign(new Error('Ative ou salve o grupo antes de agendar.'), {status: 400});
      const item = addScheduled(cfg, {time: data.time, text: data.text, days: data.days, mention: !!data.mention});
      if (!item) throw Object.assign(new Error('Agendamento inválido (horário HH:MM, texto obrigatório, máximo 20).'), {status: 400});
      save(); return item;
    }
    if (action === 'removeScheduled') { if (!cfg || !removeScheduled(cfg, String(data.id))) throw Object.assign(new Error('Agendamento não encontrado.'), {status: 404}); save(); return {ok: true}; }
    requireOnline();
    if (action === 'addStart') {
      const numbers = (Array.isArray(data.numbers) ? data.numbers : []).map(String);
      if (numbers.length > MAX_JOB) throw Object.assign(new Error(`No máximo ${MAX_JOB} números por vez.`), {status: 400});
      const meta = await sock.groupMetadata(id);
      if (!botAdminIn(meta)) throw Object.assign(new Error('O bot precisa ser administrador do grupo para adicionar membros.'), {status: 409});
      registrar('painel', id, `Adição de ${numbers.length} número(s) iniciada pelo painel`);
      return addJobs.start(id, numbers, {pace: data.pace, sendInvite: !!data.sendInvite, subject: meta.subject, origin: 'painel'}, addDeps);
    }
    if (action === 'addPause') return addJobs.pause(id);
    if (action === 'addResume') return addJobs.resume(id, addDeps);
    if (action === 'addCancel') return addJobs.cancel(id);
    if (action === 'postRanking') {
      const {text, mentions} = interaction.ranking(id, cfg?.subject || (await fetchGroups())[id]?.subject);
      await sock.sendMessage(id, {text, mentions});
      registrar('ranking', id, 'Ranking publicado pelo painel');
      return {ok: true};
    }
    if (action === 'poll') {
      const values = [...new Set((Array.isArray(data.options) ? data.options : []).map(v => String(v).trim().slice(0, 100)).filter(Boolean))];
      const name = String(data.question || '').trim().slice(0, 255);
      if (!name || values.length < 2 || values.length > 12) throw Object.assign(new Error('Escreva a pergunta e de 2 a 12 opções.'), {status: 400});
      await sock.sendMessage(id, {poll: {name, values, selectableCount: data.multiple ? values.length : 1}});
      registrar('painel', id, `Enquete enviada: ${name}`);
      return {ok: true};
    }
    if (action === 'send') {
      const text = String(data.text || '').trim().slice(0, 8000);
      if (!text) throw Object.assign(new Error('Escreva a mensagem.'), {status: 400});
      const mentions = data.mention ? (await sock.groupMetadata(id)).participants.map(p => p.id) : undefined;
      await sock.sendMessage(id, {text, ...(mentions ? {mentions} : {})});
      registrar('painel', id, 'Mensagem enviada pelo painel');
      return {ok: true};
    }
    // ---- Ações rápidas do painel: o bot faz no grupo o mesmo que o comando digitado ----
    const fail = (m, s = 400) => Object.assign(new Error(m), {status: s});
    if (action === 'rules') {
      await sock.sendMessage(id, {text: cfg?.rules || groupRules});
      registrar('painel', id, 'Regras enviadas pelo painel'); return {ok: true};
    }
    if (action === 'commands') {
      const msgs = commandsMessages(cfg, ['membros', 'admin'].includes(data.parte) ? data.parte : 'todos');
      for (const [i, text] of msgs.entries()) { if (i) await new Promise(r => setTimeout(r, 1200)); await sock.sendMessage(id, {text}); }
      registrar('painel', id, 'Lista de comandos enviada pelo painel'); return {ok: true};
    }
    if (action === 'raffle') {
      const meta = await sock.groupMetadata(id);
      const winner = drawWinner(meta.participants || [], participant(meta.participants || [], [sock.user?.id, sock.user?.lid]));
      if (!winner) throw fail('Não há participantes para sortear (administradores não participam).');
      const premio = String(data.premio || '').trim().slice(0, 200);
      await sock.sendMessage(id, {text: `🎉 *SORTEIO*${premio ? `\n🎁 Prêmio: ${premio}` : ''}\n\n🏆 Ganhador(a): @${winner.id.split('@')[0]}\nParabéns!`, mentions: [winner.id]});
      registrar('painel', id, `Sorteio feito pelo painel${premio ? `: ${premio}` : ''}`); return {ok: true, ganhador: winner.id.split('@')[0]};
    }
    if (action === 'promoLimit') {
      const conf = db[id] ??= newGroupConfig();
      const n = Number(data.limite);
      setPromo(conf, {limit: n}); save();
      await sock.sendMessage(id, {text: n ? `📢 A partir de agora, cada membro pode divulgar *${n} ${n === 1 ? 'vez' : 'vezes'} por dia*. Divulgações a mais serão apagadas. Envie /divulgacao para ver quantas você ainda tem.` : '📢 Limite de divulgação desligado neste grupo.'});
      registrar('painel', id, n ? `Limite de divulgação: ${n} por dia` : 'Limite de divulgação desligado'); return {ok: true};
    }
    if (action === 'promoStatus') {
      const top = cfg ? promoToday(cfg).slice(0, 15) : [];
      await sock.sendMessage(id, {text: `📢 *Limite de divulgação:* ${cfg ? promoStatus(cfg) : 'desligado'}.${top.length ? '\n\n*Divulgações de hoje:*\n' + top.map(u => `• @${u.id.split('@')[0]} — ${u.used}`).join('\n') : ''}`, mentions: top.map(u => u.id)});
      return {ok: true};
    }
    if (action === 'toggle') {
      const NOMES = {antiLink: ['🛡️ Antilink', 'links não autorizados serão apagados'], antiFlood: ['🌊 Antiflood', 'quem mandar muitas mensagens seguidas será silenciado'], welcome: ['👋 Boas-vindas', 'novos membros serão recebidos pelo bot']};
      if (!NOMES[data.chave]) throw fail('Opção inválida.');
      const conf = db[id] ??= newGroupConfig();
      conf[data.chave] = !!data.ligar;
      if (data.chave === 'antiFlood' && !data.ligar) conf.mutedUntil = {};
      save();
      const [nome, desc] = NOMES[data.chave];
      await sock.sendMessage(id, {text: data.ligar ? `${nome} *ligado*: ${desc}.` : `${nome} *desligado*.`});
      registrar('painel', id, `${nome} ${data.ligar ? 'ligado' : 'desligado'} pelo painel`); return {ok: true};
    }
    if (action === 'member') {
      const meta = await sock.groupMetadata(id);
      const people = meta.participants || [];
      const person = participant(people, [String(data.id || '')]);
      if (!person) throw fail('Essa pessoa não está mais no grupo.', 404);
      const me = participant(people, [sock.user?.id, sock.user?.lid]);
      if (!me?.admin) throw fail('O bot precisa ser administrador do grupo.', 409);
      const conf = db[id] ??= newGroupConfig();
      const at = '@' + person.id.split('@')[0], mentions = [person.id];
      const label = names.get(person)?.nome || participantNumber(person) || person.id.split('@')[0];
      const protegido = person.admin === 'superadmin' || aliases(person).some(i => aliases(me).includes(i) || i === meta.owner);
      if (data.op === 'promote' || data.op === 'demote') {
        if (data.op === 'promote' && person.admin) throw fail('Essa pessoa já é ADM.');
        if (data.op === 'demote' && !person.admin) throw fail('Essa pessoa já é membro comum.');
        if (data.op === 'demote' && protegido) throw fail('Não rebaixo o criador do grupo nem o próprio bot.');
        const r = await sock.groupParticipantsUpdate(id, [person.id], data.op);
        if (!r?.some(x => String(x.status) === '200')) throw fail('O WhatsApp não confirmou a alteração do cargo.', 502);
        await sock.sendMessage(id, {text: data.op === 'promote' ? `✅ ${at} foi promovido(a) a administrador(a).` : `✅ ${at} foi rebaixado(a) e voltou a ser membro comum.`, mentions});
      } else if (data.op === 'mute' || data.op === 'unmute') {
        conf.silenced ??= {};
        if (data.op === 'unmute') {
          for (const i of aliases(person)) delete conf.silenced[i];
          save();
          await sock.sendMessage(id, {text: `🔊 ${at} pode voltar a enviar mensagens.`, mentions});
        } else {
          if (person.admin || protegido) throw fail('Não silencio administradores, o criador do grupo ou o bot.');
          const minutos = Math.min(10080, Math.max(1, Math.round(Number(data.minutos) || 30)));
          for (const i of aliases(person)) conf.silenced[i] = Date.now() + minutos * 60000;
          save();
          await sock.sendMessage(id, {text: `🔇 ${at} foi silenciado(a) por ${minutos} minuto(s). As mensagens serão apagadas até o fim do prazo.`, mentions});
        }
      } else if (data.op === 'ban') {
        if (!canBan({admin: true, botAdmin: true, target: person, me, owner: meta.owner})) throw fail('Não removo administradores, o criador do grupo ou o próprio bot.');
        await banAndBlacklist(id, person, String(data.motivo || '').trim().slice(0, 300) || 'Removido pelo painel');
        await sock.sendMessage(id, {text: removalMessage(person.id)}).catch(() => {});
      } else throw fail('Ação inválida.');
      liveGroups.at = 0;
      registrar('painel', id, `${{promote: 'Promovido a ADM', demote: 'Rebaixado', mute: 'Silenciado', unmute: 'Liberado', ban: 'Banido'}[data.op]} pelo painel: ${label}`);
      return {ok: true};
    }
    // Autorizar (ou tirar a autorização de) um membro a divulgar: cota diária de links,
    // fora do antilink e do limite de divulgação. O bot avisa no grupo, como o /autorizado.
    if (action === 'authorize' || action === 'revoke') {
      const meta = await sock.groupMetadata(id);
      const person = participant(meta.participants || [], [String(data.id || '')]);
      if (!person) throw Object.assign(new Error('Essa pessoa não está mais no grupo.'), {status: 404});
      const conf = db[id] ??= newGroupConfig();
      const label = names.get(person)?.nome || participantNumber(person) || person.id.split('@')[0];
      const avisar = data.avisar !== false;
      if (action === 'authorize') {
        const unlimited = data.limite === 'ilimitado';
        const limit = unlimited ? null : positiveLimit(String(data.limite ?? ''));
        if (!unlimited && !limit) throw Object.assign(new Error('Escolha quantas divulgações por dia (ou ilimitado).'), {status: 400});
        setPermission(conf, person, limit); save();
        if (avisar) await sock.sendMessage(id, {text: t('parceiro', {membro: tag(person.id), cota: unlimited ? '*links ilimitados*' : `até *${limit} link(s) por dia*`}), mentions: [person.id]});
        registrar('painel', id, `${label} autorizado(a) a divulgar (${unlimited ? 'ilimitado' : limit + ' por dia'})`);
      } else {
        const p = permissionFor(conf, person);
        if (p) { p.limit = 0; p.unlimited = false; } // mantém o uso do dia, como o /revogar
        save();
        if (avisar) await sock.sendMessage(id, {text: `🚫 @${person.id.split('@')[0]} deixou de ser parceiro(a) neste grupo.`, mentions: [person.id]});
        registrar('painel', id, `Autorização de divulgação retirada: ${label}`);
      }
      return {ok: true};
    }
    if (action === 'open' || action === 'close') {
      const meta = await sock.groupMetadata(id);
      if (!botAdminIn(meta)) throw Object.assign(new Error('O bot precisa ser administrador do grupo.'), {status: 409});
      await sock.groupSettingUpdate(id, action === 'open' ? 'not_announcement' : 'announcement');
      if (cfg) { cfg.scheduleOverride = {open: action === 'open', until: nextBoundary(cfg.schedule, Date.now())}; save(); }
      liveGroups.at = 0;
      registrar('painel', id, action === 'open' ? 'Grupo aberto pelo painel' : 'Grupo fechado pelo painel');
      return {ok: true};
    }
    throw Object.assign(new Error('Ação desconhecida.'), {status: 400});
  },
  async broadcast({text, mention = false}) {
    requireOnline();
    text = String(text || '').trim().slice(0, 4000);
    if (!text) throw Object.assign(new Error('Escreva a mensagem.'), {status: 400});
    const targets = Object.entries(db).filter(([, c]) => c.active).map(([id]) => id);
    // Envio em segundo plano, com intervalo, para não acionar o limite do WhatsApp.
    void (async () => {
      for (const id of targets) {
        try {
          const mentions = mention ? (await sock.groupMetadata(id)).participants.map(p => p.id) : undefined;
          await sock.sendMessage(id, {text, ...(mentions ? {mentions} : {})});
          registrar('painel', id, 'Transmissão enviada pelo painel');
        } catch (e) { console.error('Falha na transmissão:', e.message); }
        await delay(4000);
      }
    })();
    return {queued: targets.length};
  },
  blacklist() {
    return blacklist.map((item, index) => ({index, number: (item.ids.find(i => i.endsWith('@s.whatsapp.net')) || item.ids[0]).split('@')[0], ids: item.ids, reason: item.reason, addedAt: item.addedAt || null}));
  },
  addBlacklist({number, reason}) {
    number = String(number || '').replace(/\D/g, '');
    if (!/^\d{10,15}$/.test(number)) throw Object.assign(new Error('Informe o número com país e DDD, só dígitos.'), {status: 400});
    if (!String(reason || '').trim()) throw Object.assign(new Error('Informe o motivo.'), {status: 400});
    addBlacklist(blacklist, {id: `${number}@s.whatsapp.net`}, String(reason));
    saveBlacklist();
    if (online()) scheduleApprovalSweep();
    return {ok: true};
  },
  removeBlacklist({id}) {
    const item = blacklist.find(entry => entry.ids.includes(id));
    if (!item) throw Object.assign(new Error('Registro não encontrado.'), {status: 404});
    blacklist.splice(blacklist.indexOf(item), 1);
    saveBlacklist();
    return {ok: true};
  },
  async relink(options) { await relink(options); return {ok: true}; },
  campaigns: () => ({...campaigns.view(groupNames(), activeGroupIds()), activeGroups: Object.values(db).filter(c => c.active).length}),
  analyzeCampaign: input => campaigns.analyze(input || {}, activeGroupIds()),
  planCampaigns: (keep, apply) => apply ? campaigns.applyPlan(keep, activeGroupIds()) : campaigns.plan(keep, activeGroupIds()),
  async createCampaign(input) {
    if (input?.schedule?.type === 'now') { requireOnline(); if (campaigns.running) throw Object.assign(new Error('Já há uma campanha sendo enviada. Aguarde terminar.'), {status: 409}); }
    const campaign = campaigns.create(input);
    if (campaign.schedule.type === 'now') void startCampaign(campaign).catch(e => console.error('Falha no envio da campanha:', e.message));
    return campaign;
  },
  updateCampaign: (id, input) => campaigns.update(id, input),
  removeCampaign: id => campaigns.remove(id),
  runCampaign(id) {
    requireOnline();
    const campaign = campaigns.find(id);
    if (campaigns.running) throw Object.assign(new Error('Já há uma campanha sendo enviada. Aguarde terminar.'), {status: 409});
    void startCampaign(campaign).catch(e => console.error('Falha no envio da campanha:', e.message));
    return {started: true};
  },
  commands: (id, parte = 'todos') => ({
    list: COMMANDS.map(({cond, ...c}) => c),
    text: commandsText(id && db[id] ? db[id] : {}, ['todos', 'membros', 'admin'].includes(parte) ? parte : 'todos'),
  }),
  // Prévia da adição: lê o arquivo (ou texto colado) e conta números válidos, repetidos e já membros.
  async addPreview(id, {bytes, filename = '', text, ddi = '55'}) {
    knownGroup(id);
    const parsed = bytes ? parseNumberFile(bytes, filename, {ddi}) : summarizeNumbers(extractPhones(String(text || ''), {ddi}));
    let members = 0, numbers = parsed.numbers;
    if (online()) {
      try {
        const meta = await sock.groupMetadata(id);
        const inGroup = new Set(meta.participants.flatMap(p => [p.id, p.phoneNumber]).filter(Boolean).map(j => j.split('@')[0]));
        members = numbers.filter(n => inGroup.has(n)).length;
        numbers = numbers.filter(n => !inGroup.has(n));
      } catch {}
    }
    return {numbers, total: parsed.numbers.length, duplicates: parsed.duplicates, invalidCount: parsed.invalidCount, invalid: parsed.invalid.slice(0, 10), members, max: MAX_JOB, paces: ADD_PACES};
  },
  addReport: id => addJobs.report(knownGroup(id)),
  // Membros do grupo para o painel: nome (de quem já falou), número, cargo e autorização de divulgação.
  async groupMembers(id) {
    knownGroup(id); requireOnline();
    const meta = await sock.groupMetadata(id);
    const cfg = db[id], today = dailyDate();
    const botIds = aliases({id: sock.user?.id, lid: sock.user?.lid});
    const lids = sock.signalRepository?.lidMapping;
    const membros = await Promise.all((meta.participants || []).filter(p => !aliases(p).some(i => botIds.includes(i))).map(async p => {
      const known = names.get(p);
      let numero = participantNumber(p) || known?.numero || '';
      if (!numero && p.id.endsWith('@lid') && lids?.getPNForLID) { try { const pn = await lids.getPNForLID(p.id); if (pn) numero = String(pn).split('@')[0].split(':')[0]; } catch {} }
      const perm = cfg ? permissionFor(cfg, p) : null;
      const ativo = perm && (perm.unlimited || perm.limit > 0);
      return {id: p.id, nome: known?.nome || '', numero, cargo: p.admin === 'superadmin' ? 'dono' : p.admin ? 'admin' : 'membro',
        autorizado: ativo ? {limite: perm.unlimited ? 'ilimitado' : perm.limit, usados: perm.day === today ? perm.used : 0} : null};
    }));
    const ordem = {dono: 0, admin: 1, membro: 2};
    membros.sort((a, b) => !!b.autorizado - !!a.autorizado || ordem[a.cargo] - ordem[b.cargo] || (a.nome || a.numero || 'zz').localeCompare(b.nome || b.numero || 'zz'));
    return {grupo: meta.subject, membros};
  },
  // Troca de ADMs em massa (aba Grupos).
  async adminSwapPreview(input) {
    requireOnline();
    const r = await adminSwaps.preview(input || {}, swapContext());
    return {numero: r.target.numero, nome: r.target.nome || '', resumo: r.resumo, plans: r.plans};
  },
  async adminSwapStart(input) {
    requireOnline();
    const run = await adminSwaps.start(input || {}, swapContext());
    registrar('painel', '', `Troca de ADMs iniciada: +${run.numero} em ${run.total} grupo(s)${input?.rebaixarOutros ? ', rebaixando os outros ADMs' : ''}`);
    liveGroups.at = 0;
    return run;
  },
  adminSwapStatus: () => adminSwaps.status(),
  adminSwapCancel: () => adminSwaps.cancel(),
  async adminSwapResume(id) { requireOnline(); const run = await adminSwaps.resume(String(id || ''), swapContext()); registrar('painel', '', `Troca de ADMs continuada: ${run.total} grupo(s) que faltaram`); return run; },
  async adminSwapUndo(id) { requireOnline(); const run = await adminSwaps.undo(String(id || ''), swapContext()); registrar('painel', '', `Desfazendo a troca de ADMs de +${run.numero}`); return run; },
  // Extração de participantes (planilha CSV ou lista de números).
  async exportMembers(id, formato = 'csv') {
    requireOnline();
    let rows, nome;
    if (id) {
      knownGroup(id);
      const meta = await sock.groupMetadata(id);
      rows = memberRows({...meta, id});
      nome = `membros-${fileSlug(meta.subject)}`;
      registrar('painel', id, `Participantes exportados (${rows.length})`);
    } else {
      const live = await fetchGroups(true);
      rows = Object.entries(live).flatMap(([gid, meta]) => memberRows({...meta, id: gid}));
      nome = 'membros-todos-os-grupos';
      registrar('painel', '', `Participantes de ${Object.keys(live).length} grupo(s) exportados (${rows.length})`);
    }
    const txt = formato === 'txt';
    return {filename: `${nome}.${txt ? 'txt' : 'csv'}`, type: txt ? 'text/plain; charset=utf-8' : 'text/csv; charset=utf-8', content: txt ? toTxt(rows) : toCsv(rows)};
  },
  stickers: () => stickers.list(),
  addSticker: (bytes, tags) => stickers.add(bytes, tags),
  updateSticker: (id, tags) => stickers.update(id, tags),
  removeSticker: id => stickers.remove(id),
  readSticker: id => stickers.read(id),
  keys: () => listKeys(),
  saveKeys: input => saveKeys(input),
  ia: () => ia.overview(),
  iaSettings: () => ia.settings(),
  saveIaSettings: input => ia.saveSettings(input),
  iaTest: input => ia.test(input || {}),
  iaModels: id => ia.freeModels(id),
  callPage: (token, nonce) => calls.page(token, nonce),
  callAttach: (ws, token) => calls.attach(ws, token),
  iaConversation: id => ia.conversation(id),
  iaPause: (id, minutos) => ia.pause(id, minutos),
  iaResume: id => ia.resume(id),
  iaRemove: id => ia.remove(id),
  iaReply(id, texto) { requireOnline(); return ia.reply(id, texto, iaWa); },
  faq: () => interaction.faq(),
  saveFaq: input => interaction.saveFaq(input || {}),
  removeFaq: id => interaction.removeFaq(id),
  testFaq: text => interaction.testFaq(String(text || '')),
  texts: () => listTexts(),
  saveTexts: input => saveTexts(input),
  campaignSettings: () => campaigns.settings(),
  saveCampaignSettings: input => campaigns.saveSettings(input),
  cancelCampaign: () => campaigns.cancel(),
  uploadMedia: bytes => campaigns.saveMedia(bytes),
  readMedia: id => campaigns.readMedia(id),
  saveCopy: input => campaigns.saveCopy(input),
  removeCopy: id => campaigns.removeCopy(id),
  logs: () => logs.lines(),
  events: () => [...events].reverse(),
  backup: async () => ({versao: VERSION, exportadoEm: new Date().toISOString(), grupos: db, listaNegra: blacklist, campanhas: await campaigns.backup(), textos: textsBackup(), interacao: interaction.backup(), figurinhas: await stickers.backup(), ia: ia.backup()}),
  restore(data) {
    const grupos = data?.grupos, lista = data?.listaNegra;
    if (!grupos || typeof grupos !== 'object' || Array.isArray(grupos) || !Object.keys(grupos).every(k => /^[\d-]+@g\.us$/.test(k))) throw Object.assign(new Error('Backup inválido: grupos.'), {status: 400});
    if (!Array.isArray(lista) || lista.some(item => !Array.isArray(item?.ids) || typeof item.reason !== 'string')) throw Object.assign(new Error('Backup inválido: lista negra.'), {status: 400});
    if (data.campanhas) campaigns.restore(data.campanhas);
    if (data.textos) restoreTexts(data.textos);
    if (data.interacao) interaction.restore(data.interacao);
    if (data.figurinhas) stickers.restore(data.figurinhas);
    if (data.ia) ia.restore(data.ia);
    for (const key of Object.keys(db)) delete db[key];
    Object.assign(db, grupos);
    blacklist.splice(0, blacklist.length, ...lista);
    save(); saveBlacklist();
    nextMaintenance.clear();
    return {groups: Object.keys(db).length, blacklist: blacklist.length, campaigns: campaigns.data().campaigns.length};
  },
};
if (panelEnabled) startPanel(controller).catch(e => console.error('Painel web não iniciou:', e.message));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { try { interaction.saveNow(); names.saveNow(); ia.saveNow(); } catch {} stopping = true; clearTimeout(reconnect); clearInterval(approvalTimer); sock?.end(new Error('Encerramento solicitado')); process.exit(0); });
connect().catch(fatal);

