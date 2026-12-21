'use strict';
// Aba "IA e atendimento". Usa $, h, on, api, acao, toast e hora de app.js. Textos do WhatsApp sempre via textContent.
const DIAS_IA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
let iaCfg = null, iaGrupos = [], iaConversas = [], iaTeste = [], iaConvAberta = null;

const dolar = v => 'US$ ' + (v || 0).toFixed(v >= 1 ? 2 : 4);
const linhas = v => String(v || '').split(/[\n,]/).map(s => s.trim()).filter(Boolean);

async function carregarIA() {
  const [cfg, painel, grupos] = await Promise.all([api('/api/ia/config'), api('/api/ia'), api('/api/groups').catch(() => [])]);
  iaCfg = cfg; iaGrupos = grupos;
  preencherIA(cfg);
  desenharPainelIA(painel);
}

// Provedor escolhido no seletor (ainda não salvo) e a parte da tela que depende dele.
const provSel = () => iaCfg?.provedores.find(p => p.id === $('ia-provedor').value) || iaCfg?.provedores[0];
function mostrarProvedor() {
  const p = provSel();
  if (!p) return;
  $('ia-provedor-ajuda').replaceChildren(
    p.creditos ? 'Pago por uso: cada resposta gasta créditos da sua conta neste provedor (não entra como reserva automática). ' : p.gratis ? 'Grátis, mas com limite de mensagens por dia (o limite muda conforme o provedor e o modelo). Quando acabar, a IA volta quando o limite renovar. ' : 'Pago por uso, cobrado na sua conta da Anthropic. É a opção com melhores respostas e uso de ferramentas (transferir para a equipe, salvar dados). ',
    p.id === 'gemini' ? 'Atenção: no plano grátis o Google pode usar as conversas para melhorar os produtos dele. ' : '',
    'Crie a chave em ', h('a', {href: p.site, target: '_blank', rel: 'noopener noreferrer'}, new URL(p.site).host), ' e cole abaixo. Também pode ser a variável ', h('code', {}, p.chave), ' na hospedagem.');
  $('ia-chave-status').textContent = p.configurada ? '✅ Chave configurada. Para trocar, cole a nova e salve.' : '⚠️ Sem chave para este provedor.';
  $('ia-chave').placeholder = p.configurada ? '•••••••• (deixe vazio para manter)' : 'Cole a chave aqui';
  $('ia-chave-remover').classList.toggle('hidden', !p.configurada);
  $('ia-gratis-box').classList.toggle('hidden', !p.gratis);
  $('ia-modelo-gratis').placeholder = p.modeloPadrao ? `padrão: ${p.modeloPadrao}` : '';
  $('ia-modelo-gratis').value = iaCfg.modelosGratis?.[p.id] || '';
  $('ia-modelos-lista').replaceChildren();
  for (const id of ['ia-modelo-box', 'ia-esforco-box']) $(id).classList.toggle('hidden', p.gratis);
  const outras = iaCfg.provedores.filter(o => o.id !== p.id && o.gratis && !o.creditos && o.configurada).map(o => o.nome.split(' —')[0]);
  $('ia-reserva-info').textContent = outras.length ? `Reservas, nesta ordem: ${outras.join(', ')}.` : 'Nenhuma reserva ainda: cadastre a chave de outra IA grátis (escolha no seletor acima, cole a chave e salve).';
}
function preencherIA(c) {
  $('ia-provedor').replaceChildren(...c.provedores.map(p => h('option', {value: p.id, selected: p.id === c.provedor}, p.nome + (p.configurada ? ' ✓' : ''))));
  $('ia-reserva').checked = c.reserva !== false;
  mostrarProvedor();
  const pv = c.privado, gr = c.grupos, p = c.persona;
  $('ia-pv-ativo').checked = pv.ativo;
  $('ia-pv-boasvindas').value = pv.boasVindas;
  $('ia-pv-atraso').value = pv.atrasoSeg;
  $('ia-pv-pausa').value = pv.pausaHumanoMin;
  $('ia-pv-palavras').value = pv.palavrasAtendente.join(', ');
  $('ia-pv-msgatendente').value = pv.mensagemAtendente;
  $('ia-pv-notificar').value = pv.notificar;
  $('ia-pv-ignorar').value = pv.ignorar.join('\n');
  $('ia-pv-contato').checked = pv.enviarContato;
  $('ia-pv-nomeatendente').value = pv.nomeAtendente;
  $('ia-au-entender').checked = pv.audio.entender;
  $('ia-au-responder').value = pv.audio.responder;
  $('ia-au-voz').replaceChildren(...(c.vozes || []).map(v => h('option', {value: v.id, selected: v.id === pv.audio.voz}, v.nome)));
  $('ia-au-aviso').textContent = c.ouveAudio ? 'Os áudios são transcritos com o Google Gemini e, se ele falhar, com o Whisper da Groq (os dois grátis), mesmo que a IA que responde seja outra. A voz neural da resposta (Microsoft Edge) também é gratuita.' : '⚠️ Para entender áudios, cadastre uma chave grátis do Google Gemini ou da Groq: escolha o provedor acima, cole a chave e salve. Depois pode voltar ao provedor que preferir.';
  $('ia-lg-ativo').checked = pv.ligacao.ativo;
  $('ia-lg-rejeitar').checked = pv.ligacao.rejeitar;
  $('ia-lg-voz').replaceChildren(...(c.vozesLigacao || []).map(v => h('option', {value: v.id, selected: v.id === pv.ligacao.voz}, v.nome)));
  $('ia-lg-max').value = pv.ligacao.maxMin;
  $('ia-lg-url').value = pv.ligacao.url || location.origin;
  $('ia-lg-msg').value = pv.ligacao.mensagem;
  $('ia-hr-ativo').checked = pv.horario.ativo;
  $('ia-hr-modo').value = pv.horario.modo || 'ia';
  $('ia-hr-inicio').value = pv.horario.inicio;
  $('ia-hr-fim').value = pv.horario.fim;
  $('ia-hr-msg').value = pv.horario.mensagem;
  $('ia-hr-dias').replaceChildren(...DIAS_IA.map((d, i) => h('label', {class: 'check'}, h('input', {type: 'checkbox', 'data-dia': i, checked: pv.horario.dias.includes(i)}), d)));
  $('ia-gr-ativo').checked = gr.ativo;
  $('ia-gr-nome').value = gr.nomeChamada;
  $('ia-gr-modo').value = gr.modo;
  $('ia-gr-intervalo').value = gr.intervaloSeg;
  $('ia-gr-limite').value = gr.limitePessoaDia;
  $('ia-gr-todos').checked = gr.todos;
  desenharGruposIA();
  $('ia-nome').value = p.nome; $('ia-empresa').value = p.empresa; $('ia-tom').value = p.tom;
  $('ia-instrucoes').value = p.instrucoes; $('ia-conhecimento').value = p.conhecimento;
  tamanhoConhecimento();
  $('ia-modelo').replaceChildren(...c.modelos.map(m => h('option', {value: m.id, selected: m.id === c.modelo}, m.nome)));
  $('ia-esforco').value = c.esforco;
  $('ia-memoria').value = c.memoria;
  $('ia-limite').value = c.limiteDiario;
}

