import {readFileSync, writeFileSync, renameSync, mkdirSync} from 'node:fs';
import {dirname} from 'node:path';

// Chaves de API cadastradas pelo painel (dados/chaves.json). Variáveis de ambiente
// definidas na hospedagem têm prioridade e não são sobrescritas.
export const API_KEYS = {
  KLIPY_API_KEY: {nome: 'KLIPY', site: 'https://klipy.com/developers', uso: 'Figurinhas, GIFs e memes por tema'},
  PIXABAY_API_KEY: {nome: 'Pixabay', site: 'https://pixabay.com/api/docs/', uso: 'Fotos e ilustrações livres, busca em português'},
  BRAVE_API_KEY: {nome: 'Brave Search', site: 'https://brave.com/search/api/', uso: 'Imagens e pesquisa de links (pode ter custo)'},
  ANTHROPIC_API_KEY: {nome: 'Anthropic (Claude)', site: 'https://console.anthropic.com/settings/keys', uso: 'IA: atendimento no privado e conversa nos grupos (pago por uso)'},
  GEMINI_API_KEY: {nome: 'Google Gemini', site: 'https://aistudio.google.com/apikey', uso: 'IA grátis (com limite diário)'},
  GROQ_API_KEY: {nome: 'Groq', site: 'https://console.groq.com/keys', uso: 'IA grátis (com limite diário)'},
  OPENROUTER_API_KEY: {nome: 'OpenRouter', site: 'https://openrouter.ai/settings/keys', uso: 'IA com modelos grátis'},
  CEREBRAS_API_KEY: {nome: 'Cerebras', site: 'https://cloud.cerebras.ai/', uso: 'IA grátis (com limite diário)'},
  MISTRAL_API_KEY: {nome: 'Mistral AI', site: 'https://console.mistral.ai/api-keys', uso: 'IA grátis (plano Experiment)'},
  SAMBANOVA_API_KEY: {nome: 'SambaNova', site: 'https://cloud.sambanova.ai/apis', uso: 'IA grátis (com limite diário)'},
  NVIDIA_API_KEY: {nome: 'NVIDIA NIM', site: 'https://build.nvidia.com/settings/api-keys', uso: 'IA com créditos grátis'},
  HF_TOKEN: {nome: 'Hugging Face', site: 'https://huggingface.co/settings/tokens', uso: 'IA com créditos grátis por mês'},
  XAI_API_KEY: {nome: 'xAI (Grok)', site: 'https://console.x.ai/', uso: 'IA paga por uso (créditos da conta xAI)'},
};
let file = null, saved = {};
const fromEnv = new Set();
export function loadKeys(path = 'dados/chaves.json', env = process.env) {
  file = path;
  for (const name of Object.keys(API_KEYS)) if (env[name] && !(name in saved)) fromEnv.add(name);
  try { saved = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error('chaves.json inválido:', e.message); saved = {}; }
  for (const [name, value] of Object.entries(saved)) if (API_KEYS[name] && !fromEnv.has(name) && typeof value === 'string') env[name] = value;
}
const mask = v => v ? (v.length <= 8 ? '••••' : v.slice(0, 4) + '••••' + v.slice(-4)) : '';
export function listKeys(env = process.env) {
  return Object.entries(API_KEYS).map(([name, info]) => ({name, ...info, configurada: !!env[name], origem: fromEnv.has(name) ? 'hospedagem' : env[name] ? 'painel' : '', mascara: mask(env[name])}));
}
// {NOME: 'valor'} grava; {NOME: ''} remove. Chaves da hospedagem não podem ser trocadas aqui.
export function saveKeys(input, env = process.env) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Object.assign(new Error('Dados inválidos.'), {status: 400});
  for (const [name, value] of Object.entries(input)) {
    if (!API_KEYS[name] || fromEnv.has(name)) continue;
    const v = String(value ?? '').trim();
    if (v && !/^[\w.\-:]{6,200}$/.test(v)) throw Object.assign(new Error(`Chave ${API_KEYS[name].nome} inválida.`), {status: 400});
    if (v) { saved[name] = v; env[name] = v; } else { delete saved[name]; delete env[name]; }
  }
  if (file) { mkdirSync(dirname(file), {recursive: true}); writeFileSync(file + '.tmp', JSON.stringify(saved, null, 2), {mode: 0o600}); renameSync(file + '.tmp', file); }
  return listKeys(env);
}
