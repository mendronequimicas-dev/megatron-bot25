import {participant} from './moderacao.js';
import {blacklistEntry} from './gestao.js';
export async function approvePending(socket, group, cfg, records = []) {
  if (!cfg?.active || (!cfg.autoApprove && !records.length) || !group.endsWith('@g.us')) return 0;
  const metadata = await socket.groupMetadata(group);
  const me = participant(metadata.participants, [socket.user?.id, socket.user?.lid]);
  if (!me?.admin) return 0;
  const pending = await socket.groupRequestParticipantsList(group);
  const denied = pending.filter(p => blacklistEntry(records, {id: p.jid, phoneNumber: p.phoneNumber, lid: p.lid}));
  const deniedIds = [...new Set(denied.map(p => p.jid).filter(id => typeof id === 'string' && /@(lid|s\.whatsapp\.net)$/.test(id)))];
  for (let i = 0; i < deniedIds.length; i += 10) await socket.groupRequestParticipantsUpdate(group, deniedIds.slice(i, i + 10), 'reject');
  if (!cfg.autoApprove) return 0;
  const ids = [...new Set(pending.map(p => p.jid).filter(id => typeof id === 'string' && /@(lid|s\.whatsapp\.net)$/.test(id) && !deniedIds.includes(id)))];
  let approved = 0;
  // Lotes pequenos; nenhuma entrada é contabilizada antes da confirmação.
  for (let i = 0; i < ids.length; i += 10) {
    const batch = ids.slice(i, i + 10);
    const results = await socket.groupRequestParticipantsUpdate(group, batch, 'approve');
    approved += results.filter(r => batch.includes(r.jid) && String(r.status) === '200').length;
  }
  return approved;
}
