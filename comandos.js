import {t} from './textos.js';

// Lista única de comandos: usada pelo /comandos no grupo e pela aba "Comandos" do painel.
// quem: 'todos' (qualquer membro) ou 'admin' (membros recebem advertência).
// cond: função opcional (cfg do grupo) — esconde o comando quando o recurso está desligado.
export const COMMANDS = [
  // ---- Para todos ----
  {cmd: '/comandos', desc: 'mostra esta lista (/comandos membros ou /comandos adm)', quem: 'todos', cat: 'Geral'},
  {cmd: '/regras', desc: 'mostra as regras do grupo', quem: 'todos', cat: 'Geral'},
  {cmd: '/s', desc: 'envie ou responda uma foto/vídeo curto com /s e ela vira figurinha', quem: 'todos', cat: 'Figurinhas'},
  {cmd: '/packsticker tema', desc: 'envia uma figurinha sobre o tema', quem: 'todos', cat: 'Figurinhas'},
  {cmd: '/packsticker animado tema', desc: 'envia uma figurinha animada', quem: 'todos', cat: 'Figurinhas'},
  {cmd: '/anunciar produto | preço | cidade | contato', desc: 'publica um anúncio padronizado (com foto: escreva na legenda)', quem: 'todos', cat: 'Anúncios', cond: cfg => cfg?.ads !== false},
  {cmd: '/ranking', desc: 'quem mais participou na semana', quem: 'todos', cat: 'Participação', cond: cfg => cfg?.rankingCommand !== false},
  {cmd: '/divulgacao', desc: 'mostra quantas divulgações você ainda pode fazer hoje', quem: 'todos', cat: 'Anúncios', cond: cfg => cfg?.promo?.limit > 0},
  {cmd: '/sugestao assunto', desc: 'pesquisa na internet e envia links', quem: 'todos', cat: 'Pesquisa'},
  {cmd: '/pesquisar assunto', desc: 'busca na internet (também /buscar)', quem: 'todos', cat: 'Pesquisa'},
  {cmd: '/link nome do site', desc: 'envia a página inicial de um site', quem: 'todos', cat: 'Pesquisa'},
  {cmd: 'Megatron, me sugira…', desc: 'pedido em linguagem natural (ex.: Megatron, me sugira um app de fotos)', quem: 'todos', cat: 'Pesquisa'},

  // ---- Somente administradores ----
  {cmd: '/menu 1', desc: 'menu resumido no grupo', quem: 'admin', cat: 'Geral'},
  {cmd: '/menu 2', desc: 'menu administrativo no privado', quem: 'admin', cat: 'Geral'},
  {cmd: '/status', desc: 'configuração atual do grupo', quem: 'admin', cat: 'Geral'},
  {cmd: '/regras texto', desc: 'altera as regras do grupo', quem: 'admin', cat: 'Geral'},
  {cmd: '/ativar', desc: 'liga o bot no grupo', quem: 'admin', cat: 'Geral'},
  {cmd: '/desativar', desc: 'pausa o bot no grupo', quem: 'admin', cat: 'Geral'},
  {cmd: '/savegp', desc: 'salva o vínculo e as configurações do grupo', quem: 'admin', cat: 'Geral'},
  {cmd: '/addvip', desc: 'marca o grupo como VIP', quem: 'admin', cat: 'Geral'},

  {cmd: 'a', desc: 'abre o grupo na hora', quem: 'admin', cat: 'Grupo'},
  {cmd: 'f', desc: 'fecha o grupo na hora', quem: 'admin', cat: 'Grupo'},
  {cmd: '/horario 06:00 23:59', desc: 'abre e fecha todo dia (Brasília) · /horario off desliga', quem: 'admin', cat: 'Grupo'},
  {cmd: '/adicionar 5517999999999', desc: 'adiciona membros pelo número — vários separados por vírgula; ou envie um arquivo (TXT, CSV, XLSX, VCF) com /adicionar na legenda', quem: 'admin', cat: 'Grupo'},
  {cmd: '/adicionar status', desc: 'andamento da adição em massa (também pausar, continuar e cancelar)', quem: 'admin', cat: 'Grupo'},
  {cmd: '/promover @pessoa', desc: 'torna administrador', quem: 'admin', cat: 'Grupo'},
  {cmd: '/rebaixar @pessoa', desc: 'volta a membro comum', quem: 'admin', cat: 'Grupo'},
  {cmd: '/todos texto', desc: 'marca todos os membros (menção oculta)', quem: 'admin', cat: 'Grupo'},
  {cmd: '/extrair', desc: 'envia no seu privado a planilha com os números dos participantes (/extrair txt: só os números)', quem: 'admin', cat: 'Grupo'},
  {cmd: '/sorteio prêmio', desc: 'sorteia um membro', quem: 'admin', cat: 'Grupo'},
  {cmd: '/ia on', desc: 'liga a conversa com IA no grupo (marque o bot ou chame pelo nome) · /ia off desliga · /ia status', quem: 'admin', cat: 'Grupo'},
  {cmd: '/enquete Pergunta | opção 1 | opção 2', desc: 'enquete do WhatsApp (/enquete multipla … para várias respostas)', quem: 'admin', cat: 'Grupo'},
  {cmd: '/boasvindas on/off', desc: 'liga ou desliga as boas-vindas', quem: 'admin', cat: 'Grupo'},
  {cmd: '/bemvindo texto', desc: 'personaliza as boas-vindas · /bemvindo padrao restaura', quem: 'admin', cat: 'Grupo'},

  {cmd: '/antilink on/off', desc: 'bloqueio de links · /antilink 3 = apaga, adverte e bane no 3º aviso', quem: 'admin', cat: 'Moderação'},
  {cmd: '/flood on/off', desc: 'bloqueio de spam (5 mensagens em 5 s)', quem: 'admin', cat: 'Moderação'},
  {cmd: '/ban @pessoa', desc: 'remove e inclui na lista negra', quem: 'admin', cat: 'Moderação'},
  {cmd: '/avisos @pessoa', desc: 'mostra as advertências', quem: 'admin', cat: 'Moderação'},
  {cmd: '/zerar @pessoa', desc: 'zera as advertências', quem: 'admin', cat: 'Moderação'},
  {cmd: '/mutar @pessoa 30', desc: 'apaga as mensagens da pessoa por 30 min', quem: 'admin', cat: 'Moderação'},
  {cmd: '/desmutar @pessoa', desc: 'libera a pessoa', quem: 'admin', cat: 'Moderação'},
  {cmd: '/deletar ou del', desc: 'responda a uma mensagem para apagá-la', quem: 'admin', cat: 'Moderação'},
  {cmd: '/revelar', desc: 'responda a uma mídia de visualização única para moderação', quem: 'admin', cat: 'Moderação'},
  {cmd: '/bloquear imagem', desc: 'impede membros de enviar imagens (também video, figurinha, audio, documento ou tudo) · /bloquear sem nada mostra o que está bloqueado', quem: 'admin', cat: 'Moderação'},
  {cmd: '/liberar imagem', desc: 'volta a permitir o tipo de mídia', quem: 'admin', cat: 'Moderação'},
  {cmd: '/bloquear modo advertir', desc: 'mídia bloqueada também gera advertência (/bloquear modo apagar: só apaga e avisa)', quem: 'admin', cat: 'Moderação'},
  {cmd: '/palavra add termo', desc: 'proíbe um termo · /palavra del termo remove · /palavras lista', quem: 'admin', cat: 'Moderação'},
  {cmd: '/listanegra add @pessoa motivo', desc: 'inclui na lista negra · /listanegra del NÚMERO · /listanegra listar', quem: 'admin', cat: 'Moderação'},

  {cmd: '/autorizado @pessoa 2', desc: 'libera 2 mensagens com link por dia para a pessoa', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/autorizado https://site.com', desc: 'libera um link exato (ou responda à mensagem com o link)', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/revogar @pessoa', desc: 'retira a autorização (também /revogar link)', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/divulgacao 2', desc: 'cada membro pode divulgar 2 vezes por dia (links, /anunciar e vendas) · /divulgacao off desliga · /divulgacao mostra quem divulgou hoje', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/divulgacao intervalo 3', desc: 'espera mínima de 3 horas entre uma divulgação e outra (0 desliga)', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/divulgacao links on', desc: 'com o antilink ligado, libera links dentro do limite de divulgação', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/divulgacao modo advertir', desc: 'divulgação acima do limite também gera advertência (modo apagar: só avisa)', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/divulgacao zerar @pessoa', desc: 'libera a pessoa para divulgar de novo hoje (sem @: zera todos)', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/cotalinks @pessoa', desc: 'consulta o uso da cota de links', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/addparceiro @pessoa/8', desc: 'parceria com 8 links por dia · sem /8 = ilimitado · /addparceiro listar', quem: 'admin', cat: 'Links e parcerias'},
  {cmd: '/rmparceiro @pessoa', desc: 'remove a parceria', quem: 'admin', cat: 'Links e parcerias'},

  {cmd: '/entrada on/off', desc: 'aprovação de entradas (também /aprovar-pessoas 1 ou 0)', quem: 'admin', cat: 'Entradas'},
  {cmd: '1 ou /aprovar', desc: 'responda ao aviso de pedido de entrada para aprovar', quem: 'admin', cat: 'Entradas'},
  {cmd: '2 ou /recusar', desc: 'responda ao aviso para recusar', quem: 'admin', cat: 'Entradas'},

  {cmd: '/agendar 08:00 texto', desc: 'mensagem automática diária (uteis, fds ou seg,qua,sex; "todos" marca todos)', quem: 'admin', cat: 'Agendamentos'},
  {cmd: '/agendamentos', desc: 'lista as mensagens agendadas', quem: 'admin', cat: 'Agendamentos'},
  {cmd: '/desagendar 1', desc: 'remove um agendamento', quem: 'admin', cat: 'Agendamentos'},

  {cmd: '/salvarfig etiquetas', desc: 'responda a uma imagem/figurinha para guardá-la na biblioteca', quem: 'admin', cat: 'Figurinhas'},
];

// Comandos que também são de administrador, mas que membros podem usar na forma simples
// (ex.: /regras mostra as regras; /regras texto, que altera, continua exclusivo;
// /divulgacao mostra o próprio uso; /divulgacao 2, que configura, é ignorado).
export const MEMBER_ALLOWED = ['/regras', '/divulgacao'];
export const visibleCommands = (cfg, quem) => COMMANDS.filter(c => (!quem || c.quem === quem) && (!c.cond || c.cond(cfg)));

// Lista enviada no grupo: curta e organizada para leitura no celular.
// Cada seção tem um ícone; cada linha, um comando (ou comandos parecidos) e uma descrição curta.
const ADS = cfg => cfg?.ads !== false, RANK = cfg => cfg?.rankingCommand !== false, PROMO = cfg => cfg?.promo?.limit > 0;
export const CHAT_LAYOUT = {
  membros: [
    ['ℹ️', 'GERAL', [['`/comandos`', 'esta lista'], ['`/regras`', 'regras do grupo']]],
    ['🎨', 'FIGURINHAS', [['`/s`', 'foto ou vídeo vira figurinha'], ['`/packsticker gato`', 'figurinha do tema'], ['`/packsticker animado gato`', 'figurinha animada']]],
    ['🛍️', 'ANÚNCIOS', [['`/anunciar`', 'produto | preço | cidade | contato', ADS], ['`/divulgacao`', 'quantas divulgações você ainda tem hoje', PROMO]]],
    ['📊', 'PARTICIPAÇÃO', [['`/ranking`', 'quem mais participou na semana', RANK]]],
    ['🔎', 'PESQUISA', [['`/pesquisar assunto` · `/sugestao assunto`', 'links da internet'], ['`/link site`', 'página inicial de um site'], ['Megatron, me sugira…', 'pedido livre']]],
  ],
  admin: [
    ['⚙️', 'CONFIGURAÇÃO', [['`/ativar` · `/desativar`', 'liga ou pausa o bot'], ['`/status`', 'configuração do grupo'], ['`/menu 1` · `/menu 2`', 'menus'], ['`/regras texto`', 'altera as regras'], ['`/savegp` · `/addvip`', 'salva o grupo · marca VIP']]],
    ['👥', 'GRUPO', [['`a` · `f`', 'abre · fecha agora'], ['`/horario 06:00 23:59`', 'abre e fecha sozinho (`/horario off`)'], ['`/adicionar nº, nº`', 'adiciona membros (ou arquivo com /adicionar na legenda)'], ['`/promover @` · `/rebaixar @`', 'cargo de admin'], ['`/todos texto`', 'marca todos'], ['`/extrair`', 'números dos participantes no seu privado'], ['`/sorteio prêmio`', 'sorteia um membro'], ['`/ia on` · `/ia off`', 'conversa com IA (marque o bot ou chame pelo nome)'], ['`/enquete P | op1 | op2`', 'enquete'], ['`/boasvindas on/off` · `/bemvindo texto`', 'boas-vindas']]],
    ['🛡️', 'MODERAÇÃO', [['`/antilink on/off/3`', 'bloqueio de links'], ['`/flood on/off`', 'bloqueio de spam'], ['`/ban @`', 'remove e põe na lista negra'], ['`/avisos @` · `/zerar @`', 'advertências'], ['`/mutar @ 30` · `/desmutar @`', 'silencia por minutos'], ['`del` · `/deletar`', 'responda para apagar'], ['`/revelar`', 'mídia de visualização única'], ['`/bloquear imagem` · `/liberar imagem`', 'proíbe mídias (video, figurinha, audio, tudo)'], ['`/palavra add/del termo` · `/palavras`', 'palavras proibidas'], ['`/listanegra add/del/listar`', 'lista negra']]],
    ['🔗', 'LINKS E PARCERIAS', [['`/divulgacao 2` · `/divulgacao off`', 'divulgações por pessoa por dia'], ['`/divulgacao intervalo 3` · `links on` · `zerar @`', 'intervalo · libera links · zera'], ['`/autorizado @ 2`', '2 links por dia'], ['`/autorizado link`', 'libera um link'], ['`/revogar @`', 'retira a autorização'], ['`/cotalinks @`', 'uso da cota'], ['`/addparceiro @/8` · `/rmparceiro @`', 'parcerias']]],
    ['🚪', 'ENTRADAS', [['`/entrada on/off`', 'aprovação de entradas'], ['`1` ou `/aprovar` · `2` ou `/recusar`', 'responda ao pedido de entrada']]],
    ['⏰', 'AGENDAMENTOS', [['`/agendar 08:00 texto`', 'mensagem diária'], ['`/agendamentos` · `/desagendar 1`', 'lista · remove']]],
    ['🖼️', 'FIGURINHAS', [['`/salvarfig etiquetas`', 'guarda na biblioteca']]],
  ],
};
function chatSection(sections, cfg) {
  return sections.map(([icon, title, lines]) => {
    const visible = lines.filter(([, , cond]) => !cond || cond(cfg));
    return visible.length ? `${icon} *${title}*\n` + visible.map(([cmd, desc]) => `▸ ${cmd} — ${desc}`).join('\n') : '';
  }).filter(Boolean).join('\n\n');
}
// Mensagens para o grupo: membros e administradores vão em mensagens separadas.
export function commandsMessages(cfg, parte = 'todos') {
  const msgs = [];
  if (parte !== 'admin') msgs.push(`👥 *COMANDOS PARA TODOS*\n━━━━━━━━━━━━━━━\n\n${chatSection(CHAT_LAYOUT.membros, cfg)}`);
  if (parte !== 'membros') msgs.push(`🔐 *SÓ ADMINISTRADORES*\n━━━━━━━━━━━━━━━\n\n${chatSection(CHAT_LAYOUT.admin, cfg)}`);
  msgs[0] = `${t('comandosCabecalho')}\n\n${msgs[0]}`;
  const rodape = t('comandosRodape');
  if (rodape.trim()) msgs[msgs.length - 1] += `\n\n${rodape}`;
  return msgs;
}
export const commandsText = (cfg, parte = 'todos') => commandsMessages(cfg, parte).join('\n\n');
export function commandsPart(arg = '') {
  const a = String(arg).toLowerCase();
  if (/^(adm|admin|admins|administradores?)$/.test(a)) return 'admin';
  if (/^(membros?|usuarios?|usuários?)$/.test(a)) return 'membros';
  return 'todos';
}
