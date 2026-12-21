# 🤖 Megatron V27.3 — bot de grupos do WhatsApp + painel web

Bot de moderação e gestão de grupos do WhatsApp (Baileys), agora com **painel web** para gerenciar tudo pelo navegador e pronto para hospedar na **SquareCloud**.

Base: Megatron V19.21 (antilink, antiflood, advertências, lista negra compartilhada, aprovação de entradas, horários, parcerias, figurinhas e pesquisa). O histórico das versões anteriores está em [`LEIA-ME.md`](LEIA-ME.md).

## Novo na V27.3: apaga divulgação sem link e anúncios "que não carregam"

- **Venda em texto** (ex.: "Vendo… Só R$ 197", "renda extra", "link na bio", telefone para contato) de quem **não é parceiro** agora é apagada, com advertência e o aviso "Divulgação só com parceria". Antes só links eram apagados.
- **Anúncios em formato especial** (produto de catálogo, mensagem com botões, convite de outro grupo ou canal) — os que às vezes aparecem como imagem que não carrega — agora são lidos e apagados.
- **Parceiros** (autorizados a divulgar) continuam liberados, inclusive para mandar mídias bloqueadas com /bloquear.
- Liga junto com o antilink. Para grupos que liberam vendas: **Grupos → (grupo) → Funções → "Apagar venda em texto e anúncios de quem não é parceiro"**.
- Fotos sem legenda não têm texto para conferir: para permitir imagens só de ADMs e parceiros, use `/bloquear imagem` no grupo.

## Novo na V27.10: xAI Grok

- **Grok (xAI)** entra como provedor no seletor *IA e atendimento → Provedor de IA e chave* (chave `XAI_API_KEY`, criada em console.x.ai). Modelo padrão `grok-3-mini`; o botão de lista mostra os outros modelos Grok da sua conta.
- O Grok é **pago por uso** (gasta créditos da conta xAI), então **nunca é usado como reserva automática**: só responde se você escolher ele.

## Novo na V27.9: voz de volta, com IA grátis

- **Texto e voz juntos**: mensagem de texto recebe resposta em texto; áudio recebe resposta em **voz neural** grátis (Microsoft Edge). Para responder sempre em áudio ou nunca, use *IA e atendimento → Áudios de voz*.
- **Ouvir áudios com IA grátis**: o Gemini transcreve; se ele falhar ou não houver a chave dele, entra o **Whisper da Groq** (`GROQ_API_KEY`, grátis).
- **Ligação de voz ao vivo** (Gemini Live, grátis): ligue em *Ligação de voz ao vivo* e confira o endereço público do painel.

## Novo na V27.8: atendimento somente em texto

- **Padrão agora é só texto**: a IA entende os áudios do cliente (transcrição pelo Gemini) e responde **em texto**. Não gera áudio sintético. Para voltar a responder em áudio: *IA e atendimento → Áudios de voz → Responder em áudio*.
- **Ligação ao vivo** continua desligada por padrão (não sobe nenhuma página de ligação).
- **Transferência**: quando o cliente pede uma pessoa, recebe o link `https://wa.me/NÚMERO` da equipe (e o cartão de contato) e a IA pausa naquele contato.
- **#voltar** agora funciona igual ao **!voltar**: enviado pela equipe na conversa do cliente, reativa a IA.
- **Horário padrão** para números novos: todos os dias, 06:00 à 00:00 (Brasília). Ligue em *Horário de atendimento*.

## Novo na V27.7: ligação de voz ao vivo com a IA

- **Quem liga para o número fala com a IA por voz.** O WhatsApp não deixa o bot atender chamadas, então o bot recusa a chamada (opcional) e manda um **link**. O cliente abre no celular, toca em **Ligar**, permite o microfone e conversa por voz, ao vivo, com a IA (Google Gemini Live, grátis com a chave do Gemini). A IA cumprimenta, responde com a mesma persona e base de conhecimento do atendimento e, para falar com uma pessoa, orienta a escrever "atendente" no WhatsApp.
- Ligue em **IA e atendimento → Ligação de voz ao vivo**: escolha a voz (8 opções, masculinas e femininas), a duração máxima (padrão 10 min) e confira o **endereço público do painel** (já vem preenchido com o endereço que você está usando). Segue o horário de atendimento: fora dele, quem liga recebe a mensagem de "fora do horário".
- O que foi dito na ligação vai para o **histórico do contato** (a equipe vê no painel e a IA do WhatsApp lembra). No máximo 3 ligações ao mesmo tempo; cada link vale 30 minutos.
- **Transferência com link direto:** ao transferir com "Enviar contato" ligado, o cliente recebe também o link wa.me da equipe, avisando que pode mandar mensagem ou ligar.

## Novo na V27.6: mais IAs grátis e reserva automática

- **5 novas IAs com plano grátis** em **IA e atendimento → Provedor de IA**: **Cerebras** (muito rápida), **Mistral AI** (plano Experiment), **SambaNova**, **NVIDIA NIM** (créditos grátis) e **Hugging Face** (créditos grátis por mês). Junto com Gemini, Groq e OpenRouter, são 8 opções grátis. Escolha no seletor, crie a chave no site indicado, cole e salve. O botão "Buscar modelos disponíveis" mostra os modelos atuais de cada uma.
- **Reserva automática** (vem ligada): se a IA escolhida falhar (limite grátis do dia, fora do ar, sem créditos), o bot tenta na hora as outras IAs grátis que têm chave cadastrada, na ordem da lista. O cliente nem percebe; o painel avisa qual reserva respondeu. Quanto mais chaves grátis você cadastrar, menos a IA fica sem responder.

