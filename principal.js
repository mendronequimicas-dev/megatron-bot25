import http from 'node:http';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {pipeline} from 'node:stream';
import {randomBytes, createHash, timingSafeEqual} from 'node:crypto';
import {readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, appendFileSync, statSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {panelPassword, CALL_PAGE, CALL_WS} from './servidor/servidor.js';
import {createUsers} from './usuarios.js';

// Gerenciador de números: roda uma cópia do bot (nucleo.js) para cada WhatsApp conectado,
// cada uma com a própria pasta (sessão, grupos, campanhas…). O painel público fica aqui:
// faz o login e encaminha cada requisição para o número escolhido no seletor do painel.
// O número "Principal" usa a pasta raiz, como antes — nada muda para quem já usa um número só.
// Acesso: o dono entra com a senha do painel; os ADMs, com usuário e senha próprios
// (cadastro por link de convite) e veem só os números liberados para eles.
const COOKIE = 'megatron_painel', CONTA = 'megatron_conta', SESSION_MS = 12 * 60 * 60 * 1000;
const fail = (message, status = 400) => Object.assign(new Error(message), {status});
const sameSecret = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(([k, v]) => k && v).map(([k, v]) => [k, decodeURIComponent(v)]));
function json(res, status, body, headers = {}) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers});
  res.end(JSON.stringify(body));
}
async function readJson(req, limit = 16384) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw fail('Conteúdo grande demais.', 413); chunks.push(c); }
  try { return size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch { throw fail('JSON inválido.'); }
}