function desenharGruposIA() {
  const marcados = new Set(iaCfg?.grupos.lista || []);
  for (const el of document.querySelectorAll('[data-ia-grupo]')) el.checked ? marcados.add(el.dataset.iaGrupo) : marcados.delete(el.dataset.iaGrupo);
  const f = $('ia-gr-filtro').value.toLowerCase().trim();
  $('ia-gr-lista-box').classList.toggle('hidden', $('ia-gr-todos').checked);
  const lista = iaGrupos.filter(g => g.active).filter(g => !f || (g.subject || '').toLowerCase().includes(f));
  $('ia-gr-lista').replaceChildren(...(lista.length ? lista.map(g => h('label', {class: 'check'}, h('input', {type: 'checkbox', 'data-ia-grupo': g.id, checked: marcados.has(g.id)}), g.subject || g.id))
    : [h('p', {class: 'muted small'}, iaGrupos.length ? 'Nenhum grupo ativo encontrado.' : 'Conecte o WhatsApp e ative o bot nos grupos para escolher aqui.')]));
  if (iaCfg) iaCfg.grupos.lista = [...marcados];
}

function tamanhoConhecimento() {
  const n = $('ia-conhecimento').value.length;
  $('ia-conhecimento-tam').textContent = `${n.toLocaleString('pt-BR')} de 60.000 caracteres. Quanto maior a base, maior o custo de cada resposta (o bot reaproveita a base por alguns minutos para economizar).`;
}