## Novo na V27.5: atendimento por voz, cartão de contato e IA 24 h

- **A IA entende áudios:** mensagens de voz do cliente no privado são transcritas pelo **Google Gemini** (precisa da chave grátis do Gemini cadastrada, mesmo que a IA que responde seja o Claude, Groq ou OpenRouter). Áudios com mais de 5 minutos não são transcritos.
- **A IA responde em áudio:** a resposta vira um áudio de voz (como se fosse gravado no WhatsApp) com vozes neurais grátis: **Antônio** (masculina), Francisca ou Thalita (femininas). Escolha em **IA e atendimento → Áudios de voz**: responder em áudio *quando o cliente manda áudio* (padrão), *sempre* ou *nunca*. Se a resposta tiver link, ele vai também em texto. Se a voz falhar, a resposta vai em texto.
- **IA 24 h, equipe no horário:** novo modo do horário de atendimento. A IA atende a qualquer hora e o horário vale só para a equipe humana: fora dele, quem pede um atendente recebe a mensagem de "fora do horário" e o aviso para a equipe diz que chegou fora do expediente. O modo antigo (IA só no horário) continua sendo o padrão.
- **Cartão de contato da equipe:** ao transferir, o cliente pode receber o contato do WhatsApp da equipe (número de "Avisar a equipe") com o nome que você escolher.
- **`!voltar`:** quem da equipe atendeu pelo celular do bot pode mandar `!voltar` na conversa do cliente para a IA voltar a atender na hora (a mensagem também chega ao cliente; pelo painel, use "Devolver para a IA").

## Novo na V27.2: cartão de boas-vindas com a foto de quem entrou

- Quando alguém entra, o bot gera um **cartão de boas-vindas** com a **foto de perfil** da pessoa numa moldura, o número, o nome do grupo e a posição ("MEMBRO Nº 214"). Feito pelo próprio bot, sem IA e sem custo. Se a pessoa esconde a foto, aparecem as iniciais.
- Liga e desliga por grupo em **Grupos → (grupo) → Interação → Cartão de boas-vindas** (vem ligado). O texto de boas-vindas vai junto como legenda.
- Também no painel: aviso "Divulgação só com parceria" depois de apagar link não autorizado (Textos do bot → Divulgação).

## Novo na V27.0/27.1: IA no privado e nos grupos (Claude ou IAs grátis)

- **Nova aba 🤖 IA e atendimento.** Cole a chave da Anthropic (ou use a variável `ANTHROPIC_API_KEY` na hospedagem, que vale para todos os números), escreva as instruções e a **base de conhecimento** (produtos, preços, prazos, perguntas frequentes) e ligue o que quiser. Cada número tem a sua própria configuração.
- **Atendimento no privado:** a IA responde quem chama o número, junta mensagens enviadas em sequência, entende **imagens** (ex.: foto de um produto) e pede para escrever quando recebe áudio. Mensagem de boas-vindas opcional.
- **Transferência para uma pessoa:** quando o cliente pede um atendente (palavras configuráveis), reclama, tem problema de pagamento ou a IA não sabe responder, ela avisa o cliente, **pausa naquela conversa** e manda um aviso para o WhatsApp da equipe (opcional) com o motivo e os dados do cliente.
- **A equipe assume quando quiser:** se alguém responder pelo celular do bot ou pelo painel, a IA sai daquela conversa pelo tempo escolhido (padrão 60 min). No painel: lista de conversas, histórico, **responder como equipe**, pausar 2 h / 24 h e devolver para a IA.
- **Dados do cliente:** nome, cidade, e-mail, interesse… que o cliente contar ficam registrados na conversa (mini-CRM).
- **Horário de atendimento:** fora do horário o bot envia um aviso (no máximo a cada 6 h por contato) e não chama a IA. Números que a IA nunca responde.
- **Conversa nos grupos:** o bot responde quando alguém **marca o bot**, **responde a uma mensagem dele** ou **chama pelo nome** (ex.: "megatron, qual o horário?"), lendo as últimas 30 mensagens do grupo para entender o assunto. Opcional: responder também perguntas. Escolha os grupos no painel ou use `/ia on`, `/ia off` e `/ia status` no grupo (ADMs). A moderação continua valendo antes da IA.
- **Custos sob controle:** escolha o modelo (Opus 5.5, Sonnet 5.5 ou Haiku 5.5), limite de respostas por dia, intervalo e limite por pessoa nos grupos. O painel mostra respostas e **custo estimado** do dia. A base de conhecimento é reaproveitada por alguns minutos (cache), o que barateia as respostas.
- **IAs grátis:** além do Claude (pago), dá para usar **Google Gemini**, **Groq** ou **OpenRouter** (modelos gratuitos), com limite de mensagens por dia. Escolha em **Provedor de IA e chave**, cole a chave grátis do serviço e toque em "Buscar modelos disponíveis" (os modelos grátis mudam com frequência). Quando o limite grátis acaba, a IA volta quando ele renovar.
- **Simulador:** converse com a IA no painel antes de ligar (como cliente no privado ou como membro de grupo).
- **Correção:** quando o WhatsApp recusa o número (código 403), o bot para de tentar reconectar sem fim e o painel explica o que fazer.

