import {aliases, participant, canBan} from './moderacao.js';
import {t, tag} from './textos.js';

export function blacklistEntry(records, person) {
  const ids = aliases(person);
  return records.find(item => item.ids.some(id => ids.includes(id)));
}
export function addBlacklist(records, person, reason, now = Date.now()) {
  const ids = aliases(person).filter(id => /^\d+@(lid|s\.whatsapp\.net)$/.test(id));
  if (!ids.length) throw new Error('Não foi possível identificar o participante.');
  const old = blacklistEntry(records, person);
  if (old) {
    old.ids = [...new Set([...old.ids, ...ids])];
    old.reason = reason.trim().slice(0, 300);
    return old;
  }
  const item = {ids: [...new Set(ids)], reason: reason.trim().slice(0, 300), addedAt: now};
  records.push(item);
  return item;
}
export function removeBlacklist(records, person) {
  const ids = aliases(person);
  const remaining = records.filter(item => !item.ids.some(id => ids.includes(id)));
  records.splice(0, records.length, ...remaining);
  return remaining.length;
}
export function blacklistRemovalText(person, record) {
  return t('banimentoListaNegra', {membro: tag(person.id), motivo: record.reason});
}
// Retorna IDs removidos, para que não recebam boas-vindas após a exclusão.
export async function enforceBlacklist(socket, group, cfg, records, metadata) {
  if (!cfg?.active || !group.endsWith('@g.us') || !records.length) return [];
  metadata ??= await socket.groupMetadata(group);
  const me = participant(metadata.participants, [socket.user?.id, socket.user?.lid]);
  if (!me?.admin) return [];
  const removed = [];
  for (const person of metadata.participants) {
    const record = blacklistEntry(records, person);
    if (!record || !canBan({admin: true, botAdmin: true, target: person, me, owner: metadata.owner})) continue;
    const result = await socket.groupParticipantsUpdate(group, [person.id], 'remove');
    if (!result?.some(r => String(r.status) === '200')) continue;
    removed.push(...aliases(person));
    await socket.sendMessage(group, {text: blacklistRemovalText(person, record)}).catch(() => {});
  }
  return removed;
}

export function parseSchedule(open, close) {
  const valid = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '');
  if (!valid(open) || !valid(close) || open === close) return null;
  return {open, close, timeZone: 'America/Sao_Paulo'};
}
export function scheduleState(schedule, now = new Date()) {
  if (!schedule || !parseSchedule(schedule.open, schedule.close)) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(now);
  const time = `${parts.find(p => p.type === 'hour').value}:${parts.find(p => p.type === 'minute').value}`;
  const open = schedule.open < schedule.close
    ? time >= schedule.open && time < schedule.close
    : time >= schedule.open || time < schedule.close;
  return {open, announcement: !open};
}
export async function applySchedule(socket, group, cfg, now = new Date(), metadata) {
  if (!cfg?.active || !group.endsWith('@g.us')) return false;
  if(cfg.scheduleOverride && Number(cfg.scheduleOverride.until)>now.getTime())return false;
  const desired = scheduleState(cfg.schedule, now);
  if (!desired) return false;
  metadata ??= await socket.groupMetadata(group);
  const me = participant(metadata.participants, [socket.user?.id, socket.user?.lid]);
  if (!me?.admin || typeof metadata.announce !== 'boolean' || metadata.announce === desired.announcement) return false;
  await socket.groupSettingUpdate(group, desired.announcement ? 'announcement' : 'not_announcement');
  // Verificação atual: só anuncia depois de confirmar a configuração.
  const confirmed = await socket.groupMetadata(group);
  if (confirmed.announce !== desired.announcement) return false;
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(now);
  const currentMinutes = Number(parts.find(p => p.type === 'hour').value) * 60 + Number(parts.find(p => p.type === 'minute').value);
  const [nextHour, nextMinute] = (desired.open ? cfg.schedule.close : cfg.schedule.open).split(':').map(Number);
  const remaining = (nextHour * 60 + nextMinute - currentMinutes + 1440) % 1440;
  const restante = `${Math.floor(remaining / 60)} horas e ${remaining % 60} minutos`;
  const text = desired.open
    ? t('horarioAberto', {fecha: cfg.schedule.close, abre: cfg.schedule.open, restante})
    : t('horarioFechado', {abre: cfg.schedule.open, fecha: cfg.schedule.close, restante});
  await socket.sendMessage(group, {text}).catch(() => {});
  return true;
}
