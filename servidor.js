import http from 'node:http';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {randomBytes, timingSafeEqual, createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join, dirname} from 'node:path';
import QRCode from 'qrcode';

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const STATIC = {'/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/campanhas.js': ['campanhas.js', 'text/javascript; charset=utf-8'], '/textos.js': ['textos.js', 'text/javascript; charset=utf-8'], '/interacao.js': ['interacao.js', 'text/javascript; charset=utf-8'], '/figurinhas.js': ['figurinhas.js', 'text/javascript; charset=utf-8'], '/comandos.js': ['comandos.js', 'text/javascript; charset=utf-8'], '/cadastro': ['cadastro.html', 'text/html; charset=utf-8'], '/cadastro.js': ['cadastro.js', 'text/javascript; charset=utf-8'], '/trocaadm.js': ['trocaadm.js', 'text/javascript; charset=utf-8'], '/acoes.js': ['acoes.js', 'text/javascript; charset=utf-8'], '/ia.js': ['ia.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8']};
const SESSION_MS = 12 * 60 * 60 * 1000;
export const CALL_PAGE = /^\/ligar\/[\w-]{1,40}\/([\w-]{16,64})\/?$/;
export const CALL_WS = /^\/ligar\/[\w-]{1,40}\/([\w-]{16,64})\/ws$/;
let versionCache = null;
async function assetVersion() {
  if (versionCache) return versionCache;
  const hash = createHash('sha256');
  for (const [name] of Object.values(STATIC)) hash.update(await readFile(join(PUBLIC, name)));
  return (versionCache = hash.digest('hex').slice(0, 12));
}
const COOKIE = 'megatron_painel';

// Senha do painel: variável PAINEL_SENHA ou uma senha gerada e salva em dados/painel-senha.txt.
export async function panelPassword(env = process.env, file = 'dados/painel-senha.txt') {
  if (env.PAINEL_SENHA) return {password: env.PAINEL_SENHA, generated: false};
  try { const saved = (await readFile(file, 'utf8')).trim(); if (saved) return {password: saved, generated: false, file}; }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  const password = randomBytes(9).toString('base64url');
  await mkdir(dirname(file), {recursive: true});
  await writeFile(file, password + '\n', {mode: 0o600});
  return {password, generated: true, file};
}

function sameSecret(a, b) {
  const x = createHash('sha256').update(String(a)).digest();
  const y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(([k, v]) => k && v).map(([k, v]) => [k, decodeURIComponent(v)]));
}
function send(res, status, body, headers = {}) {
  const json = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': json ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    ...headers,
  });
  res.end(json ? JSON.stringify(body) : body);
}
async function readBody(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw Object.assign(new Error('Conteúdo grande demais.'), {status: 413});
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('Conteúdo grande demais.'), {status: 413});
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function readJson(req, limit = 5 * 1024 * 1024) {
  const body = await readBody(req, limit);
  if (!body.length) return {};
  try { return JSON.parse(body.toString('utf8')); }
  catch { throw Object.assign(new Error('JSON inválido.'), {status: 400}); }
}