## Correção na V26.6: menos uso de processador (CPU)

- A biblioteca de criptografia do WhatsApp escrevia no console objetos enormes ("Closing session: SessionEntry {…}") a cada sessão aberta ou fechada — em grupos movimentados, o tempo todo. Essas mensagens agora são descartadas (`silencio.js`), o que reduz muito o uso de processador e limpa o console.
- O bot não baixa mais o histórico de mensagens antigas ao conectar (não usa) e fica online na hora.
- Cada número pode mandar no máximo 300 linhas de registro a cada 10 s ao console; o excesso é omitido com aviso.
- Em **📱 Números** aparece o uso de CPU de cada número.

## Correção na V26.5: links das campanhas sempre clicáveis

- O botão de link não é um recurso oficial do WhatsApp: em alguns celulares (principalmente iPhone) ele aparece mas não abre. Agora cada campanha escolhe **como mandar os links**: **link no texto + botão** (padrão), **só o link no texto** (funciona em todos os celulares) ou **só o botão**. O link escrito no texto sempre pode ser tocado.

## Novo na V26.4: anti-ban na troca de ADMs em massa

- Escolha o **ritmo** antes da prévia: **🐢 Seguro** (padrão: 25–45 s entre grupos, pausa de 10 min a cada 8), **⚖️ Normal** (12–25 s, pausa de 5 min a cada 15) ou **⚡ Rápido** (8–15 s, pausa de 3 min a cada 25 — mais risco).
- Intervalos aleatórios também entre as ações no mesmo grupo; a prévia mostra o **tempo estimado**; durante a troca aparece "Pausa anti-ban até HH:MM". Se o WhatsApp limitar, a troca para sozinha e pode ser continuada depois.

## Correção na V26.3: troca de ADMs não para quando a conexão cai

- Se a conexão com o WhatsApp cair no meio da troca ("Connection Closed"), o bot espera reconectar (até 3 min), usa a conexão nova e repete o grupo — sem parar a troca.
- Troca interrompida (conexão que não voltou, limite do WhatsApp ou cancelamento): botão **▶ Continuar**, que faz só os grupos que faltaram, com as mesmas opções.

## Novo na V26.2: promover a ADM em vários grupos

- **Ações no grupo → 🗂️ Promover a ADM em vários grupos:** digite o número, marque os grupos, veja a prévia e confirme. Ninguém é rebaixado.
- **Pela lista de membros:** Ações no grupo → Promover a ADM → na pessoa, **🗂️ Em vários grupos**. Funciona mesmo quando o WhatsApp esconde o número dela.

## Correção na V26.1: reorganizar horários das campanhas

- O "Organizar horários automaticamente" deixava alguns envios perto demais quando havia muitos horários por dia (ex.: 12 envios cabiam com 70 min entre eles, mas sobravam alertas). Agora os envios são espalhados por igual na faixa toda e depois ajustados um a um: sempre que cabe, os conflitos zeram.
- Quando não cabe (envios demais para a faixa), a janela explica o motivo, mostra o que ainda conflita e oferece um botão para usar o maior espaço mínimo possível. Mesmo assim, dois envios nunca ficam no mesmo minuto.

## Novo na V26: ações no grupo pelo painel e autorizar quem divulga

- **Nova aba ⚡ Ações no grupo** (no celular, na barra de baixo): escolha o grupo e toque na ação — o bot faz no grupo o mesmo que o comando digitado por um ADM. Cada cartão mostra o comando equivalente.
  - **Grupo:** abrir, fechar, enviar as regras, enviar a lista de comandos.
  - **Mensagens:** aviso (com opção de marcar todos), enquete, ranking da semana, sorteio.
  - **Divulgação:** autorizar membro a divulgar, aplicar o limite por pessoa (o bot avisa no grupo), mostrar quem divulgou hoje.
  - **Proteções:** ligar/desligar antilink, antiflood e boas-vindas, com aviso no grupo.
  - **Membros:** promover, rebaixar, silenciar/liberar e banir, escolhendo a pessoa numa lista.
- **Lista de membros do grupo** com busca, nome de perfil e número (quando o WhatsApp mostra), cargo e autorização. Para os números escondidos pelo WhatsApp, o nome aparece depois que a pessoa manda mensagem no grupo.
- **Autorizar a divulgar pela lista:** escolha a pessoa e quantas divulgações por dia (ou ilimitado); com "Avisar no grupo", o bot marca a pessoa avisando, como o `/autorizado @pessoa 2`. Também em Grupos → (grupo) → Autorizados a divulgar.

## Novo na V25.9: trocar ADMs em massa

- **Grupos → 👑 Trocar ADMs em massa:** informe um número e escolha os grupos (todos em que o bot é ADM, ou alguns). O bot pode **tornar o número ADM**, **adicioná-lo** onde ele ainda não está e **tirar o cargo dos outros ADMs** (eles continuam no grupo, como membros).
- **Prévia grupo a grupo** antes de executar: quem vira ADM, quem perde o cargo, grupos pulados.
- **Proteções:** o bot e o criador do grupo nunca perdem o cargo (o WhatsApp não deixa rebaixar o criador); números da lista "continuam ADM" são mantidos; os outros só são rebaixados depois que o número escolhido virou ADM naquele grupo.
- **Ritmo lento** (segundos entre as ações) para proteger o número do bot; para sozinho se o WhatsApp limitar.
- **Desfazer:** devolve o cargo de ADM a quem foi rebaixado. O histórico das últimas trocas fica na mesma janela.

