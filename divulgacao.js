import {links, participant} from './moderacao.js';
import {dailyDate, permissionFor} from './cotas.js';
import {t} from './textos.js';

// Limite de divulgação por pessoa: cada membro pode divulgar N vezes por dia
// (links, /anunciar e mensagens de venda). Reinicia à meia-noite de Brasília.
// Administradores e parceiros com cota própria (/autorizado @ N) não entram no limite.
export const PROMO_COUNT = {links: 'mensagens com link', anuncios: 'anúncios do /anunciar', vendas: 'mensagens de venda (vendo, promoção, R$, chama no pv…)'};
export const MAX_PROMO = 50;
const ACCENTS = /[̀-ͯ]/g;
const plain = s => String(s || '').normalize('NFD').replace(ACCENTS, '').toLowerCase();
export const isPromoCommand = command => ['/divulgacao', '/divulgacoes'].includes(plain(command));

export function promoSettings(cfg) {
  const p = cfg?.promo || {};
  const limit = Number.isInteger(p.limit) && p.limit > 0 ? Math.min(p.limit, MAX_PROMO) : 0;
  const gapHours = Number.isFinite(p.gapHours) && p.gapHours > 0 ? Math.min(p.gapHours, 23) : 0;
  const count = Object.fromEntries(Object.keys(PROMO_COUNT).map(k => [k, p.count?.[k] !== false]));
  return {limit, gapHours, count, punish: p.punish === 'advertir' ? 'advertir' : 'apagar', allowLinks: !!p.allowLinks};
}
export function setPromo(cfg, patch = {}) {
  const cur = promoSettings(cfg);
  const next = {...cur};
  if (patch.limit !== undefined) {
    const n = Number(patch.limit);
    if (!Number.isInteger(n) || n < 0 || n > MAX_PROMO) throw Object.assign(new Error(`Limite inválido: use de 0 (desligado) a ${MAX_PROMO} por dia.`), {status: 400});
    next.limit = n;
  }
  if (patch.gapHours !== undefined) {
    const n = Number(patch.gapHours);
    if (!Number.isFinite(n) || n < 0 || n > 23) throw Object.assign(new Error('Intervalo inválido: use de 0 a 23 horas.'), {status: 400});
    next.gapHours = Math.round(n * 2) / 2;
  }
  if (patch.count && typeof patch.count === 'object') for (const k of Object.keys(PROMO_COUNT)) if (typeof patch.count[k] === 'boolean') next.count[k] = patch.count[k];
  if (['apagar', 'advertir'].includes(patch.punish)) next.punish = patch.punish;
  if (typeof patch.allowLinks === 'boolean') next.allowLinks = patch.allowLinks;
  cfg.promo = next;
  return next;
}

