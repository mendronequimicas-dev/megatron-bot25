import {aliases, links, forbidden} from './moderacao.js';

export function dailyDate(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'}).format(now);
}
export function positiveLimit(value) {
  return /^[1-9]\d*$/.test(value || '') && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}
export function permissionFor(cfg, person) {
  const ids = aliases(person);
  return (cfg.linkPermissions || []).find(p => p.ids.some(id => ids.includes(id)));
}
export function setPermission(cfg, person, limit) {
  cfg.linkPermissions ??= [];
  let item = permissionFor(cfg, person);
  if (!item) { item = {ids: aliases(person), limit, day: '', used: 0}; cfg.linkPermissions.push(item); }
  // Alterar o limite não renova a cota consumida no mesmo dia.
  item.ids = [...new Set([...item.ids, ...aliases(person)])];
  item.limit = limit;
  item.unlimited = limit === null;
  return item;
}
export function linkDecision(cfg, person, text, now = Date.now()) {
  if (!cfg.antiLink || !links(text).length) return {blocked: false};
  const permission = permissionFor(cfg, person);
  if (!permission || (!permission.unlimited && !permission.limit)) return {blocked: forbidden(text, cfg.allowedLinks || [])};
  const day = dailyDate(now);
  const used = permission.day === day ? permission.used : 0;
  const exceeded = !permission.unlimited && used >= permission.limit;
  return {blocked: exceeded, permission, day, used, exceeded};
}
export function consumeLink(decision) {
  if (!decision.permission || decision.blocked) return false;
  decision.permission.day = decision.day;
  decision.permission.used = decision.used + 1;
  return true;
}
