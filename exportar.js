// Extração dos participantes de grupos: planilha CSV (Excel em português usa ";")
// e lista simples de números (uma por linha), útil para colar no "Adicionar membros".
export function participantNumber(p) {
  const pn = [p?.phoneNumber, p?.id, p?.jid].find(v => typeof v === 'string' && v.endsWith('@s.whatsapp.net'));
  return pn ? pn.split('@')[0].split(':')[0] : '';
}
const RANK = {dono: 0, admin: 1, membro: 2};
export function memberRows(meta, {skip = []} = {}) {
  return (meta?.participants || [])
    .filter(p => !skip.some(id => [p.id, p.lid, p.phoneNumber].includes(id)))
    .map(p => ({
      grupo: meta.subject || meta.id || '',
      numero: participantNumber(p),
      admin: p.admin === 'superadmin' ? 'dono' : p.admin ? 'admin' : 'membro',
      id: p.id,
    }))
    .sort((a, b) => RANK[a.admin] - RANK[b.admin] || a.numero.localeCompare(b.numero));
}
const cell = v => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas ao abrir no Excel
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCsv(rows) {
  const header = ['Grupo', 'Número', 'Cargo', 'ID WhatsApp'];
  const lines = rows.map(r => [r.grupo, r.numero || 'oculto pelo WhatsApp', r.admin, r.id].map(cell).join(';'));
  return '﻿' + [header.join(';'), ...lines].join('\r\n') + '\r\n';
}
export function toTxt(rows) {
  return [...new Set(rows.map(r => r.numero).filter(Boolean))].join('\n') + '\n';
}
export function exportSummary(rows) {
  const total = rows.length, visible = rows.filter(r => r.numero).length;
  return {total, visible, hidden: total - visible};
}
export const fileSlug = name => String(name || 'grupo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'grupo';
