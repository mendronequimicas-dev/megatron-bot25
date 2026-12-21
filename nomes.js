import {readFileSync, writeFileSync, renameSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {aliases} from './moderacao.js';

// Nomes de perfil e números de quem fala nos grupos. O WhatsApp esconde o número de muitos
// participantes (ID "@lid"); com isto, a lista de membros do painel mostra "Maria · +55…".
const MAX = 5000;
export function createNames({dir = 'dados', now = Date.now, saveDelay = 30000} = {}) {
  const file = join(dir, 'nomes.json');
  mkdirSync(dir, {recursive: true});
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch { data = {}; }
  if (typeof data !== 'object' || Array.isArray(data) || !data) data = {};
  let timer = null;
  const saveNow = () => { clearTimeout(timer); timer = null; writeFileSync(file + '.tmp', JSON.stringify(data)); renameSync(file + '.tmp', file); };
  const schedule = () => { if (!timer) { timer = setTimeout(saveNow, saveDelay); timer.unref?.(); } };
  return {
    // person: participante (id, lid, phoneNumber); alt: participantAlt da mensagem.
    remember(person, nome, alt) {
      const ids = aliases({...person, ...(alt ? {phoneNumber: person.phoneNumber || alt} : {})});
      const pn = ids.find(i => i.endsWith('@s.whatsapp.net'));
      const item = {nome: String(nome || '').trim().slice(0, 60), numero: pn ? pn.split('@')[0] : '', at: now()};
      let changed = false;
      for (const id of ids) {
        const old = data[id];
        const next = {nome: item.nome || old?.nome || '', numero: item.numero || old?.numero || '', at: item.at};
        if (!old || old.nome !== next.nome || old.numero !== next.numero || item.at - old.at > 86400000) { data[id] = next; changed = true; }
      }
      if (!changed) return;
      const keys = Object.keys(data);
      if (keys.length > MAX) for (const k of keys.sort((a, b) => data[a].at - data[b].at).slice(0, keys.length - MAX)) delete data[k];
      schedule();
    },
    get(person) {
      for (const id of aliases(person)) if (data[id]) return data[id];
      return null;
    },
    saveNow,
  };
}