## Novo na V25.8: bot mais estável na hospedagem

- **Erros inesperados não desligam mais o painel nem os números.** O gerenciador ignora e registra o erro; um número com erro grave é reiniciado sozinho (a sessão do WhatsApp continua).
- **Vigia automático a cada 30 s:** reinicia o número que travar (sem responder por 3 min) e, quando a memória chega a 90% do plano, reinicia o número que mais gasta — antes que a hospedagem desligue o app inteiro.
- **Limite de memória por número**, calculado pelo tamanho do plano (lido do servidor ou da variável `MEMORIA_MB`).
- **Motivo das quedas:** em **📱 Números** aparecem a memória de cada número, quantas vezes reiniciou e o motivo da última queda; o histórico fica em `dados/quedas.log`.

## Novo na V25.7: painel com visual novo

- **Computador:** menu lateral organizado em Visão geral, Engajamento e Segurança, com o seletor de número e os atalhos de ADMs, senha e sair.
- **Celular:** barra de navegação embaixo (Início, Grupos, Campanhas, Interação e Mais), menu completo em gaveta, janelas em tela cheia, botões e campos maiores para o toque.
- Tema escuro ou claro conforme o aparelho; cada seção mostra título e descrição; a aba aberta fica no endereço (ex.: `#campanhas`), então atualizar a página não perde o lugar.

## Novo na V25.4: ADMs com cadastro próprio

- **Até 3 ADMs no painel** (variável `MAX_ADMS`), cada um com **usuário e senha próprios**. O dono continua entrando só com a senha do painel (deixa o usuário em branco).
- **Cadastro por link:** topo do painel → **👥 ADMs** → escolha o que o ADM vai gerenciar → **Gerar link de cadastro** → envie pelo WhatsApp. A pessoa abre o link, escolhe usuário e senha e já entra no painel. O link vale por 7 dias e só funciona uma vez.
- **Acesso por número:** "um número novo, só dele" (o painel cria o número e o ADM conecta o WhatsApp dele pelo QR), "todos os números" ou números escolhidos. O ADM vê só os números liberados; o dono pode mudar isso, bloquear ou remover o ADM a qualquer momento (a sessão dele cai na hora).
- O ADM não cria nem remove números e não gerencia outros ADMs. Ele pode trocar a própria senha em **🔑 Minha senha**.
- Senhas guardadas com hash (scrypt) em `dados/usuarios.json`; os links de convite não ficam salvos, só uma impressão (hash) deles.

## Novo na V25.3: planejador de horários das campanhas

- **Agenda dos envios (aba Campanhas):** linha do tempo de cada dia da semana com todos os envios. Envios para os mesmos grupos a menos do espaço mínimo (padrão **60 min**) aparecem em vermelho, com a lista dos conflitos.
- **Organizar horários automaticamente:** redistribui os horários das campanhas diárias dentro da faixa escolhida (padrão 08:00–21:00), o mais longe possível umas das outras nos mesmos grupos. Cada campanha mantém a quantidade de horários e os dias. Mostra o antes → depois e deixa desmarcar as campanhas que devem ficar como estão.
- **No editor da campanha:** ao escolher horários, o painel avisa se algum fica perto de outra campanha e sugere horários livres (escolha quantos por dia e clique em "Usar").
- **Proteção na hora do envio:** se dois envios caírem perto nos mesmos grupos, o bot segura o segundo até completar o espaço mínimo (e envia campanhas de outros grupos enquanto isso). O cartão da campanha mostra "Aguardando…".
- O espaço mínimo e a faixa de horários ficam na **Proteção anti-ban**. Campanhas para grupos diferentes podem sair no mesmo horário.

## Novo na V25.2: limite de divulgação por pessoa

- **Cada membro divulga só N vezes por dia** (1, 2, 3…). O que passar do limite é apagado com um aviso (ou com advertência, se preferir). Reinicia à meia-noite de Brasília.
- **O que conta como divulgação** (escolha no painel): mensagens com link, anúncios do `/anunciar` e mensagens de venda (vendo, promoção, R$, chama no pv, faço entregas…). Conversa normal não conta.
- **Intervalo mínimo opcional** entre uma divulgação e outra (ex.: 3 horas).
- **Liberar links dentro do limite:** com o antilink ligado, links continuam proibidos; ligando esta opção, cada membro pode mandar link dentro do limite. Links de golpe continuam bloqueados.
- Administradores e parceiros com cota própria (`/autorizado @ N`) não entram no limite.
- **Painel:** Grupos → (grupo) → **Limite de divulgação por pessoa**, com a lista de quem divulgou hoje e o botão para zerar.
- **Grupo:** `/divulgacao 2`, `/divulgacao off`, `/divulgacao intervalo 3`, `/divulgacao links on`, `/divulgacao modo advertir`, `/divulgacao zerar @pessoa`. O membro envia `/divulgacao` para ver quantas ainda tem hoje. Os avisos podem ser editados em **Textos do bot**.

## Novo na V25.1: vários números de WhatsApp no mesmo painel