function desenharPainelIA(d) {
  const hoje = d.hoje || {};
  $('ia-stats').replaceChildren(
    stat(d.privado ? 'Ligado' : 'Desligado', 'Atendimento no privado'),
    stat(d.grupos ? 'Ligada' : 'Desligada', 'Conversa nos grupos'),
    stat(`${hoje.respostas || 0} / ${d.limiteDiario}`, 'Respostas hoje'),
    stat(d.gratis ? 'Grátis' : dolar(hoje.custo), d.gratis ? `${d.provedor} · ${d.modelo}` : 'Custo estimado hoje'),
    stat(String(hoje.transferencias || 0), 'Transferidos para a equipe hoje'),
    stat(String(d.totalConversas), 'Conversas no privado'));
  const avisos = [];
  if (!d.chave && (d.privado || d.grupos)) avisos.push(`A IA está ligada, mas falta a chave do ${d.provedor}.`);
  if (d.erro) avisos.push(`Último erro (${hora(d.erro.quando)}): ${d.erro.mensagem}`);
  if (d.reserva && Date.now() - d.reserva.quando < 6 * 3600e3) avisos.push(`A IA principal falhou às ${hora(d.reserva.quando)} e a reserva ${d.reserva.provedor} respondeu no lugar (${d.reserva.motivo}).`);
  if ((hoje.respostas || 0) >= d.limiteDiario) avisos.push('Limite diário de respostas atingido: a IA volta à meia-noite (ou aumente o limite).');
  $('ia-erro').textContent = avisos.join(' · ');
  $('ia-erro').classList.toggle('hidden', !avisos.length);
  iaConversas = d.conversas;
  desenharConversas();
}
function stat(v, l) { return h('div', {class: 'stat'}, h('div', {class: 'v'}, v), h('div', {class: 'l'}, l)); }

function desenharConversas() {
  const f = $('ia-conv-filtro').value.toLowerCase().trim();
  const lista = iaConversas.filter(c => !f || (c.nome || '').toLowerCase().includes(f) || (c.numero || '').includes(f));
  $('ia-conversas').replaceChildren(...(lista.length ? lista.map(c => h('div', {class: 'conv', onclick: () => abrirConversa(c.id)},
    h('div', {}, h('strong', {}, c.nome || ('+' + c.numero)), ' ', h('span', {class: 'muted small'}, '+' + c.numero)),
    h('div', {class: 'tags'},
      c.naoLidas ? h('span', {class: 'badge on'}, `${c.naoLidas} nova(s)`) : null,
      c.pausadoAte ? h('span', {class: 'badge off'}, 'com a equipe') : null,
      c.dados ? h('span', {class: 'badge'}, `📝 ${c.dados}`) : null,
      h('span', {class: 'muted small'}, hora(c.atualizado))),
    h('div', {class: 'ult'}, (c.deQuem === 'u' ? '' : c.deQuem === 'h' ? 'Equipe: ' : 'IA: ') + c.ultima)))
    : [h('p', {class: 'muted small'}, iaConversas.length ? 'Nenhuma conversa encontrada.' : 'Nenhuma conversa ainda. Quando alguém chamar o número no privado com o atendimento ligado, aparece aqui.')]));
}

function bolhas(box, msgs, nome) {
  box.replaceChildren(...msgs.map(m => {
    const cls = m.r === 'u' ? '' : m.r === 'h' ? 'equipe' : m.r === 'x' ? 'acao' : 'eu';
    const quem = m.r === 'u' ? (nome || 'Cliente') : m.r === 'h' ? 'Equipe' : m.r === 'x' ? '' : 'IA';
    return h('div', {class: 'bolha ' + cls}, quem ? h('span', {class: 'quem'}, quem + (m.ts ? ' · ' + hora(m.ts) : '')) : null, m.t);
  }));
  box.scrollTop = box.scrollHeight;
}

async function abrirConversa(id) {
  try {
    const c = await api('/api/ia/conversas/' + encodeURIComponent(id));
    iaConvAberta = c;
    $('ia-conv-titulo').textContent = c.nome || ('+' + c.numero);
    $('ia-conv-info').textContent = `+${c.numero} · ${c.total} resposta(s) da IA` + (c.pausadoAte ? ` · IA pausada até ${hora(c.pausadoAte)}${c.motivoPausa ? ' — ' + c.motivoPausa : ''}` : ' · IA respondendo');
    $('ia-conv-dados').replaceChildren(...Object.entries(c.dados).map(([k, v]) => h('span', {class: 'badge'}, `${k}: ${v}`)));
    $('ia-conv-wa').href = 'https://wa.me/' + c.numero;
    $('ia-conv-retomar').classList.toggle('hidden', !c.pausadoAte);
    bolhas($('ia-conv-msgs'), c.msgs, c.nome);
    if (!$('ia-conv-dialog').open) $('ia-conv-dialog').showModal();
  } catch (e) { toast(e.message, true); }
}
const convUrl = op => '/api/ia/conversas/' + encodeURIComponent(iaConvAberta.id) + (op ? '/' + op : '');
async function apos(r) { if (r) { await abrirConversa(iaConvAberta.id); api('/api/ia').then(desenharPainelIA).catch(() => {}); } }