// Memória disponível: MEMORIA_MB ou o limite do contêiner (cgroup); 512 MB se não souber.
export function memoryLimitMb(env = process.env) {
  if (Number(env.MEMORIA_MB) > 0) return Number(env.MEMORIA_MB);
  for (const f of ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory/memory.limit_in_bytes']) {
    try { const v = Number(readFileSync(f, 'utf8').trim()); if (v > 0 && v < 2 ** 46) return Math.round(v / 1048576); } catch {}
  }
  return 512;
}
// Memória usada por um processo (MB), lida do Linux.
export function rssOf(pid) {
  try { const m = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8')); return m ? Math.round(Number(m[1]) / 1024) : null; } catch { return null; }
}
// Tempo de processador usado por um processo (segundos), lido do Linux.
export function cpuSecondsOf(pid) {
  try { const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return (Number(f[11]) + Number(f[12])) / 100; } catch { return null; }
}
// Teto do heap do JavaScript de cada cópia: força a limpeza de memória antes de estourar o plano.
export const heapFor = (limitMb, n) => Math.max(96, Math.min(256, Math.floor((limitMb * 0.8 - 80) / Math.max(1, n) * 0.6)));
const SIGNALS = {SIGKILL: 'encerrado à força (normalmente falta de memória no servidor)', SIGTERM: 'encerrado pela hospedagem', SIGABRT: 'erro interno do Node.js'};

const escapeHtml = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Página mostrada enquanto o bot do número escolhido sobe; recarrega sozinha.
function waitPage(res, nome) {
  res.writeHead(503, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '3'});
  res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="3"><title>Megatron — iniciando</title></head><body style="font-family:system-ui,sans-serif;background:#0f1115;color:#e6e6e6;display:grid;place-items:center;min-height:90vh;text-align:center"><div><p style="font-size:40px;margin:0">🤖</p><p>O número <strong>${escapeHtml(nome)}</strong> está iniciando…</p><p style="color:#8a8f98;font-size:14px">A página recarrega sozinha em alguns segundos.</p></div></body></html>`);
}

export function createSupervisor({root, script, password, env = process.env, basePort = 3101, maxContas = 5, maxAdms = 3, log = console, spawnFn = spawn, now = Date.now, restartDelay = 5000, memoryMb = memoryLimitMb(env), readRss = rssOf, hangMs = 3 * 60000}) {
  if (!password) throw new Error('Senha do painel não definida.');
  const file = join(root, 'dados', 'contas.json');
  mkdirSync(join(root, 'dados'), {recursive: true});
  let contas;
  try { contas = JSON.parse(readFileSync(file, 'utf8')); } catch { contas = []; }
  if (!Array.isArray(contas) || !contas.some(c => c.id === 'principal')) contas = [{id: 'principal', nome: 'Principal', dir: '.'}, ...(Array.isArray(contas) ? contas.filter(c => c.id !== 'principal') : [])];
  const save = () => { writeFileSync(file + '.tmp', JSON.stringify(contas, null, 2)); renameSync(file + '.tmp', file); };
  const token = randomBytes(24).toString('hex');
  const children = new Map();
  const sessions = new Map(), attempts = new Map(); // sessão → {exp, user: null (dono) | id do ADM}
  const users = createUsers({dir: join(root, 'dados'), maxAdms, now});
  let nextPort = basePort, stopping = false, lastMemoryRestart = 0, watchTimer = null;
  // Quedas e reinícios: ficam no painel (Números) e em dados/quedas.log.
  const quedas = [];
  function registrarQueda(conta, motivo) {
    const item = {quando: now(), conta: conta.id, nome: conta.nome, motivo};
    quedas.push(item); if (quedas.length > 100) quedas.shift();
    const file = join(root, 'dados', 'quedas.log');
    try { if (existsSync(file) && statSync(file).size > 512 * 1024) renameSync(file, file + '.1'); appendFileSync(file, `${new Date(item.quando).toISOString()} [${conta.nome}] ${motivo}\n`); } catch {}
  }

  function startChild(conta) {
    const old = children.get(conta.id);
    const port = old?.port || nextPort++;
    const dir = resolve(root, conta.dir);
    mkdirSync(dir, {recursive: true});
    const childEnv = {...env, PORT: String(port), PAINEL_HOST: '127.0.0.1', PAINEL_TOKEN: token, BOT_CONTA: conta.nome, BOT_CONTA_ID: conta.id};
    delete childEnv.PAINEL_PORTA; delete childEnv.PAINEL;
    // O vínculo automático por número vale só para o Principal; os outros vinculam pelo painel.
    if (conta.id !== 'principal') delete childEnv.BOT_NUMBER;
    const heap = heapFor(memoryMb, contas.length);
    const proc = spawnFn(process.execPath, [`--max-old-space-size=${heap}`, script], {cwd: dir, env: childEnv, stdio: ['ignore', 'pipe', 'pipe']});
    const child = {proc, port, state: 'iniciando', restarts: old?.restarts || 0, total: old?.total || 0, startedAt: now(), stopping: false, lastOk: now(), lastErr: ''};
    children.set(conta.id, child);
    // Limite de registros por número (no máx. 300 linhas a cada 10 s): uma enxurrada de
    // mensagens no console gasta processador do servidor inteiro.
    let janela = now(), linhas = 0, descartadas = 0;
    const prefix = line => {
      if (!line) return;
      if (now() - janela > 10000) {
        if (descartadas) log.log(`[${conta.nome}] … ${descartadas} linha(s) de registro omitida(s) para poupar o servidor.`);
        janela = now(); linhas = 0; descartadas = 0;
      }
      if (++linhas > 300) { descartadas++; return; }
      log.log(`[${conta.nome}] ${line}`);
    };
    for (const stream of [proc.stdout, proc.stderr]) {
      let buf = '';
      stream?.on('data', d => {
        buf += d; const lines = buf.split('\n'); buf = lines.pop(); lines.forEach(prefix);
        if (stream === proc.stderr) for (const l of lines) if (l.trim()) child.lastErr = /heap out of memory|allocation failed/i.test(l) ? 'falta de memória (limite do número atingido)' : child.lastErr || l.trim().slice(0, 200);
      });
      stream?.on('error', () => {});
    }
    proc.on('spawn', () => { child.state = 'rodando'; });
    proc.on('error', e => { log.error(`[${conta.nome}] Não consegui iniciar o bot:`, e.message); child.lastErr = e.message; });
    proc.on('exit', (code, signal) => {
      if (child.stopping || stopping) { child.state = 'parado'; return; }
      child.state = 'reiniciando';
      // Depois de 10 min funcionando, a espera para reiniciar volta ao mínimo.
      if (now() - child.startedAt > 10 * 60000) child.restarts = 0;
      child.restarts++; child.total++;
      const motivo = child.lastErr && /memória/.test(child.lastErr) ? child.lastErr : SIGNALS[signal] || (child.lastErr ? `erro: ${child.lastErr}` : `parou (código ${code})`);
      registrarQueda(conta, motivo);
      const wait = Math.min(60000, restartDelay * 2 ** Math.min(child.restarts - 1, 4));
      log.error(`[${conta.nome}] Bot parou — ${motivo}. Reiniciando em ${Math.round(wait / 1000)} s.`);
      child.timer = setTimeout(() => { if (children.get(conta.id) === child && !stopping) startChild(conta); }, wait);
    });
    return child;
  }
  function stopChild(id, timeout = 8000) {
    const child = children.get(id);
    if (!child) return Promise.resolve();
    child.stopping = true; clearTimeout(child.timer);
    return new Promise(done => {
      if (child.proc.exitCode !== null || child.proc.signalCode) return done();
      const t = setTimeout(() => { child.proc.kill('SIGKILL'); done(); }, timeout);
      child.proc.once('exit', () => { clearTimeout(t); done(); });
      child.proc.kill('SIGTERM');
    });
  }
  // Pergunta à cópia o estado do WhatsApp (conectado, número…).
  function childStatus(child) {
    return new Promise(done => {
      if (!child || child.state !== 'rodando') return done(null);
      const req = http.get({host: '127.0.0.1', port: child.port, path: '/api/status', headers: {'x-painel-token': token}, timeout: 2000}, res => {
        const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => { try { done(JSON.parse(Buffer.concat(chunks).toString())); } catch { done(null); } });
      });
      req.on('error', () => done(null)); req.on('timeout', () => { req.destroy(); done(null); });
    });
  }
  // Sessão válida: {exp, user} com user = null para o dono ou o ADM (ativo) logado.
  const session = req => {
    const t = cookies(req)[COOKIE], s = t && sessions.get(t);
    if (!s) return null;
    if (s.exp < now()) { sessions.delete(t); return null; }
    if (s.user === null) return {owner: true, user: null};
    const user = users.get(s.user);
    if (!user) { sessions.delete(t); return null; }
    return {owner: false, user};
  };
  const allowed = sess => !sess || sess.owner || sess.user.contas === '*' ? contas : contas.filter(c => sess.user.contas.includes(c.id));
  const canUse = (sess, id) => allowed(sess).some(c => c.id === id);
  const selected = (req, sess) => { const id = cookies(req)[CONTA]; const list = allowed(sess); return list.find(c => c.id === id) || list[0] || null; };
  const secureFlag = req => req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  function startSession(req, user, conta) {
    const t = randomBytes(32).toString('hex');
    sessions.set(t, {exp: now() + SESSION_MS, user});
    return [`${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secureFlag(req)}`,
      ...(conta ? [`${CONTA}=${conta}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000${secureFlag(req)}`] : [])];
  }
  const dropSessions = userId => { for (const [t, s] of sessions) if (s.user === userId) sessions.delete(t); };
  const tooMany = req => (attempts.get(ip(req))?.until || 0) > now();
  const failed = req => { const e = attempts.get(ip(req)) || {count: 0, until: 0}; if (++e.count >= 8) { e.until = now() + 15 * 60000; e.count = 0; } attempts.set(ip(req), e); };
  const origin = req => `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim()}`;
  const ownerOnly = sess => { if (!sess.owner) throw fail('Somente o dono do painel pode fazer isso.', 403); };
  const ip = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  const api = {
    token, contas: () => contas, children,
    users,
    async list(req, sess = null) {
      const sel = selected(req, sess)?.id;
      return Promise.all(allowed(sess).map(async c => {
        const child = children.get(c.id);
        const st = await childStatus(child);
        const ultima = quedas.filter(q => q.conta === c.id).at(-1) || null;
        return {id: c.id, nome: c.nome, selected: c.id === sel, processo: child?.state || 'parado', conexao: st?.connection || null, numero: st?.account?.id || null, nomeWhatsApp: st?.account?.name || '', grupos: st?.groupsActive ?? null,
          memoria: child?.proc?.pid ? readRss(child.proc.pid) : null, cpu: child?.cpu ?? null, reinicios: child?.total || 0, ultimaQueda: ultima && {quando: ultima.quando, motivo: ultima.motivo}};
      }));
    },
    add(nome) {
      nome = String(nome || '').trim().slice(0, 40);
      if (!nome) throw fail('Dê um nome para o número (ex.: Vendas 2).');
      if (contas.length >= maxContas) throw fail(`Limite de ${maxContas} números. Cada número usa memória do servidor (cerca de 100–150 MB).`);
      if (contas.some(c => c.nome.toLowerCase() === nome.toLowerCase())) throw fail('Já existe um número com esse nome.');
      const id = randomBytes(5).toString('hex');
      const conta = {id, nome, dir: join('instancias', id)};
      contas.push(conta); save();
      startChild(conta);
      return conta;
    },
    rename(id, nome) {
      const conta = contas.find(c => c.id === id);
      if (!conta) throw fail('Número não encontrado.', 404);
      nome = String(nome || '').trim().slice(0, 40);
      if (!nome) throw fail('Dê um nome.');
      conta.nome = nome; save();
      return conta;
    },
    async remove(id) {
      if (id === 'principal') throw fail('O número Principal não pode ser removido.');
      const conta = contas.find(c => c.id === id);
      if (!conta) throw fail('Número não encontrado.', 404);
      await stopChild(id);
      children.delete(id);
      contas = contas.filter(c => c.id !== id); save();
      users.forgetConta(id);
      // Os dados não são apagados: a pasta é renomeada e pode ser recuperada.
      const dir = resolve(root, conta.dir);
      if (existsSync(dir)) try { renameSync(dir, `${dir}-removido-${now()}`); } catch (e) { log.error('Não consegui arquivar a pasta do número:', e.message); }
      return {ok: true};
    },
    async restart(id, motivo = '') {
      const conta = contas.find(c => c.id === id);
      if (!conta) throw fail('Número não encontrado.', 404);
      if (motivo) { registrarQueda(conta, motivo); log.error(`[${conta.nome}] Reiniciando: ${motivo}.`); const ch = children.get(id); if (ch) ch.total++; }
      await stopChild(id);
      const child = children.get(id);
      if (child) child.stopping = false;
      startChild(conta);
      return {ok: true};
    },
    startAll(watchMs = 30000) {
      for (const c of contas) startChild(c);
      if (watchMs) { watchTimer = setInterval(() => void api.watchdog().catch(e => log.error('Falha no vigia:', e.message)), watchMs); watchTimer.unref?.(); }
    },
    async stopAll() { stopping = true; clearInterval(watchTimer); await Promise.all([...children.keys()].map(id => stopChild(id))); },
    quedas: () => quedas,
    // Vigia: reinicia a cópia que travou (sem responder) e, com a memória quase no limite do
    // plano, a cópia que mais usa — antes que a hospedagem desligue tudo. A sessão do WhatsApp é mantida.
    async watchdog() {
      for (const c of contas) {
        const child = children.get(c.id);
        if (!child || child.state !== 'rodando' || child.stopping) continue;
        if (await childStatus(child)) child.lastOk = now();
        else if (now() - child.lastOk > hangMs) { child.lastOk = now(); await api.restart(c.id, 'travou (não respondia havia 3 min)'); }
      }
      // Uso de processador de cada número desde a última volta do vigia (para o painel).
      for (const c of contas) {
        const child = children.get(c.id), pid = child?.proc?.pid;
        const s = pid ? cpuSecondsOf(pid) : null;
        if (s !== null && child.cpuSample && s >= child.cpuSample.s) child.cpu = Math.round((s - child.cpuSample.s) / Math.max(1, (now() - child.cpuSample.at) / 1000) * 100);
        if (s !== null) child.cpuSample = {s, at: now()};
      }
      const usos = contas.map(c => ({c, child: children.get(c.id)})).filter(x => x.child?.state === 'rodando' && x.child.proc?.pid)
        .map(x => ({...x, rss: readRss(x.child.proc.pid) || 0}));
      const total = (readRss(process.pid) || 0) + usos.reduce((n, x) => n + x.rss, 0);
      if (total > memoryMb * 0.9 && now() - lastMemoryRestart > 5 * 60000) {
        const maior = usos.filter(x => now() - x.child.startedAt > 2 * 60000).sort((a, b) => b.rss - a.rss)[0];
        if (maior) { lastMemoryRestart = now(); await api.restart(maior.c.id, `memória alta (${total} de ${memoryMb} MB) — reiniciado para liberar memória`); }
      }
      return {total, memoryMb};
    },
  };

  async function handle(req, res) {
    const url = new URL(req.url, 'http://painel');
    const path = url.pathname, method = req.method;
    if (path === '/health') return json(res, 200, {ok: true, numeros: contas.length});
    if (path === '/api/login' && method === 'POST') {
      if (tooMany(req)) return json(res, 429, {erro: 'Muitas tentativas. Aguarde 15 minutos.'});
      const body = await readJson(req);
      const usuario = String(body.usuario || '').trim();
      // Usuário e senha de um ADM entram como ADM; a senha do painel sempre entra como dono,
      // mesmo que algo (um e-mail, por exemplo) tenha sido digitado no campo de usuário.
      const user = usuario && usuario.toLowerCase() !== 'dono' ? users.login(usuario, body.senha || '') : null;
      const ok = user || sameSecret(body.senha || '', password);
      if (!ok) { failed(req); return json(res, 401, {erro: usuario ? 'Usuário ou senha incorretos. Se você é o dono, deixe o usuário em branco e use a senha do painel (PAINEL_SENHA).' : 'Senha incorreta.'}); }
      attempts.delete(ip(req));
      return json(res, 200, {ok: true}, {'Set-Cookie': startSession(req, user ? user.id : null)});
    }
    // Cadastro de ADM pelo link de convite (sem login).
    if (path === '/api/cadastro' && method === 'GET') return json(res, 200, users.checkInvite(url.searchParams.get('convite')));
    if (path === '/api/cadastro' && method === 'POST') {
      if (tooMany(req)) return json(res, 429, {erro: 'Muitas tentativas. Aguarde 15 minutos.'});
      if (req.headers['x-painel'] !== '1') return json(res, 403, {erro: 'Requisição recusada.'});
      const body = await readJson(req);
      let user;
      try {
        user = users.register(body, nome => {
          let n = nome, i = 2;
          while (contas.some(c => c.nome.toLowerCase() === n.toLowerCase())) n = `${nome} ${i++}`;
          return api.add(n).id;
        });
      } catch (e) { failed(req); throw e; }
      log.log(`ADM cadastrado: ${user.nome} (${user.usuario}).`);
      const first = user.contas === '*' ? contas[0]?.id : user.contas[0];
      return json(res, 200, {ok: true, nome: user.nome}, {'Set-Cookie': startSession(req, user.id, first)});
    }
    // Ligação de voz: página pública (o código no link é a autorização), servida pela cópia do número do link.
    if (CALL_PAGE.test(path) && method === 'GET') {
      const child = children.get(path.split('/')[2]);
      if (!child || child.state !== 'rodando') return waitPage(res, 'Ligação');
      const headers = {...req.headers};
      delete headers['x-painel-token']; delete headers.cookie;
      const proxy = http.request({host: '127.0.0.1', port: child.port, method, path: req.url, headers}, pres => { res.writeHead(pres.statusCode, pres.headers); pipeline(pres, res, () => {}); });
      proxy.on('error', () => { if (!res.headersSent) waitPage(res, 'Ligação'); else res.destroy(); });
      return pipeline(req, proxy, () => {});
    }
    const isApi = path.startsWith('/api/');
    const sess = session(req);
    if (isApi && !sess) return json(res, 401, {erro: 'Faça login.'});
    if (isApi && method !== 'GET' && req.headers['x-painel'] !== '1') return json(res, 403, {erro: 'Requisição recusada.'});
    if (path === '/api/logout' && method === 'POST') {
      sessions.delete(cookies(req)[COOKIE]);
      return json(res, 200, {ok: true}, {'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`});
    }
    if (path === '/api/eu' && method === 'GET') return json(res, 200, sess.owner ? {papel: 'dono', nome: 'Dono'} : {papel: 'adm', nome: sess.user.nome, usuario: sess.user.usuario});
    if (path === '/api/minha-senha' && method === 'POST') {
      if (sess.owner) throw fail('A senha do dono é a do painel (variável PAINEL_SENHA na hospedagem).');
      const body = await readJson(req);
      return json(res, 200, users.changePassword(sess.user.id, body.atual, body.nova));
    }
    // ADMs: só o dono gerencia.
    if (path === '/api/usuarios' && method === 'GET') { ownerOnly(sess); return json(res, 200, {...users.list(), contas: contas.map(c => ({id: c.id, nome: c.nome})), maxContas}); }
    if (path === '/api/usuarios/convites' && method === 'POST') {
      ownerOnly(sess);
      const body = await readJson(req);
      if (body.acesso === 'novo' && contas.length + users.list().invites.filter(i => i.acesso === 'novo').length >= maxContas) throw fail(`Limite de ${maxContas} números. Para dar um número novo ao ADM, remova um número ou aumente MAX_NUMEROS.`);
      if (Array.isArray(body.acesso) && !body.acesso.every(id => contas.some(c => c.id === id))) throw fail('Número não encontrado.');
      const inv = users.invite({acesso: body.acesso, nome: body.nome});
      return json(res, 200, {...inv, link: `${origin(req)}/cadastro?convite=${inv.token}`});
    }
    const um = /^\/api\/usuarios\/(convites\/)?([a-f0-9]{10})$/.exec(path);
    if (um) {
      ownerOnly(sess);
      const [, convite, id] = um;
      if (convite && method === 'DELETE') return json(res, 200, users.cancelInvite(id));
      if (!convite && method === 'PUT') {
        const body = await readJson(req);
        if (Array.isArray(body.contas) && !body.contas.every(c => contas.some(x => x.id === c))) throw fail('Número não encontrado.');
        const user = users.update(id, body);
        if (body.ativo === false) dropSessions(id);
        return json(res, 200, user);
      }
      if (!convite && method === 'DELETE') { dropSessions(id); return json(res, 200, users.remove(id)); }
    }
    if (path === '/api/contas' && method === 'GET') return json(res, 200, await api.list(req, sess));
    if (path === '/api/contas' && method === 'POST') { ownerOnly(sess); return json(res, 200, api.add((await readJson(req)).nome)); }
    const m = /^\/api\/contas\/([a-z0-9]+)(?:\/(selecionar|renomear|reiniciar))?$/.exec(path);
    if (m) {
      const [, id, action] = m;
      if (!canUse(sess, id)) throw fail('Número não encontrado.', 404);
      if (action === 'selecionar' && method === 'POST') return json(res, 200, {ok: true}, {'Set-Cookie': `${CONTA}=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000${secureFlag(req)}`});
      if (action === 'renomear' && method === 'POST') return json(res, 200, api.rename(id, (await readJson(req)).nome));
      if (action === 'reiniciar' && method === 'POST') return json(res, 200, await api.restart(id));
      if (!action && method === 'DELETE') { ownerOnly(sess); return json(res, 200, await api.remove(id)); }
    }
    // Todo o resto vai para a cópia do número escolhido. As páginas e arquivos do painel
    // (iguais em todos os números) vêm do primeiro quando não há número escolhido.
    const conta = (sess && selected(req, sess)) || (isApi ? null : contas[0]);
    if (!conta) return json(res, 403, {erro: 'Nenhum número liberado para você. Fale com o dono do painel.'});
    const child = children.get(conta.id);
    const starting = () => isApi ? json(res, 502, {erro: `O número "${conta.nome}" está iniciando. Aguarde alguns segundos.`}) : waitPage(res, conta.nome);
    if (!child || child.state !== 'rodando') return starting();
    const headers = {...req.headers};
    delete headers['x-painel-token'];
    if (isApi) headers['x-painel-token'] = token;
    // pipeline: se o navegador fechar a página ou o número reiniciar no meio, o erro fica
    // só nesta requisição e não derruba o painel.
    const proxy = http.request({host: '127.0.0.1', port: child.port, method, path: req.url, headers}, pres => {
      res.writeHead(pres.statusCode, pres.headers);
      pipeline(pres, res, () => {});
    });
    proxy.on('error', () => { if (!res.headersSent) starting(); else res.destroy(); });
    pipeline(req, proxy, () => {});
  }
  api.server = http.createServer((req, res) => {
    handle(req, res).catch(e => { if (!e.status) log.error('Erro no painel:', e.message); if (!res.headersSent) json(res, e.status || 500, {erro: e.status ? e.message : 'Erro interno.'}); });
  });
  // Áudio da ligação de voz: o WebSocket do navegador é repassado, sem alteração, à cópia do número do link.
  api.server.on('upgrade', (req, socket, head) => {
    const path = new URL(req.url, 'http://painel').pathname;
    const child = CALL_WS.test(path) && children.get(path.split('/')[2]);
    if (!child || child.state !== 'rodando') return socket.destroy();
    const upstream = net.connect(child.port, '127.0.0.1', () => {
      const lines = [`${req.method} ${req.url} HTTP/1.1`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) if (!/^(cookie|x-painel-token)$/i.test(req.rawHeaders[i])) lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      upstream.write(lines.join('\r\n') + '\r\n\r\n');
      if (head?.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    const close = () => { socket.destroy(); upstream.destroy(); };
    upstream.on('error', close); socket.on('error', close);
    upstream.on('close', () => socket.destroy()); socket.on('close', () => upstream.destroy());
  });
  return api;
}

// Início do gerenciador: node principal.js ou node bot.js.
export async function main() {
  // Um erro inesperado não pode desligar o painel e todos os números.
  process.on('uncaughtException', e => console.error('Erro inesperado no gerenciador (continuando):', e?.stack || e));
  process.on('unhandledRejection', e => console.error('Falha não tratada no gerenciador (continuando):', e?.message || e));
  const root = fileURLToPath(new URL('.', import.meta.url));
  process.chdir(root);
  try { process.loadEnvFile?.('.env'); } catch {}
  const env = process.env;
  const {password, generated, file} = await panelPassword(env);
  const sup = createSupervisor({root, script: join(root, 'nucleo.js'), password, env, maxContas: Number(env.MAX_NUMEROS || 5), maxAdms: Number(env.MAX_ADMS || 3)});
  const port = Number(env.PORT || env.PAINEL_PORTA || 80);
  sup.server.listen(port, '0.0.0.0', () => {
    console.log(`Painel web disponível na porta ${port} (${sup.contas().length} número(s), memória do plano: ${memoryLimitMb(env)} MB).`);
    if (!env.PAINEL_SENHA) console.log(generated ? `Senha do painel gerada: ${password} (salva em ${file}). Defina PAINEL_SENHA para escolher a sua.` : `Senha do painel salva em ${file}. Defina PAINEL_SENHA para trocar.`);
  });
  sup.startAll();
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await sup.stopAll(); process.exit(0); });
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