- **Topo do painel → 📱 Números → Adicionar número:** dê um nome (ex.: *Vendas 2*, *ADM Maria*) e o painel abre o número novo na aba **Início** para vincular pelo QR ou pelo código, com o WhatsApp do outro celular.
- **Seletor no topo:** troque entre os números com um clique. Tudo o que você faz no painel (grupos, campanhas, adicionar membros, textos, figurinhas, lista negra, registros, backup) vale **só para o número escolhido**.
- **Cada número é um bot independente:** sessão, grupos e dados próprios (pasta `instancias/<id>`). Se um número cair ou for bloqueado, os outros continuam. O número **Principal** usa as mesmas pastas de antes (`sessao/` e `dados/`): nada muda para quem já usava um número só.
- **Gerenciar:** renomear, reiniciar e remover (os dados do número removido ficam guardados numa pasta `instancias/<id>-removido-…`).
- **Memória:** cada número usa cerca de 100–150 MB. No plano de 512 MB cabem 2 ou 3 números com folga. O limite padrão é 5 (variável `MAX_NUMEROS`).
- Funciona assim: `bot.js` (o início, como sempre) liga o gerenciador `principal.js`, que mostra o painel e roda uma cópia do núcleo do bot (`nucleo.js`) para cada número, reiniciando sozinho a cópia que parar. Na hospedagem, o arquivo principal pode ser `bot.js` ou `principal.js`: os dois funcionam.

## Novo na V25: adicionar membros em massa por arquivo

- **Arquivos aceitos:** TXT, CSV (inclusive a planilha exportada pelo próprio bot), **planilha do Excel (.xlsx)** e **contatos exportados do celular (.vcf)**. O bot encontra os telefones em qualquer coluna ou linha, coloca o 55 nos números sem código do país (opcional), ignora repetidos e quem já está no grupo, e mostra uma **prévia** antes de começar.
- **Painel:** Grupos → (grupo) → **Adicionar membros em massa** — escolha o arquivo (ou cole a lista), clique em **Ler números**, escolha o ritmo e inicie. Acompanhe a barra de progresso, **pause**, **continue**, **cancele** e baixe o **relatório (CSV)** com o resultado de cada número.
- **Grupo:** envie o arquivo com `/adicionar` na legenda, ou responda a um arquivo ou a um **contato compartilhado** com `/adicionar`. Listas digitadas com mais de 20 números também viram adição em segundo plano. Acompanhe com `/adicionar status`, `pausar`, `continuar` e `cancelar`; o resumo sai no grupo no final.
- **Ritmo anti-ban:** Seguro (20–40 s, pausa de 10 min a cada 15), **Normal** (10–20 s, pausa de 5 min a cada 20) ou Rápido (6–12 s, pausa de 3 min a cada 25). Até 1000 números por vez.
- **Proteções:** se o WhatsApp limitar as ações, a adição **pausa sozinha** para proteger o número; se o bot reiniciar, a adição fica pausada e continua de onde parou com um clique; se o bot perder o admin, para com aviso.
- **Resultados tratados:** adicionado, já estava, sem WhatsApp, lista negra, **privacidade** (a pessoa só aceita convite — o resumo traz o link do grupo; opcionalmente o bot envia o convite oficial no privado, como o app do WhatsApp faz, com mais risco para o número) e **saiu recentemente** (o WhatsApp bloqueia readicionar por um tempo).

## Novo na V24.9: campanhas para qualquer grupo

- Destino da campanha: **Todos os grupos em que o bot está** (padrão — o bot não precisa ser administrador nem estar ativado), **Só grupos com o bot ativo** ou **Escolher grupos**. Campanhas antigas marcadas como "todos os grupos ativos" passam a ir para todos os grupos.
- Grupos **fechados para "somente administradores"** em que o bot não é admin são pulados (o WhatsApp não permite enviar) e aparecem no histórico com o motivo; no seletor de grupos eles ficam marcados com 🔒.
- Correções no painel: a prévia da campanha mostrava "null" e a janela do grupo podia mostrar "false".

## Novo na V24.8: extrair números dos grupos

- Painel: **Grupos → (grupo) → Extrair números** — baixe a **planilha (CSV)**, que abre no Excel, com grupo, número, cargo (dono/admin/membro) e ID, ou **só os números (TXT)** para colar em "Adicionar membros" de outro grupo. O botão **Extrair números de todos os grupos** junta tudo numa planilha.
- No grupo: `/extrair` (admins) envia a planilha **no privado de quem pediu**, sem expor os números no grupo; `/extrair txt` envia só os números.
- Participantes que o WhatsApp oculta pela privacidade (identificador LID sem telefone) aparecem como "oculto pelo WhatsApp".
- Use os números apenas para administrar seus grupos. Pela LGPD, não envie mensagens a quem não autorizou.

## Novo na V24.7: adicionar vários membros de uma vez

- No grupo: `/adicionar 5517999999999, 5511988887777, 5521977776666` (vírgula, ponto e vírgula, uma linha por número ou espaço entre números completos). Um número só continua funcionando como antes.
- No painel: **Grupos → (grupo) → Adicionar membros** — cole a lista; a adição roda em segundo plano e o resultado aparece ali.
- Até **20 números por vez**, com **3 a 6 s entre cada um** para proteger o número do bot. Números repetidos contam uma vez.
- Resumo ao final: adicionados, já estavam no grupo, sem WhatsApp, na lista negra, inválidos e os que **bloqueiam convites pela privacidade** — para esses o bot inclui o **link do grupo** para você enviar.

## Novo na V24.6: bloqueio de mídia por grupo