function coletarIA() {
  return {
    provedor: $('ia-provedor').value, modelosGratis: {...(iaCfg.modelosGratis || {}), ...(provSel()?.gratis ? {[provSel().id]: $('ia-modelo-gratis').value.trim()} : {})},
    modelo: $('ia-modelo').value, esforco: $('ia-esforco').value, memoria: Number($('ia-memoria').value), limiteDiario: Number($('ia-limite').value),
    persona: {nome: $('ia-nome').value, empresa: $('ia-empresa').value, tom: $('ia-tom').value, instrucoes: $('ia-instrucoes').value, conhecimento: $('ia-conhecimento').value},
    privado: {
      ativo: $('ia-pv-ativo').checked, boasVindas: $('ia-pv-boasvindas').value, atrasoSeg: Number($('ia-pv-atraso').value), pausaHumanoMin: Number($('ia-pv-pausa').value),
      palavrasAtendente: linhas($('ia-pv-palavras').value), mensagemAtendente: $('ia-pv-msgatendente').value, notificar: $('ia-pv-notificar').value, ignorar: linhas($('ia-pv-ignorar').value),
      enviarContato: $('ia-pv-contato').checked, nomeAtendente: $('ia-pv-nomeatendente').value,
      audio: {entender: $('ia-au-entender').checked, responder: $('ia-au-responder').value, voz: $('ia-au-voz').value},
      ligacao: {ativo: $('ia-lg-ativo').checked, rejeitar: $('ia-lg-rejeitar').checked, voz: $('ia-lg-voz').value, maxMin: Number($('ia-lg-max').value), url: $('ia-lg-url').value.trim(), mensagem: $('ia-lg-msg').value},
      horario: {ativo: $('ia-hr-ativo').checked, modo: $('ia-hr-modo').value, inicio: $('ia-hr-inicio').value, fim: $('ia-hr-fim').value, mensagem: $('ia-hr-msg').value,
        dias: [...document.querySelectorAll('[data-dia]')].filter(i => i.checked).map(i => Number(i.dataset.dia))},
    },
    grupos: {ativo: $('ia-gr-ativo').checked, todos: $('ia-gr-todos').checked, nomeChamada: $('ia-gr-nome').value, modo: $('ia-gr-modo').value,
      intervaloSeg: Number($('ia-gr-intervalo').value), limitePessoaDia: Number($('ia-gr-limite').value),
      lista: (desenharGruposIA(), iaCfg?.grupos.lista || [])},
  };
}

on('ia-salvar', 'click', async e => {
  const body = coletarIA();
  if (body.privado.notificar && !/^\d{10,15}$/.test(body.privado.notificar.replace(/\D/g, ''))) return toast('Número para avisar a equipe inválido: use país + DDD + número.', true);
  if (body.privado.ligacao.ativo && !/^https?:\/\/[\w.-]+(:\d+)?\/?$/.test(body.privado.ligacao.url)) return toast('Endereço público do painel inválido. Use algo como https://seuapp.squareweb.app', true);
  if (body.privado.ligacao.ativo && !iaCfg.ligaVoz) return toast('A ligação de voz usa a chave do Google Gemini: cadastre-a no provedor acima antes de ligar.', true);
  if (body.privado.enviarContato && !body.privado.notificar) return toast('Para enviar o contato da equipe, preencha o número em "Avisar a equipe neste WhatsApp".', true);
  const r = await acao(e.target, () => api('/api/ia/config', {method: 'PUT', body}), 'Configurações da IA salvas.');
  if (r) { iaCfg = r; preencherIA(r); api('/api/ia').then(desenharPainelIA).catch(() => {}); }
});
on('ia-chave-salvar', 'click', async e => {
  const p = provSel(), v = $('ia-chave').value.trim();
  if (!v) return toast('Cole a chave.', true);
  if (p.id === 'anthropic' && !/^sk-ant-/.test(v)) return toast('A chave da Anthropic começa com "sk-ant-".', true);
  if (await acao(e.target, () => api('/api/keys', {method: 'PUT', body: {[p.chave]: v}}), 'Chave salva.')) { $('ia-chave').value = ''; recarregarIA(p.id); }
});
on('ia-chave-remover', 'click', async e => {
  const p = provSel();
  if (confirm(`Remover a chave do ${p.nome.split(' —')[0]}?`) && await acao(e.target, () => api('/api/keys', {method: 'PUT', body: {[p.chave]: ''}}), 'Chave removida.')) recarregarIA(p.id);
});
// Recarrega mantendo o provedor que está no seletor.
async function recarregarIA(sel) { await carregarIA(); $('ia-provedor').value = sel; mostrarProvedor(); }
on('ia-provedor', 'change', mostrarProvedor);
on('ia-buscar-modelos', 'click', async e => {
  const p = provSel();
  const lista = await acao(e.target, () => api('/api/ia/modelos?provedor=' + p.id));
  if (!lista) return;
  $('ia-modelos-lista').replaceChildren(...lista.map(m => h('option', {value: m})));
  $('ia-modelos-info').textContent = lista.length ? `${lista.length} modelo(s) disponíveis: toque no campo para escolher. Ex.: ${lista.slice(0, 4).join(', ')}` : 'Nenhum modelo grátis encontrado agora. Deixe vazio para usar o padrão.';
  $('ia-modelo-gratis').focus();
});
on('ia-salvar-provedor', 'click', async e => {
  const p = provSel();
  const body = {provedor: p.id, reserva: $('ia-reserva').checked, modelosGratis: {...(iaCfg.modelosGratis || {}), ...(p.gratis ? {[p.id]: $('ia-modelo-gratis').value.trim()} : {})}};
  const r = await acao(e.target, () => api('/api/ia/config', {method: 'PUT', body}), `Agora a IA usa: ${p.nome.split(' —')[0]}.`);
  if (r) { iaCfg = r; preencherIA(r); api('/api/ia').then(desenharPainelIA).catch(() => {}); }
});
on('ia-gr-todos', 'change', desenharGruposIA);
on('ia-gr-filtro', 'input', desenharGruposIA);
on('ia-conhecimento', 'input', tamanhoConhecimento);
on('ia-conv-filtro', 'input', desenharConversas);
on('ia-atualizar', 'click', async e => { const r = await acao(e.target, () => api('/api/ia')); if (r) desenharPainelIA(r); });