// Mensagem de venda: verbo/expressão de venda ou preço escrito.
const SALES = /\b(vendo|vende-se|vendese|vendendo|a venda|desapego|desapegando|promocao|promo|oferta|ofertas|liquidacao|queima de estoque|aceito encomendas?|fazemos encomendas?|faco encomendas?|encomende|faco entregas?|entregamos|delivery|frete gratis|pronta entrega|chama no (pv|privado|zap|whats|direct)|chame no (pv|privado|zap|whats|direct)|me chama no (pv|privado|zap|whats)|parcelo|parcelamos|aceito cartao|catalogo)\b/;
const PRICE = /r\$\s*\d|\b\d+(?:[.,]\d{2})?\s*reais\b/;
// Chamarizes comuns de quem divulga sem preço (renda extra, link na bio, curso…).
const PITCH = /\b(renda extra|ganhe dinheiro|ganhar dinheiro|fazer dinheiro|dinheiro (ainda )?hoje|lucre|lucrar|faturar|fature|link na bio|chama no direct|compre (ja|agora|aqui)|adquira( ja)?|garanta (ja|o seu|a sua)|valor promocional|cupom de desconto|desconto especial|vagas limitadas|ultimas vagas|curso completo|mentoria|plataforma de (apostas?|bet)|script (de|da|plataforma)|vendas? no (pv|privado))\b/;
// Telefone escrito na mensagem: (17) 99999-9999, 17 99999 9999, +55 17 9…
const PHONE = /(?:\+?55\s?)?\(?\b\d{2}\)?\s?9\d{4}[-\s.]?\d{4}\b/;
export function salesText(text) {
  const s = plain(text);
  if (s.startsWith('/') || s.length < 6) return false;
  return SALES.test(s) || PRICE.test(s) || PITCH.test(s) || PHONE.test(String(text));
}
// Textos "escondidos" de formatos que o WhatsApp mostra como cartão/anúncio (catálogo, botões,
// convite de grupo, evento…). Sem isso, esses anúncios passam pela moderação sem ser lidos.
export function hiddenText(body) {
  if (!body) return '';
  const it = body.interactiveMessage, tpl = body.templateMessage?.hydratedTemplate || body.templateMessage?.hydratedFourRowTemplate, prod = body.productMessage?.product;
  const parts = [
    body.extendedTextMessage?.matchedText, body.extendedTextMessage?.canonicalUrl, body.extendedTextMessage?.title, body.extendedTextMessage?.description,
    prod?.title, prod?.description, prod?.url, body.productMessage?.body, body.productMessage?.footer,
    it?.header?.title, it?.header?.subtitle, it?.body?.text, it?.footer?.text,
    ...(it?.nativeFlowMessage?.buttons || []).map(b => b?.buttonParamsJson),
    tpl?.hydratedTitleText, tpl?.hydratedContentText, tpl?.hydratedFooterText,
    ...(tpl?.hydratedButtons || []).map(b => b?.urlButton?.url || b?.urlButton?.displayText || b?.callButton?.phoneNumber),
    body.buttonsMessage?.contentText, body.buttonsMessage?.footerText, body.buttonsMessage?.text,
    body.listMessage?.title, body.listMessage?.description, body.listMessage?.footerText,
    body.documentWithCaptionMessage?.message?.documentMessage?.caption,
    body.eventMessage?.name, body.eventMessage?.description,
    body.groupInviteMessage ? `chat.whatsapp.com/${body.groupInviteMessage.inviteCode || ''} ${body.groupInviteMessage.groupName || ''} ${body.groupInviteMessage.caption || ''}` : '',
    body.newsletterAdminInviteMessage?.caption, body.newsletterAdminInviteMessage?.newsletterName,
  ];
  return parts.filter(p => typeof p === 'string' && p.trim()).join('\n').slice(0, 8000);
}
// Formatos de anúncio que membros comuns não mandam em conversa: catálogo, botões, convite de grupo/canal.
export function adMessage(body) {
  return !!(body?.productMessage || body?.interactiveMessage || body?.templateMessage || body?.buttonsMessage || body?.listMessage || body?.groupInviteMessage || body?.newsletterAdminInviteMessage);
}
// "Venda só com parceria": ligado por padrão junto com o antilink; pode ser desligado no grupo.
export const antiVendaOn = cfg => cfg?.antiVenda ?? !!cfg?.antiLink;
export function isPromotion(cfg, text, {anuncio = false} = {}) {
  const {count} = promoSettings(cfg);
  if (anuncio) return count.anuncios;
  return !!((count.links && links(text).length) || (count.vendas && salesText(text)));
}
// Com "liberar links" ligado, um link que o antilink apagaria vira divulgação (dentro do limite).
export function promoAllowsLink(cfg, decision) {
  const s = promoSettings(cfg);
  return !!(decision.blocked && !decision.permission && s.limit && s.allowLinks && s.count.links);
}
// Parceiros com cota própria de links seguem a cota deles.
export function promoExempt(cfg, person) {
  const p = permissionFor(cfg, person);
  return !!(p && (p.unlimited || p.limit > 0));
}