export function createPanelServer(controller, {password, internalToken = '', now = Date.now} = {}) {
  if (!password) throw new Error('Senha do painel não definida.');
  const sessions = new Map();
  const attempts = new Map();
  const global = {count: 0, since: 0};
  let qrCache = {value: null, image: null};
  const authed = req => {
    // Cópia interna (vários números): o gerenciador já autenticou e envia um token secreto.
    if (internalToken && req.headers['x-painel-token'] && sameSecret(req.headers['x-painel-token'], internalToken)) return true;
    const token = cookies(req)[COOKIE];
    const expires = token && sessions.get(token);
    if (!expires) return false;
    if (expires < now()) { sessions.delete(token); return false; }
    return true;
  };
  const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const secure = req => req.headers['x-forwarded-proto'] === 'https' || !!req.socket.encrypted;

  async function api(req, res, url) {
    const path = url.pathname, method = req.method;
    if (path === '/api/login' && method === 'POST') {
      const ip = clientIp(req);
      const entry = attempts.get(ip) || {count: 0, until: 0};
      if (now() - global.since > 15 * 60 * 1000) Object.assign(global, {count: 0, since: now()});
      // Limite por IP e limite geral (o proxy da hospedagem pode compartilhar o IP).
      if (entry.until > now() || global.count >= 40) return send(res, 429, {erro: 'Muitas tentativas. Aguarde 15 minutos.'});
      const body = await readJson(req, 4096);
      if (!sameSecret(body.senha || '', password)) {
        entry.count++; global.count++;
        if (entry.count >= 8) { entry.until = now() + 15 * 60 * 1000; entry.count = 0; }
        attempts.set(ip, entry);
        return send(res, 401, {erro: 'Senha incorreta.'});
      }
      attempts.delete(ip);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, now() + SESSION_MS);
      for (const [t, exp] of sessions) if (exp < now()) sessions.delete(t);
      return send(res, 200, {ok: true}, {'Set-Cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure(req) ? '; Secure' : ''}`});
    }
    if (!authed(req)) return send(res, 401, {erro: 'Faça login.'});
    // Proteção CSRF: alterações exigem o cabeçalho enviado pelo próprio painel.
    if (method !== 'GET' && req.headers['x-painel'] !== '1') return send(res, 403, {erro: 'Requisição recusada.'});
    if (path === '/api/logout' && method === 'POST') {
      sessions.delete(cookies(req)[COOKIE]);
      return send(res, 200, {ok: true}, {'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`});
    }
    if (path === '/api/status' && method === 'GET') {
      const status = controller.status();
      if (status.qr && status.qr !== qrCache.value) qrCache = {value: status.qr, image: await QRCode.toDataURL(status.qr, {margin: 1, width: 300})};
      return send(res, 200, {...status, qr: undefined, qrImage: status.qr ? qrCache.image : null});
    }
    if (path === '/api/groups' && method === 'GET') return send(res, 200, await controller.groups(url.searchParams.get('force') === '1'));
    const addMatch = /^\/api\/groups\/([^/]+)\/add\/(preview|report)$/.exec(path);
    if (addMatch) {
      const id = decodeURIComponent(addMatch[1]);
      if (addMatch[2] === 'report' && method === 'GET') return send(res, 200, Buffer.from(controller.addReport(id), 'utf8'), {'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="relatorio-adicao.csv"'});
      if (addMatch[2] === 'preview' && method === 'POST') {
        const ddi = /^\d{1,3}$/.test(url.searchParams.get('ddi') || '') ? url.searchParams.get('ddi') : url.searchParams.get('ddi') === '' ? '' : '55';
        if (/json/.test(req.headers['content-type'] || '')) return send(res, 200, await controller.addPreview(id, {text: (await readJson(req, 2 * 1024 * 1024)).text, ddi}));
        return send(res, 200, await controller.addPreview(id, {bytes: await readBody(req, 5 * 1024 * 1024), filename: url.searchParams.get('nome') || '', ddi}));
      }
    }
    const exportMatch = /^\/api\/(?:groups\/([^/]+)\/export|export)$/.exec(path);
    if (exportMatch && method === 'GET') {
      const file = await controller.exportMembers(exportMatch[1] ? decodeURIComponent(exportMatch[1]) : null, url.searchParams.get('formato') === 'txt' ? 'txt' : 'csv');
      return send(res, 200, Buffer.from(file.content, 'utf8'), {'Content-Type': file.type, 'Content-Disposition': `attachment; filename="${file.filename}"`});
    }
    const membersMatch = /^\/api\/groups\/([^/]+)\/membros$/.exec(path);
    if (membersMatch && method === 'GET') return send(res, 200, await controller.groupMembers(decodeURIComponent(membersMatch[1])));
    const groupMatch = /^\/api\/groups\/([^/]+)(\/action)?$/.exec(path);
    if (groupMatch) {
      const id = decodeURIComponent(groupMatch[1]);
      if (groupMatch[2] && method === 'POST') { const body = await readJson(req); return send(res, 200, await controller.groupAction(id, body.action, body)); }
      if (!groupMatch[2] && method === 'GET') return send(res, 200, await controller.group(id));
      if (!groupMatch[2] && method === 'PATCH') return send(res, 200, await controller.updateGroup(id, await readJson(req)));
    }
    if (path === '/api/broadcast' && method === 'POST') return send(res, 200, await controller.broadcast(await readJson(req)));
    if (path === '/api/blacklist') {
      if (method === 'GET') return send(res, 200, controller.blacklist());
      if (method === 'POST') return send(res, 200, controller.addBlacklist(await readJson(req)));
      if (method === 'DELETE') return send(res, 200, controller.removeBlacklist(await readJson(req)));
    }
    if (path === '/api/relink' && method === 'POST') return send(res, 200, await controller.relink(await readJson(req)));
    if (path === '/api/logs' && method === 'GET') return send(res, 200, controller.logs());
    if (path === '/api/events' && method === 'GET') return send(res, 200, controller.events());
    if (path === '/api/campaigns' && method === 'GET') return send(res, 200, controller.campaigns());
    if (path === '/api/campaigns' && method === 'POST') return send(res, 200, await controller.createCampaign(await readJson(req)));
    const campaignMatch = /^\/api\/campaigns\/([a-f0-9]{12})(\/run)?$/.exec(path);
    if (campaignMatch) {
      const [, id, run] = campaignMatch;
      if (run && method === 'POST') return send(res, 200, controller.runCampaign(id));
      if (!run && method === 'PUT') return send(res, 200, controller.updateCampaign(id, await readJson(req)));
      if (!run && method === 'DELETE') return send(res, 200, controller.removeCampaign(id));
    }
    if (path === '/api/commands' && method === 'GET') return send(res, 200, controller.commands(url.searchParams.get('grupo'), url.searchParams.get('parte') || 'todos'));
    if (path === '/api/stickers' && method === 'GET') return send(res, 200, controller.stickers());
    if (path === '/api/stickers' && method === 'POST') return send(res, 200, await controller.addSticker(await readBody(req, 15 * 1024 * 1024), url.searchParams.get('tags') || ''));
    const stickerMatch = /^\/api\/stickers\/([a-f0-9]{12})(\/img)?$/.exec(path);
    if (stickerMatch) {
      if (stickerMatch[2] && method === 'GET') return send(res, 200, await controller.readSticker(stickerMatch[1]), {'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=86400'});
      if (!stickerMatch[2] && method === 'PUT') return send(res, 200, controller.updateSticker(stickerMatch[1], (await readJson(req)).tags));
      if (!stickerMatch[2] && method === 'DELETE') return send(res, 200, controller.removeSticker(stickerMatch[1]));
    }
    if (path === '/api/keys' && method === 'GET') return send(res, 200, controller.keys());
    if (path === '/api/keys' && method === 'PUT') return send(res, 200, controller.saveKeys(await readJson(req)));
    if (path === '/api/ia' && method === 'GET') return send(res, 200, controller.ia());
    if (path === '/api/ia/config' && method === 'GET') return send(res, 200, controller.iaSettings());
    if (path === '/api/ia/config' && method === 'PUT') return send(res, 200, controller.saveIaSettings(await readJson(req, 512 * 1024)));
    if (path === '/api/ia/modelos' && method === 'GET') return send(res, 200, await controller.iaModels(url.searchParams.get('provedor')));
    if (path === '/api/ia/teste' && method === 'POST') return send(res, 200, await controller.iaTest(await readJson(req)));
    const iaMatch = /^\/api\/ia\/conversas\/([^/]+)(?:\/(pausar|retomar|responder))?$/.exec(path);
    if (iaMatch) {
      const id = decodeURIComponent(iaMatch[1]), op = iaMatch[2];
      if (!op && method === 'GET') return send(res, 200, controller.iaConversation(id));
      if (!op && method === 'DELETE') return send(res, 200, controller.iaRemove(id));
      if (op === 'pausar' && method === 'POST') return send(res, 200, controller.iaPause(id, (await readJson(req)).minutos));
      if (op === 'retomar' && method === 'POST') return send(res, 200, controller.iaResume(id));
      if (op === 'responder' && method === 'POST') return send(res, 200, await controller.iaReply(id, (await readJson(req)).texto));
    }
    if (path === '/api/faq' && method === 'GET') return send(res, 200, controller.faq());
    if (path === '/api/faq' && method === 'POST') return send(res, 200, controller.saveFaq(await readJson(req)));
    if (path === '/api/faq/test' && method === 'POST') return send(res, 200, controller.testFaq((await readJson(req)).text));
    const faqMatch = /^\/api\/faq\/([a-f0-9]{12})$/.exec(path);
    if (faqMatch && method === 'DELETE') return send(res, 200, controller.removeFaq(faqMatch[1]));
    if (path === '/api/texts' && method === 'GET') return send(res, 200, controller.texts());
    if (path === '/api/texts' && method === 'PUT') return send(res, 200, controller.saveTexts(await readJson(req)));
    if (path === '/api/campaign-settings' && method === 'GET') return send(res, 200, controller.campaignSettings());
    if (path === '/api/campaign-settings' && method === 'PUT') return send(res, 200, controller.saveCampaignSettings(await readJson(req)));
    if (path === '/api/campaigns/cancel' && method === 'POST') return send(res, 200, controller.cancelCampaign());
    if (path === '/api/troca-adm' && method === 'GET') return send(res, 200, controller.adminSwapStatus());
    if (path === '/api/troca-adm' && method === 'POST') return send(res, 200, await controller.adminSwapStart(await readJson(req)));
    if (path === '/api/troca-adm/previa' && method === 'POST') return send(res, 200, await controller.adminSwapPreview(await readJson(req)));
    if (path === '/api/troca-adm/cancelar' && method === 'POST') return send(res, 200, controller.adminSwapCancel());
    if (path === '/api/troca-adm/continuar' && method === 'POST') return send(res, 200, await controller.adminSwapResume((await readJson(req)).id));
    if (path === '/api/troca-adm/desfazer' && method === 'POST') return send(res, 200, await controller.adminSwapUndo((await readJson(req)).id));
    if (path === '/api/campaigns/analyze' && method === 'POST') return send(res, 200, controller.analyzeCampaign(await readJson(req)));
    if (path === '/api/campaigns/plan' && method === 'POST') { const body = await readJson(req); return send(res, 200, controller.planCampaigns(Array.isArray(body.keep) ? body.keep.map(String) : [], body.apply === true)); }
    if (path === '/api/copies' && method === 'POST') return send(res, 200, controller.saveCopy(await readJson(req)));
    const copyMatch = /^\/api\/copies\/([a-f0-9]{12})$/.exec(path);
    if (copyMatch && method === 'DELETE') return send(res, 200, controller.removeCopy(copyMatch[1]));
    // Upload da imagem em binário (corpo = arquivo); o tipo é conferido pelo conteúdo.
    if (path === '/api/media' && method === 'POST') return send(res, 200, controller.uploadMedia(await readBody(req, 15 * 1024 * 1024)));
    const mediaMatch = /^\/api\/media\/([a-f0-9]{24})$/.exec(path);
    if (mediaMatch && method === 'GET') {
      const media = await controller.readMedia(mediaMatch[1]);
      return send(res, 200, media.bytes, {'Content-Type': media.mimetype, 'Cache-Control': 'private, max-age=86400'});
    }
    if (path === '/api/backup' && method === 'GET') return send(res, 200, await controller.backup(), {'Content-Disposition': `attachment; filename="megatron-backup-${new Date(now()).toISOString().slice(0, 10)}.json"`});
    if (path === '/api/backup' && method === 'POST') return send(res, 200, controller.restore(await readJson(req, 100 * 1024 * 1024)));
    return send(res, 404, {erro: 'Rota não encontrada.'});
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://painel');
      if (url.pathname === '/health') return send(res, 200, {ok: true, conexao: controller.status().connection});
      // Página pública da ligação de voz (o link com o código secreto é a autorização).
      const call = CALL_PAGE.exec(url.pathname);
      if (call && req.method === 'GET' && controller.callPage) {
        const nonce = randomBytes(16).toString('base64');
        return send(res, 200, controller.callPage(call[1], nonce), {'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
          'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
          'Permissions-Policy': 'microphone=(self), camera=()'});
      }
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      const file = STATIC[url.pathname];
      if (!file || req.method !== 'GET') return send(res, 404, 'Não encontrado');
      let body = await readFile(join(PUBLIC, file[0]));
      // Endereços versionados: o navegador ou o proxy nunca misturam HTML novo com script antigo.
      if (file[0].endsWith('.html')) body = Buffer.from(body.toString('utf8').replaceAll('__VERSAO__', await assetVersion()));
      return send(res, 200, body, {'Content-Type': file[1], 'Cache-Control': 'no-store, max-age=0'});
    } catch (e) {
      if (!e.status) console.error('Erro no painel:', e.message);
      if (!res.headersSent) send(res, e.status || 500, {erro: e.status ? e.message : 'Erro interno. Veja os registros.'});
    }
  });
  // Áudio da ligação de voz (WebSocket). Só o caminho da ligação aceita upgrade.
  let wss = null;
  server.on('upgrade', async (req, socket, head) => {
    const m = CALL_WS.exec(new URL(req.url, 'http://painel').pathname);
    if (!m || !controller.callAttach) return socket.destroy();
    try {
      if (!wss) { const {WebSocketServer} = await import('ws'); wss = new WebSocketServer({noServer: true, maxPayload: 256 * 1024}); }
      wss.handleUpgrade(req, socket, head, ws => { Promise.resolve(controller.callAttach(ws, m[1])).catch(e => { console.error('Ligação:', e.message); try { ws.close(); } catch {} }); });
    } catch (e) { console.error('Ligação: WebSocket indisponível:', e.message); socket.destroy(); }
  });
  return server;
}

export async function startPanel(controller, {env = process.env} = {}) {
  // Rodando sob o gerenciador de números (principal.js): escuta só localmente e confia no token.
  const internal = !!env.PAINEL_TOKEN;
  const {password, generated, file} = internal ? {password: randomBytes(24).toString('hex')} : await panelPassword(env);
  const port = Number(env.PORT || env.PAINEL_PORTA || 80);
  const server = createPanelServer(controller, {password, internalToken: env.PAINEL_TOKEN || ''});
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, env.PAINEL_HOST || '0.0.0.0', resolve); });
  console.log(internal ? `Painel interno na porta ${port}.` : `Painel web disponível na porta ${port}.`);
  if (!internal && !env.PAINEL_SENHA) console.log(generated
    ? `Senha do painel gerada: ${password} (salva em ${file}). Defina PAINEL_SENHA para escolher a sua.`
    : `Senha do painel salva em ${file}. Defina PAINEL_SENHA para trocar.`);
  return server;
}
