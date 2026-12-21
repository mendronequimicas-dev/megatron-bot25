// Ponto de entrada do Megatron (node bot.js ou node principal.js — tanto faz).
// Por padrão sobe o gerenciador de números (painel com vários WhatsApp e ADMs), que roda
// o núcleo do bot (nucleo.js) num processo para cada número.
// Roda só o núcleo, como antes: quando é uma cópia iniciada pelo gerenciador (PAINEL_TOKEN),
// sem painel (PAINEL=off, modo Termux antigo) ou com BOT_SOZINHO=1.
try { process.loadEnvFile?.(new URL('./.env', import.meta.url)); } catch {}
const env = process.env;
const nucleo = !!env.PAINEL_TOKEN || env.PAINEL === 'off' || env.BOT_SOZINHO === '1';
if (nucleo) await import('./nucleo.js');
else await (await import('./principal.js')).main();