function usage(cfg, now) {
  const day = dailyDate(now);
  if (cfg.promoUsage?.day !== day) cfg.promoUsage = {day, users: {}};
  return cfg.promoUsage.users;
}
export function promoUsed(cfg, person, now = Date.now()) {
  return cfg?.promoUsage?.day === dailyDate(now) ? (cfg.promoUsage.users[person.id] || []).length : 0;
}
// {ok} quando pode divulgar; senão o motivo ('limite' ou 'intervalo').
export function promoCheck(cfg, person, now = Date.now()) {
  const {limit, gapHours} = promoSettings(cfg);
  if (!limit) return {ok: true, off: true};
  const list = cfg.promoUsage?.day === dailyDate(now) ? cfg.promoUsage.users[person.id] || [] : [];
  if (list.length >= limit) return {ok: false, reason: 'limite', used: list.length, limit};
  const wait = gapHours && list.length ? list[list.length - 1] + gapHours * 3600000 - now : 0;
  if (wait > 0) return {ok: false, reason: 'intervalo', used: list.length, limit, wait};
  return {ok: true, used: list.length, limit};
}
export function promoConsume(cfg, person, now = Date.now()) {
  if (!promoSettings(cfg).limit) return false;
  const users = usage(cfg, now);
  (users[person.id] ??= []).push(now);
  return true;
}
export function promoReset(cfg, id) {
  if (!cfg?.promoUsage) return;
  if (id) delete cfg.promoUsage.users[id];
  else cfg.promoUsage.users = {};
}
export function promoToday(cfg, now = Date.now()) {
  if (cfg?.promoUsage?.day !== dailyDate(now)) return [];
  return Object.entries(cfg.promoUsage.users).filter(([, l]) => l.length)
    .map(([id, l]) => ({id, number: id.split('@')[0], used: l.length, last: l[l.length - 1]}))
    .sort((a, b) => b.used - a.used || b.last - a.last);
}

