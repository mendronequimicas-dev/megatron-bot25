import {format} from 'node:util';

// Guarda as últimas linhas do console para a aba "Registros" do painel.
export function captureLogs(target = console, max = 500) {
  const buffer = [];
  const push = (level, args) => {
    buffer.push({at: Date.now(), level, text: format(...args).slice(0, 2000)});
    if (buffer.length > max) buffer.shift();
  };
  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = target[level].bind(target);
    target[level] = (...args) => { push(level, args); original(...args); };
  }
  return {lines: () => [...buffer], push};
}
