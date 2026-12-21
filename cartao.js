import {createRequire} from 'node:module';

// Cartão de boas-vindas: imagem gerada pelo próprio bot (sem IA), com a foto de perfil de quem
// entrou numa moldura, o número, o nome do grupo e a posição do membro. Usa o resvg (SVG → PNG)
// com a fonte Montserrat; se a biblioteca não estiver instalada, o bot volta às boas-vindas normais.
const require = createRequire(import.meta.url);
let Resvg = null, fonts = [];
try {
  ({Resvg} = require('@resvg/resvg-js'));
  fonts = ['400Regular/Montserrat_400Regular', '600SemiBold/Montserrat_600SemiBold', '800ExtraBold/Montserrat_800ExtraBold']
    .map(f => require.resolve(`@expo-google-fonts/montserrat/${f}.ttf`));
} catch (e) { console.error('Cartão de boas-vindas indisponível (rode npm install):', e.message); }
export const cardAvailable = () => !!Resvg && fonts.length === 3;

const W = 1200, H = 480;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[c]));
// A fonte não tem emojis nem letras "estilizadas": ficam só letras latinas, números e pontuação comum.
export function plain(s, max) {
  let t = String(s || '').normalize('NFC').replace(/[^\p{Script=Latin}\p{N}\s.,:;!?@#&()+\-_/'"|*ºª°$%]/gu, '')
    .replace(/\(\s*\)|\[\s*\]/g, '').replace(/\s+/g, ' ').replace(/[-\s(]+$/, '').trim();
  if (t.length > max) t = t.slice(0, max - 1).trimEnd() + '…';
  return t;
}
// 5554968240054 → +55 54 96824-0054
export function formatPhone(digits) {
  const d = String(digits || '').replace(/\D/g, '');
  if (!d) return '';
  const br = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d);
  return br ? `+55 ${br[1]} ${br[2]}-${br[3]}` : '+' + d;
}
// Tipo da imagem pelos primeiros bytes (a foto do WhatsApp é JPEG).
export function imageType(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf.slice(0, 4).toString() === 'RIFF') return 'image/webp';
  return null;
}
const initials = nome => (plain(nome, 40).split(' ').map(w => (w.match(/\p{L}/u) || [''])[0]).filter(Boolean).slice(0, 2).join('') || '?').toUpperCase();

export function cardSvg({photo = null, nome = '', numero = '', grupo = '', posicao = 0, data = new Date(), cor = '#22d3ee'} = {}) {
  const type = imageType(photo);
  const titulo = plain(nome, 26) || formatPhone(numero) || 'Novo membro';
  const fone = formatPhone(numero);
  const grupoTxt = plain(grupo, 34).toUpperCase() || 'NOSSO GRUPO';
  const quando = new Date(data.getTime() - 3 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('/');
  const foto = type
    ? `<image href="data:${type};base64,${photo.toString('base64')}" x="80" y="78" width="280" height="280" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip)"/>`
    : `<rect x="80" y="78" width="280" height="280" rx="26" fill="url(#avatar)"/><text x="220" y="250" text-anchor="middle" font-family="Montserrat" font-weight="800" font-size="110" fill="#ffffff">${esc(initials(nome || 'Novo membro'))}</text>`;
  const pill = posicao > 0 ? `MEMBRO Nº ${posicao}` : 'NOVO MEMBRO';
  const pillW = 40 + pill.length * 15;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#070b14"/><stop offset="1" stop-color="#121a2e"/></linearGradient>
    <linearGradient id="acc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${cor}"/><stop offset="1" stop-color="#a855f7"/></linearGradient>
    <linearGradient id="avatar" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${cor}"/><stop offset="1" stop-color="#7c3aed"/></linearGradient>
    <radialGradient id="glow" cx="0.85" cy="0.1" r="0.6"><stop offset="0" stop-color="${cor}" stop-opacity="0.22"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow2" cx="0.1" cy="1" r="0.5"><stop offset="0" stop-color="#a855f7" stop-opacity="0.18"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></radialGradient>
    <clipPath id="clip"><rect x="80" y="78" width="280" height="280" rx="26"/></clipPath>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect width="${W}" height="${H}" fill="url(#glow2)"/>
  <text x="430" y="175" font-family="Montserrat" font-weight="800" font-size="150" fill="#ffffff" fill-opacity="0.04" letter-spacing="6">WELCOME</text>
  <rect x="50" y="48" width="340" height="384" rx="34" fill="#0d1424" stroke="url(#acc)" stroke-width="3"/>
  ${foto}
  <rect x="80" y="78" width="280" height="280" rx="26" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="2"/>
  <text x="220" y="392" text-anchor="middle" font-family="Montserrat" font-weight="800" font-size="17" fill="#e2e8f0" letter-spacing="3">USER INFO</text>
  <text x="220" y="417" text-anchor="middle" font-family="Montserrat" font-weight="400" font-size="17" fill="#94a3b8">${esc(fone || 'número oculto')}</text>
  <text x="440" y="208" font-family="Montserrat" font-weight="800" font-size="62" fill="#ffffff">BEM-VINDO(A)!</text>
  <rect x="442" y="228" width="420" height="6" rx="3" fill="url(#acc)"/>
  <text x="440" y="290" font-family="Montserrat" font-weight="600" font-size="34" fill="#f8fafc">${esc(titulo)}</text>
  <text x="440" y="336" font-family="Montserrat" font-weight="600" font-size="22" fill="#94a3b8" letter-spacing="1">GRUPO: <tspan fill="#cbd5e1">${esc(grupoTxt)}</tspan></text>
  <rect x="440" y="370" width="${pillW}" height="46" rx="23" fill="url(#acc)"/>
  <text x="${440 + pillW / 2}" y="400" text-anchor="middle" font-family="Montserrat" font-weight="800" font-size="19" fill="#06121f" letter-spacing="1.5">${esc(pill)}</text>
  <text x="${460 + pillW}" y="400" font-family="Montserrat" font-weight="400" font-size="19" fill="#64748b">${esc(quando)}</text>
</svg>`;
}

export function renderCard(info) {
  if (!cardAvailable()) throw new Error('Biblioteca do cartão não instalada.');
  const r = new Resvg(cardSvg(info), {font: {fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Montserrat'}, fitTo: {mode: 'width', value: W}});
  return r.render().asPng();
}

// Baixa a foto de perfil (pode não existir por privacidade). Limite de 3 MB e 8 s.
export async function fetchPhoto(url, fetchImpl = globalThis.fetch) {
  if (!url) return null;
  try {
    const res = await fetchImpl(url, {signal: AbortSignal.timeout(8000)});
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length && buf.length <= 3 * 1024 * 1024 && imageType(buf) ? buf : null;
  } catch { return null; }
}