// Simulador
async function enviarTeste(btn) {
  const t = $('ia-teste-msg').value.trim();
  if (!t) return;
  iaTeste.push({r: 'u', t});
  $('ia-teste-msg').value = '';
  bolhas($('ia-teste-chat'), [...iaTeste, {r: 'x', t: 'digitando…'}], 'Você');
  const r = await acao(btn, () => api('/api/ia/teste', {method: 'POST', body: {tipo: $('ia-teste-tipo').value, mensagens: iaTeste.filter(m => m.r !== 'x')}}));
  if (r) { for (const a of r.acoes) iaTeste.push({r: 'x', t: a}); if (r.resposta) iaTeste.push({r: 'a', t: r.resposta}); }
  else iaTeste.pop();
  bolhas($('ia-teste-chat'), iaTeste, 'Você');
}
on('ia-teste-enviar', 'click', e => enviarTeste(e.target));
on('ia-teste-msg', 'keydown', e => { if (e.key === 'Enter') { e.preventDefault(); enviarTeste($('ia-teste-enviar')); } });
on('ia-teste-limpar', 'click', () => { iaTeste = []; bolhas($('ia-teste-chat'), [], ''); });
on('ia-teste-tipo', 'change', () => { iaTeste = []; bolhas($('ia-teste-chat'), [], ''); });

// Conversa aberta
on('ia-conv-pausar', 'click', async e => apos(await acao(e.target, () => api(convUrl('pausar'), {method: 'POST', body: {minutos: 120}}), 'IA pausada nesta conversa por 2 horas.')));
on('ia-conv-pausar-dia', 'click', async e => apos(await acao(e.target, () => api(convUrl('pausar'), {method: 'POST', body: {minutos: 1440}}), 'IA pausada nesta conversa por 24 horas.')));
on('ia-conv-retomar', 'click', async e => apos(await acao(e.target, () => api(convUrl('retomar'), {method: 'POST'}), 'A IA voltou a responder esta conversa.')));
on('ia-conv-enviar', 'click', async e => {
  const texto = $('ia-conv-texto').value.trim();
  if (!texto) return;
  const r = await acao(e.target, () => api(convUrl('responder'), {method: 'POST', body: {texto}}), 'Mensagem enviada.');
  if (r) { $('ia-conv-texto').value = ''; apos(r); }
});
on('ia-conv-apagar', 'click', async e => {
  if (!confirm('Apagar o histórico desta conversa? A IA começa do zero com este contato.')) return;
  if (await acao(e.target, () => api(convUrl(), {method: 'DELETE'}), 'Histórico apagado.')) { $('ia-conv-dialog').close(); carregarIA(); }
});