Impede membros de enviar **imagens**, **vídeos/GIFs**, **figurinhas**, **áudios** ou **documentos** — cada tipo separado, por grupo. Administradores sempre podem enviar; fotos com `/anunciar` ou `/s` na legenda continuam funcionando.

- Painel: **Grupos → (grupo) → Mídias bloqueadas para membros**.
- No grupo: `/bloquear imagem` (ou `video`, `figurinha`, `audio`, `documento`, `tudo`), `/liberar imagem`, e `/bloquear` sozinho mostra o que está bloqueado.
- Modo: **apagar e avisar** (padrão, sem advertência; aviso no máximo 1 por minuto por pessoa) ou **apagar e advertir** (`/bloquear modo advertir`, conta para a remoção na 3ª advertência).
- O aviso pode ser editado em **Textos do bot**; o `/status` mostra as mídias bloqueadas.

## Novo na V24.2: lista de comandos

- **`/comandos`** (ou `/ajuda`, `/help`) no grupo: qualquer pessoa vê a lista separada em **Para todos os membros** e **Somente administradores** (por categoria). `/comandos membros` ou `/comandos adm` mostram só uma parte. Para membros, a lista sai no máximo uma vez a cada 2 min por grupo. Comandos de recursos desligados no grupo (ex.: `/anunciar`) não aparecem.
- Aba **Comandos** no painel: todos os comandos com busca e filtro, botão para enviar a lista num grupo e para copiar o texto.
- **`/regras` liberado para todos os membros** (só leitura, no máximo uma vez a cada 2 min por grupo). Alterar as regras (`/regras texto`) continua exclusivo dos administradores.
- Título e rodapé da lista editáveis em **Textos do bot**. A lista vem de um único arquivo (`comandos.js`), e um teste automático confere que cada comando marcado como "admin" realmente é exclusivo de administradores.

## Novo na V24.1: figurinhas e memes

