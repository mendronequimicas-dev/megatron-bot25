import {readFileSync, writeFileSync, renameSync, mkdirSync, unlinkSync, existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {randomBytes, createHash} from 'node:crypto';
import {join} from 'node:path';
import {toSticker, animatedWebp} from './internet.js';

// Biblioteca própria de figurinhas e memes: o painel (ou /salvarfig no grupo)
// guarda figurinhas com etiquetas; o /packsticker procura aqui antes da internet.
const fail = (message, status = 400) => Object.assign(new Error(message), {status});
export const normalizeTag = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
export function parseTags(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(/[,\n#]/);
  return [...new Set(list.map(normalizeTag).filter(t => t.length >= 2))].slice(0, 15);
}
const isWebp = b => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';

// Pontuação: etiqueta igual ao pedido > todas as palavras nas etiquetas > alguma palavra.
export function scoreSticker(item, query) {
  const q = normalizeTag(query);
  if (!q) return 0;
  if (item.tags.includes(q)) return 3;
  const words = q.split(' ').filter(w => w.length >= 2);
  const tagWords = new Set(item.tags.flatMap(t => t.split(' ')));
  if (words.length && words.every(w => tagWords.has(w))) return 2;
  return words.some(w => tagWords.has(w)) && words.length <= 2 ? 1 : 0;
}

export function createStickerLibrary({dir = 'dados', convert = toSticker, now = Date.now, random = Math.random} = {}) {
  const folder = join(dir, 'figurinhas'), file = join(dir, 'figurinhas.json');
  mkdirSync(folder, {recursive: true});
  let items;
  try { items = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw new Error('Arquivo figurinhas.json inválido; preserve o arquivo e revise antes de iniciar.'); items = []; }
  const save = () => { writeFileSync(file + '.tmp', JSON.stringify(items, null, 2)); renameSync(file + '.tmp', file); };
  const path = id => join(folder, `${id}.webp`);
  const find = id => { const item = items.find(i => i.id === id); if (!item) throw fail('Figurinha não encontrada.', 404); return item; };
  const api = {
    list: () => [...items].sort((a, b) => b.at - a.at),
    // Recebe imagem, GIF, vídeo curto ou figurinha pronta; guarda sempre como figurinha WebP.
    async add(bytes, tags) {
      if (!Buffer.isBuffer(bytes) || !bytes.length) throw fail('Arquivo vazio.');
      if (bytes.length > 15 * 1024 * 1024) throw fail('Arquivo grande demais (máximo 15 MB).', 413);
      if (items.length >= 1000) throw fail('Limite de 1000 figurinhas na biblioteca.');
      const list = parseTags(tags);
      if (!list.length) throw fail('Informe pelo menos uma etiqueta (ex.: bom dia, gato, risada).');
      const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
      const existing = items.find(i => i.hash === hash);
      if (existing) { existing.tags = [...new Set([...existing.tags, ...list])].slice(0, 15); save(); return existing; }
      let sticker = bytes;
      const animated = isWebp(bytes) && animatedWebp(bytes);
      // Figurinha WebP pronta (inclusive animada) é guardada como está; o resto é convertido.
      if (!isWebp(bytes) || bytes.length > (animated ? 500 : 100) * 1024) {
        try { sticker = await convert(bytes); } catch (e) { if (e.code === 'ENOENT') throw fail('FFmpeg indisponível para converter a figurinha.', 500); throw fail('Não consegui converter esse arquivo em figurinha. Use JPG, PNG, WEBP, GIF ou vídeo curto.'); }
      }
      const item = {id: randomBytes(6).toString('hex'), hash, tags: list, animated: animatedWebp(sticker), size: sticker.length, at: now(), uses: 0};
      writeFileSync(path(item.id), sticker, {mode: 0o600});
      items.push(item); save();
      return item;
    },
    update(id, tags) {
      const item = find(id), list = parseTags(tags);
      if (!list.length) throw fail('Informe pelo menos uma etiqueta.');
      item.tags = list; save(); return item;
    },
    remove(id) { const item = find(id); items.splice(items.indexOf(item), 1); try { unlinkSync(path(id)); } catch {} save(); return {ok: true}; },
    read: async id => { find(id); return readFile(path(id)); },
    // Melhor correspondência; sorteia entre as de mesma pontuação para variar.
    async pick(query, {animated = false} = {}) {
      let best = 0, pool = [];
      for (const item of items) {
        if (animated && !item.animated) continue;
        if (!existsSync(path(item.id))) continue;
        const score = scoreSticker(item, query);
        if (score > best) { best = score; pool = [item]; } else if (score && score === best) pool.push(item);
      }
      if (!pool.length) return null;
      const item = pool[Math.floor(random() * pool.length)];
      item.uses = (item.uses || 0) + 1; save();
      return {item, sticker: await readFile(path(item.id))};
    },
    backup: async () => Promise.all(items.map(async i => ({...i, base64: existsSync(path(i.id)) ? (await readFile(path(i.id))).toString('base64') : ''}))),
    restore(list) {
      if (!Array.isArray(list)) throw fail('Backup inválido: figurinhas.');
      for (const i of items) try { unlinkSync(path(i.id)); } catch {}
      items = [];
      for (const raw of list) {
        if (!/^[a-f0-9]{12}$/.test(raw?.id || '')) continue;
        const bytes = Buffer.from(String(raw.base64 || ''), 'base64');
        if (!isWebp(bytes)) continue;
        writeFileSync(path(raw.id), bytes, {mode: 0o600});
        const {base64, ...item} = raw;
        items.push({...item, tags: parseTags(item.tags)});
      }
      save();
    },
  };
  return api;
}

// Comandos de figurinha no grupo:
//  /s, /sticker ou /figurinha — transforma a imagem/vídeo enviado (ou respondido) em figurinha (todos)
//  /salvarfig etiquetas — guarda a imagem/figurinha respondida na biblioteca (administradores)
export const stickerCommands = ['/s', '/sticker', '/figurinha', '/salvarfig'];
export async function stickerCommand({command, raw, group, admin, sender, sock, msg, body, download, library, convert = toSticker, cooled}) {
  if (!stickerCommands.includes(command)) return false;
  if (command === '/salvarfig' && !admin) return false;
  const reply = text => sock.sendMessage(group, {text}, {quoted: msg});
  const ctx = body?.extendedTextMessage?.contextInfo || body?.imageMessage?.contextInfo || body?.videoMessage?.contextInfo;
  const quoted = ctx?.quotedMessage;
  const own = body?.imageMessage || body?.videoMessage;
  const media = own ? {key: msg.key, message: msg.message}
    : quoted && (quoted.imageMessage || quoted.videoMessage || quoted.stickerMessage) ? {key: {remoteJid: group, id: ctx.stanzaId, participant: ctx.participant}, message: quoted}
    : null;
  if (!media) { await reply(command === '/salvarfig' ? 'Responda a uma imagem, GIF ou figurinha com /salvarfig etiquetas (ex.: /salvarfig bom dia, café).' : 'Envie uma foto ou vídeo curto com /s na legenda, ou responda a uma imagem com /s.'); return true; }
  const video = body?.videoMessage || (!own ? quoted?.videoMessage : null);
  if (video && Number(video.seconds || 0) > 10) { await reply('O vídeo precisa ter até 10 segundos.'); return true; }
  if (command !== '/salvarfig' && !admin && !cooled(`fig:${group}:${sender.id}`, 20000)) { await reply('⏳ Aguarde 20 segundos entre figurinhas.'); return true; }
  let bytes;
  try { bytes = await download(media, 'buffer', {}); } catch { await reply('Não consegui baixar essa mídia. Envie de novo.'); return true; }
  if (command === '/salvarfig') {
    try { const item = await library.add(bytes, raw); await reply(`✅ Figurinha salva na biblioteca com as etiquetas: ${item.tags.join(', ')}.\nUse /packsticker ${item.tags[0]}`); }
    catch (e) { await reply(e.message); }
    return true;
  }
  try {
    const sticker = media.message.stickerMessage ? bytes : await convert(bytes);
    await sock.sendMessage(group, {sticker}, {quoted: msg});
  } catch (e) { await reply(e.code === 'ENOENT' ? 'FFmpeg indisponível para criar figurinhas.' : 'Não consegui transformar essa mídia em figurinha. Tente outra imagem ou um vídeo mais curto.'); }
  return true;
}