export const waitText = ms => {
  const min = Math.max(1, Math.ceil(ms / 60000));
  return min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}` : `${min} min`;
};
const vezes = n => `${n} ${n === 1 ? 'vez' : 'vezes'}`;
export function promoStatus(cfg) {
  const s = promoSettings(cfg);
  if (!s.limit) return 'desligado';
  const what = Object.keys(PROMO_COUNT).filter(k => s.count[k]).map(k => ({links: 'links', anuncios: '/anunciar', vendas: 'vendas'})[k]).join(', ') || 'nada';
  return `${vezes(s.limit)} por dia por pessoa${s.gapHours ? `, intervalo de ${s.gapHours} h` : ''} (conta: ${what}; ${s.punish === 'advertir' ? 'apaga e adverte' : 'apaga e avisa'}${s.allowLinks ? '; links liberados dentro do limite' : ''})`;
}
// Aviso para quem passou do limite.
export function promoNotice(check, member) {
  return check.reason === 'intervalo'
    ? t('intervaloDivulgacao', {membro: member, tempo: waitText(check.wait), usadas: check.used, limite: check.limit})
    : t('limiteDivulgacao', {membro: member, usadas: check.used, limite: check.limit});
}

// /divulgacao — membros consultam o próprio uso; administradores configuram.
// Retorna false para seguir o fluxo normal (membro usando a forma de administrador).
export async function promoCommand({command, args, group, cfg, admin, people, sender, context, sock, msg, save, cooled}) {
  if (!isPromoCommand(command)) return false;
  const reply = text => sock.sendMessage(group, {text}, {quoted: msg});
  const tag = id => '@' + id.split('@')[0];
  const s = promoSettings(cfg);
  if (!admin) {
    if (args.length) return false;
    if (!cooled(`divulgacao:${group}:${sender.id}`, 60000)) return true;
    if (!s.limit) { await reply('📢 Este grupo não tem limite de divulgação.'); return true; }
    const used = promoUsed(cfg, sender), check = promoCheck(cfg, sender);
    const extra = check.reason === 'intervalo' ? ` Próxima liberada em ${waitText(check.wait)}.` : '';
    await sock.sendMessage(group, {text: `📢 ${tag(sender.id)}, você usou ${used} de ${s.limit} divulgação(ões) hoje.${extra} O limite reinicia à meia-noite.`, mentions: [sender.id]}, {quoted: msg});
    return true;
  }
  const arg = plain(args[0]);
  const help = '\n\nUse:\n▸ /divulgacao 2 — cada membro divulga 2 vezes por dia\n▸ /divulgacao off — sem limite\n▸ /divulgacao intervalo 3 — espera 3 h entre uma e outra (0 desliga)\n▸ /divulgacao modo advertir — também dá advertência (modo apagar: só avisa)\n▸ /divulgacao links on — com o antilink ligado, libera links dentro do limite\n▸ /divulgacao zerar @pessoa — libera de novo hoje (sem @: zera todos)';
  if (!arg) {
    const top = promoToday(cfg).slice(0, 10);
    const lista = top.length ? '\n\nHoje:\n' + top.map(u => `• ${tag(u.id)} — ${u.used}`).join('\n') : '';
    await sock.sendMessage(group, {text: `📢 Limite de divulgação: ${promoStatus(cfg)}.${lista}${help}`, mentions: top.map(u => u.id)}, {quoted: msg});
    return true;
  }
  if (['off', 'desligar', '0', 'livre'].includes(arg)) { setPromo(cfg, {limit: 0}); save(); await reply('📢 Limite de divulgação desligado.'); return true; }
  if (/^\d+$/.test(arg)) {
    const n = Number(arg);
    if (n < 1 || n > MAX_PROMO) { await reply(`Use um número de 1 a ${MAX_PROMO}.`); return true; }
    setPromo(cfg, {limit: n}); save();
    await reply(`📢 Pronto! Cada membro pode divulgar *${vezes(n)} por dia*. Divulgações a mais são apagadas${s.punish === 'advertir' ? ' com advertência' : ' com um aviso'}. Administradores não têm limite.`);
    return true;
  }
  if (arg === 'intervalo') {
    const n = Number(String(args[1] || '').replace(',', '.'));
    if (!args[1] || !Number.isFinite(n) || n < 0 || n > 23) { await reply('Use /divulgacao intervalo 3 (horas entre uma divulgação e outra; 0 desliga).'); return true; }
    setPromo(cfg, {gapHours: n}); save();
    await reply(n ? `⏳ Cada membro precisa esperar ${n} h entre uma divulgação e outra.` : '⏳ Intervalo entre divulgações desligado.');
    return true;
  }
  if (arg === 'modo') {
    const mode = plain(args[1]);
    if (!['apagar', 'advertir'].includes(mode)) { await reply('Use /divulgacao modo apagar (apaga e avisa) ou /divulgacao modo advertir (apaga e dá advertência).'); return true; }
    setPromo(cfg, {punish: mode}); save();
    await reply(mode === 'advertir' ? '⚠️ Divulgação acima do limite agora gera advertência (3 advertências = remoção).' : '🗑️ Divulgação acima do limite agora só é apagada, com um aviso.');
    return true;
  }
  if (arg === 'links') {
    const v = plain(args[1]);
    if (!['on', 'off'].includes(v)) { await reply('Use /divulgacao links on (libera links dentro do limite, mesmo com o antilink ligado) ou /divulgacao links off.'); return true; }
    setPromo(cfg, {allowLinks: v === 'on', ...(v === 'on' ? {count: {links: true}} : {})}); save();
    await reply(v === 'on' ? `🔗 Links liberados como divulgação: cada membro pode mandar link dentro do limite${s.limit ? '' : ' (defina o limite com /divulgacao 1)'}. Links de golpe continuam bloqueados.` : '🔗 Links voltam a seguir só o antilink.');
    return true;
  }
  if (arg === 'zerar') {
    const target = participant(people, [context?.mentionedJid?.[0], context?.participant]);
    promoReset(cfg, target?.id); save();
    if (target) await sock.sendMessage(group, {text: `✅ Contagem de divulgação de ${tag(target.id)} zerada.`, mentions: [target.id]}, {quoted: msg});
    else await reply('✅ Contagem de divulgação de todos zerada.');
    return true;
  }
  await reply(`📢 Limite de divulgação: ${promoStatus(cfg)}.${help}`);
  return true;
}