- **Biblioteca própria** (aba **Figurinhas**): envie imagens, GIFs, vídeos curtos ou figurinhas prontas com etiquetas ("bom dia", "risada"…). O `/packsticker tema` procura aqui primeiro, sorteando entre as que combinam. No grupo, um administrador pode responder a uma imagem ou figurinha com `/salvarfig etiquetas`.
- **`/s`** (ou `/figurinha`, `/sticker`): qualquer membro envia uma foto ou vídeo de até 10 s com `/s` na legenda — ou responde a uma imagem com `/s` — e recebe a figurinha. Pausa de 20 s por pessoa.
- **APIs gratuitas opcionais**, configuradas no painel (aba Figurinhas → Chaves de APIs), sem mexer na hospedagem:
  - **KLIPY** — figurinhas, GIFs e memes por tema ([criar chave](https://klipy.com/developers)).
  - **Pixabay** — fotos e ilustrações livres com busca em português ([criar chave](https://pixabay.com/api/docs/)).
  - **Brave Search** — continua disponível (pode ter custo).

Ordem da busca do `/packsticker`: biblioteca própria → KLIPY → Pixabay → Brave → Bing → Openverse → Wikimedia. Chaves definidas como variáveis na hospedagem (`KLIPY_API_KEY`, `PIXABAY_API_KEY`, `BRAVE_API_KEY`) têm prioridade sobre as do painel. A biblioteca (`dados/figurinhas/`) e as figurinhas entram no backup.

## Novo na V24: pacote de interação

Ligue ou desligue cada função por grupo em **Grupos → (grupo) → Interação**.

| Função | Como funciona |
|---|---|
| **Respostas automáticas** | Aba **Interação** do painel: cadastre gatilhos ("como anunciar", "pix"…) e a resposta. A mesma resposta só se repete após 3 min no grupo; cada pessoa recebe no máximo uma por minuto. Tem um campo para testar. |
| **Enquetes** | `/enquete Pergunta \| opção 1 \| opção 2` (2 a 12 opções; `/enquete multipla …` para várias respostas). Somente administradores. Também pelo painel do grupo. |
| **Ranking semanal** | Conta a participação de cada membro (semana de segunda a domingo, Brasília). `/ranking` mostra o top 10; com o ranking semanal ligado, o bot publica o top 5 toda segunda às 9h. Botão "Publicar ranking agora" no painel. |
| **Boas-vindas com imagem** | Escolha uma imagem por grupo no painel; a mensagem de boas-vindas vai como legenda. Opção de convidar o novato a se apresentar (nome, cidade, o que vende). |
| **Anúncio padronizado** | `/anunciar produto \| preço \| cidade \| contato \| detalhes` — o bot publica o anúncio formatado (com a foto, se o comando estiver na legenda) e apaga a mensagem original. Anúncios com link proibido, ofensa ou golpe seguem a moderação normal. Opção de dica gentil para "vendo…" sem preço (uma por pessoa por dia). |

Todos os textos novos (ranking, modelo do anúncio, dicas, convite) podem ser editados na aba **Textos do bot**. Os dados ficam em `dados/interacao.json` e entram no backup.

## Novo na V23: textos do bot editáveis

Aba **Textos do bot** no painel: troque as frases que o bot envia nos grupos, sem mexer no código. Inclui advertências, flood, banimento ("Modo Força Bruta"), lista negra, "somente administradores", grupo aberto/fechado (manual e por horário), boas-vindas padrão, pedido de entrada, entrada aprovada/recusada, ativado/pausado e parceiro. Cada frase tem:
- variáveis clicáveis (`{membro}`, `{contador}`, `{motivo}`, `{grupo}`…) preenchidas na hora do envio;
- prévia no estilo do WhatsApp;
- botão **Restaurar padrão**.

As frases ficam em `dados/textos.json` e entram no backup. A mensagem de boas-vindas definida num grupo (`/bemvindo` ou painel do grupo) tem prioridade sobre a padrão.

## Novo na V22: proteção anti-ban e botões de link

### 🛡️ Proteção anti-ban (aba Campanhas)
Controla o ritmo dos envios para reduzir o risco de bloqueio do número. Ela **diminui o risco, mas não o elimina**: o WhatsApp decide sozinho. Envie só para grupos onde o bot participa e conteúdo que os membros esperam.

| Opção | O que faz | Padrão |
|---|---|---|
| Perfil de velocidade | 🐢 Conservador (25–60 s, pausa de 5 min a cada 5 grupos), ⚖️ Equilibrado (10–25 s, pausa de 3 min a cada 10), ⚡ Rápido (5–10 s, pausa de 2 min a cada 20) ou 🔧 Personalizado | Equilibrado |
| Intervalo aleatório entre grupos | Tempo sorteado entre o mínimo e o máximo | 10–25 s |
| Pausa longa a cada N grupos | Respiro maior no meio do envio | 3 min a cada 10 |
| "Digitando…" | Mostra o status de digitação antes de cada envio | ligado |
| Limite diário | Máximo de mensagens por dia; ao atingir, o envio para e os grupos restantes ficam no histórico | 300 |
| Horário de silêncio | Sem envios automáticos nesse período | 22:00–07:00 |
| Intervalo entre campanhas | Fila: espera N min entre o fim de uma campanha e o início da próxima | 3 min |
| Atraso aleatório no horário | Começa até N min depois do horário marcado, para não disparar sempre no minuto exato | 5 min |
| Embaralhar grupos | Ordem diferente a cada envio | ligado |
| Parar se o WhatsApp limitar | Interrompe a campanha ao primeiro sinal de limite | ligado |

Cada campanha pode usar o padrão ou escolher outro perfil de velocidade. Durante o envio, o painel mostra uma barra de progresso, as pausas e o botão **Parar envio**. O editor também mostra o tempo estimado e avisa se um horário cai no período de silêncio.

### 🔗 Botões de link
Até 3 botões clicáveis (texto + link) abaixo da imagem e da copy, com rodapé opcional e prévia no editor. Os botões dependem do WhatsApp e podem não aparecer em alguns aparelhos. Se o WhatsApp recusar o envio com botões, o bot envia a mensagem normal com os links no fim do texto, e o histórico registra isso. Teste primeiro num grupo seu.

## Novo na V21: campanhas de imagem + copy

Aba **Campanhas** no painel para enviar imagens com legenda (copy) aos grupos:

- **Quando**: agora, numa **data e hora** marcada ou **repetindo** em horários fixos (vários horários por dia, escolhendo os dias da semana — atalhos para todos os dias, dias úteis e fim de semana). Horário de Brasília.
- **Imagens**: até 10 por campanha (JPG, PNG ou WEBP, até 15 MB; fotos grandes são reduzidas no navegador). Envie **uma por vez alternando** a cada disparo, ou **todas** em cada disparo (a copy vai na primeira).
- **Copy**: editor com botões de *negrito*, _itálico_ e ~riscado~ do WhatsApp, contador de caracteres e variáveis `{grupo}`, `{data}` e `{dia}`. Até 10 **variações** que se alternam a cada envio (ajuda a não parecer spam).
- **Copies salvas**: biblioteca de textos para reutilizar.
- **Prévia** no estilo do WhatsApp, com a imagem e a copy formatada.
- **Destino**: todos os grupos ativos ou grupos escolhidos; opção de marcar todos (menção oculta).
- Envio no ritmo da **proteção anti-ban**, **histórico** de cada envio (sucesso/falha), pausar/retomar, duplicar, editar e "Enviar agora".
- Horário perdido (bot desconectado): envia com até 1 h de atraso (repetição) ou 12 h (data única); depois disso a campanha aparece como *Perdida*.
- O **backup** do painel inclui campanhas, copies e imagens.

As imagens ficam em `dados/midia/` e as campanhas em `dados/campanhas.json`.

## Novo na V20

### Painel web
- **Login com senha** (sessão de 12 h, proteção contra força bruta e CSRF).
- **Conexão**: mostra o status, o **QR code** e o **código de vínculo por número** direto na tela — não precisa de terminal. Botões para novo vínculo e reconexão.
- **Grupos**: lista todos os grupos do bot; liga/desliga bot, antilink, antiflood, boas-vindas, aprovação de entradas e VIP; abre/fecha o grupo na hora; horário automático; regras; links autorizados; palavras proibidas; mensagem de boas-vindas; advertências (zerar); silenciados; parceiros.
- **Enviar mensagem** para um grupo (com opção de marcar todos).
- **Mensagens automáticas agendadas** por grupo (horário, dias da semana, marcar todos).
- **Lista negra**: ver, filtrar, adicionar por número e remover.
- **Atividade** (advertências, banimentos, flood…) e **Registros** do console.
- **Backup/restauração** dos grupos e da lista negra em JSON.
- Funciona no celular.

### Novos comandos (somente administradores)
| Comando | O que faz |
|---|---|
| `/todos texto` | Marca todos os membros (menção oculta) |
| `/sorteio prêmio` | Sorteia um membro (admins e o bot não participam) |
| `/bemvindo texto` | Personaliza as boas-vindas. Variáveis: `{membros}`, `{grupo}`. `/bemvindo padrao` restaura |
| `/mutar @pessoa 30` | Apaga as mensagens da pessoa por 30 min (padrão 30, máx. 7 dias) |
| `/desmutar @pessoa` | Libera |
| `/palavra add termo` / `/palavra del termo` / `/palavras` | Palavras proibidas do grupo (apaga + advertência) |
| `/agendar 08:00 texto` | Mensagem automática diária (horário de Brasília) |
| `/agendar 08:00 uteis texto` | Só dias úteis. Também `fds` ou `seg,qua,sex` |
| `/agendar 20:00 todos texto` | Marca todos na mensagem agendada |
| `/agendamentos` / `/desagendar 1` | Lista / remove |

Membros que tentam usar esses comandos recebem ❌ e advertência, como nos demais comandos administrativos. O `/status` mostra as novas configurações.

### Figurinhas sem FFmpeg instalado
Se o servidor não tiver FFmpeg, o bot usa o pacote `ffmpeg-static` (baixado no `npm install`). O `ffprobe` deixou de ser obrigatório.

## Hospedar na SquareCloud

1. **Configure** o arquivo [`squarecloud.app`](squarecloud.app): troque `SUBDOMAIN=megatronbot` por um nome livre (o painel ficará em `https://SEU-NOME.squareweb.app`). Sites exigem plano com no mínimo 512 MB.
2. **Defina a senha do painel**: copie `.env.example` para `.env` e troque `PAINEL_SENHA` (ou cadastre a variável no painel da SquareCloud). Sem ela, uma senha aleatória é gerada, mostrada no console e salva em `dados/painel-senha.txt`.
3. **Envie o bot**: compacte em `.zip` os arquivos do projeto **sem** `node_modules/`, `sessao/`, `dados/` e `instancias/` e faça o upload no painel da SquareCloud (ou conecte este repositório do GitHub). A SquareCloud instala as dependências sozinha.
4. **Vincule o WhatsApp**: abra `https://SEU-NOME.squareweb.app`, entre com a senha e:
   - escaneie o **QR code** pelo WhatsApp do número do bot → *Dispositivos conectados → Conectar dispositivo*; **ou**
   - digite o número do bot em **Vincular por número** e use o código em *Conectar com número de telefone*.
5. Aguarde o status **Conectado**. Adicione o bot como **administrador** nos grupos e use `/ativar` no grupo ou o interruptor no painel.

> Ao enviar uma nova versão, baixe antes um **Backup** pelo painel. Não inclua `sessao/`, `dados/` nem `instancias/` no zip para não sobrescrever a sessão e as configurações em uso. Se algo se perder, use **Restaurar backup**.

### Variáveis de ambiente
| Variável | Uso |
|---|---|
| `PAINEL_SENHA` | Senha do painel (recomendado) |
| `PORT` | Porta do painel. Padrão **80** (exigido pela SquareCloud) |
| `BOT_NUMBER` | Opcional: número do bot para vincular por código automaticamente |
| `BRAVE_API_KEY` | Opcional: melhora figurinhas e pesquisas |
| `FFMPEG_PATH` / `FFPROBE_PATH` | Opcional: caminho de binários próprios |
| `MEMORIA_MB` | Memória do plano em MB, se o bot não conseguir ler sozinho. Padrão: lida do servidor (ou 512) |
| `MAX_ADMS` | Quantos ADMs (além do dono) podem ter acesso ao painel. Padrão **3** |
| `MAX_NUMEROS` | Quantos números de WhatsApp podem ser adicionados no painel. Padrão **5** |
| `PAINEL=off` | Desliga o painel e roda um número só (modo Termux antigo) |
| `BOT_SOZINHO=1` | Roda um número só, sem o gerenciador de números e ADMs |

## Rodar no computador ou no Termux

```sh
npm install
PORT=3000 PAINEL_SENHA=minhasenha npm start
```

Abra `http://localhost:3000`. Para usar só um número, sem o gerenciador de números, rode `npm run sozinho` (o bot de antes, `node nucleo.js`; no Termux ele pergunta o número no terminal, Enter = QR). `npm run reconectar` continua funcionando.

## Testes

```sh
npm test
```

## Estrutura
- `principal.js` — gerenciador de números: painel público, login (dono e ADMs) e uma cópia do bot por WhatsApp
- `usuarios.js` — ADMs do painel: convites, cadastro e senhas
- `trocaadm.js` — troca de ADMs em massa nos grupos (prévia, execução e desfazer)
- `silencio.js` — descarta os registros enormes da criptografia do WhatsApp (economia de CPU)
- `nomes.js` — nomes de perfil e números de quem fala nos grupos (lista de membros do painel)
- `bot.js` — início: liga o gerenciador de números (ou só o núcleo, nos modos de um número)
- `nucleo.js` — conexão, moderação e controlador usado pelo painel (um processo por número)
- `extras.js` — novas funções da V20
- `painel/servidor.js` — servidor HTTP do painel (sem frameworks)
- `painel/public/` — interface (HTML/CSS/JS)
- demais módulos — funções da V19 (veja `LEIA-ME.md`)
