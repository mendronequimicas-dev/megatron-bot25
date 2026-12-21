# Megatron V20 — painel web e SquareCloud

A V20 adiciona painel web, novos comandos e hospedagem na SquareCloud. Veja o README.md. O conteúdo abaixo documenta as versões anteriores e continua válido.

# Megatron V19.21 — conexão revisada

- Aguarda a gravação das credenciais antes de iniciar nova conexão.
- Evita solicitações de código depois do encerramento da conexão anterior.
- Salva credenciais em ordem e informa falhas de gravação.
- Mostra o código de desconexão no Termux. Sessão recusada, encerrada ou substituída não gera repetição infinita.
- npm run reconectar preserva a sessão antiga em um backup único e inicia novo vínculo.
- Menus atualizados: uma figurinha por pedido, opção animada e busca da página inicial por /link ou pedido pelo nome do bot.

O código não pode obrigar o WhatsApp a aceitar uma vinculação. A conexão real exige confirmar o código no WhatsApp do número informado. Se houver recusa, o diagnóstico numérico no Termux ajuda a identificar a etapa.

Pare qualquer processo antigo com CTRL+C. Para atualizar e gerar novo vínculo:

```sh
unzip -o ~/storage/downloads/Megatron_Bot_v19_21_Conexao_Revisada.zip -d ~
cd ~/Eleva_Bot
npm install && npm run reconectar
```

Informe o número do BOT com país e DDD, somente dígitos. No WhatsApp desse número, abra Dispositivos conectados → Conectar dispositivo → Conectar com número de telefone. Digite o código do Termux. Aguarde CONECTADO. Para QR, pressione Enter na pergunta de número; use outro dispositivo para exibir/escanear o QR.
Nas próximas inicializações, use npm start. Execute reconectar apenas quando quiser um novo vínculo. Grupos, lista negra e configurações em dados/ são preservados.

# Megatron V19.21 — reconectar uma sessão encerrada

Se aparecer "Sessão desconectada pelo WhatsApp", o bot está offline. Os comandos não funcionam até vincular novamente.
Novo comando no Termux: npm run reconectar
Ele move a sessão antiga para um backup único e inicia a vinculação nova. Não apaga os grupos nem a lista negra. Pare qualquer processo antigo do bot antes de executar.
Informe o número do BOT, com código do país e DDD. No WhatsApp desse número, vá a Dispositivos conectados, Conectar dispositivo, Conectar com número de telefone. Insira o código exibido no Termux. Aguarde CONECTADO antes de enviar comandos.

Para atualizar e reconectar:

```sh
unzip -o ~/storage/downloads/Megatron_Bot_v19_21_Reconexao.zip -d ~
cd ~/Eleva_Bot
npm install && npm run reconectar
```

Nas próximas inicializações, com sessão válida, use npm start. Não execute reconectar sempre: isso exige um novo vínculo.
A sessão revogada não pode ser reativada sem confirmação no WhatsApp. Dependências e demais comandos mantidos.

# Megatron V19.20 — correção da execução de /adicionar

/adicionar 5517999999999 — país, DDD e número; não precisa de +.
Se o grupo estiver pausado, informa para usar /ativar em vez de parar em silêncio.
A reação de sucesso só aparece após adição confirmada. Consulta do número e adição têm limite de espera de 15 segundos cada. Se a resposta demorar, informa que não confirmou; confira os participantes antes de repetir, pois uma operação enviada pode terminar depois do aviso. Não repete a adição automaticamente.
Admins e bot precisam ter permissão. Lista negra, privacidade e validação de número mantidas.

Pare com CTRL+C e atualize:

```sh
unzip -o ~/storage/downloads/Megatron_Bot_v19_20_Correcao_Adicionar.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

Preserve dados/ e sessao/. No grupo, envie /ativar e depois /adicionar NUMERO.

# Megatron V19.19 — adicionar membro por mensagem

Comando: /adicionar +5517999999999
Use um número por pedido, com código do país e DDD. Aceita espaços, parênteses e hífen. Exclusivo dos administradores; o bot precisa ser administrador.
Verifica cadastro no WhatsApp, duplicidade por número/alias e lista negra. Não remove bloqueios automaticamente. A mensagem de sucesso depende da confirmação da adição pelo WhatsApp. Se a privacidade do membro impedir, informa a recusa; não envia convites privados automaticamente.

Pare o bot com CTRL+C e atualize:

```sh
unzip -o ~/storage/downloads/Megatron_Bot_v19_19_Adicionar_Membro.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

Preserve dados/ e sessao/. Busca de links e figurinhas mantidas.

# Megatron V19.18 — pedido com "quero o link"

Reconhece "Megatron quero o link do instagram", "Megatron, quero o link do NOME DO SITE" e "quero o link do NOME DO SITE". Envia só a página inicial. O Instagram tem endereço conhecido; outros nomes passam pela busca. /link e pedidos anteriores continuam funcionando.
Pedidos de membros de grupos ativos respeitam as regras e o intervalo entre consultas. A conta conectada ao bot não aciona essas buscas.

Pare com CTRL+C e atualize:

```sh
unzip -o ~/storage/downloads/Megatron_Bot_v19_18_Pedido_Link.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

Preserve dados/ e sessao/.

# Megatron V19.17 — link da página inicial

/link NOME DO SITE e "me manda o link do NOME DO SITE" retornam um endereço de página inicial, sem caminho de login, artigo ou parâmetros. A resposta final contém somente o link.
Para nomes de sites pesquisa acrescentando "site oficial" e utiliza o primeiro resultado válido. A correspondência depende dos resultados do buscador; informe o nome completo para reduzir ambiguidades. Não afirma verificação independente de titularidade do domínio.
O site pode exigir login para usar seus serviços: o bot apenas fornece o endereço público, sem acessar contas.
/buscar e /sugestao continuam mostrando resultados gerais. Figurinhas preservadas.

Atualize após CTRL+C:

```sh
unzip -o ~/storage/downloads/Megatron_Bot_v19_17_Pagina_Inicial.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

Preserve dados/ e sessao/. Serviços de busca podem ficar indisponíveis.

# Megatron V19.16 — correção da busca de links

Pedidos exatos pelo site do Instagram retornam https://www.instagram.com/ diretamente. Consultas sobre perfis e outros assuntos continuam pesquisando na internet.
A busca agora tenta outro serviço quando a primeira consulta falha ou não retorna resultados. A chave Brave é opcional e uma falha nela permite continuar pelas outras opções. Não resolve desafios de acesso nem garante disponibilidade dos serviços externos.
Sem resultados, informa a falha; não substitui o link pedido por uma página de pesquisa. Figurinhas e demais funções mantidas.

Atualize após parar o bot com CTRL+C:

```sh
unzip -o ~/storage/downloads/Megatron_Bot_v19_16_Correcao_Links.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

Use /link instagram ou /link assunto. Também aceita "me manda o link do instagram". O ZIP não inclui dados/ nem sessao/; preserve essas pastas.

# V19.15 — Busca de links solicitada pelo membro

Comandos: /link assunto, /buscar assunto, /pesquisa assunto e /sugestao assunto.
Também reconhece pedidos explícitos: "me manda o link de um editor de fotos", "pesquise na internet sobre carros" ou "me sugira um aplicativo".
Retorna os títulos e URLs encontrados para a consulta. Uma conversa comum como "Insta já se entregou" não aciona a busca.
A disponibilidade depende do serviço de pesquisa. Sem resultados, o bot informa a falha e oferece uma página de pesquisa, identificada como tal.
Figurinhas: /packsticker gato ou /packsticker animado gato. Uma figurinha por pedido.

Atualização no Termux: pare com CTRL+C, extraia este ZIP em ~ e rode cd ~/Eleva_Bot && npm install && npm start. Dados e sessão existentes não estão incluídos no ZIP.

# V19.14 — figurinhas animadas e uma por pedido

- `/packsticker cachorro`: pesquisa pelo tema, envia só UMA figurinha por pedido. Preserva a animação quando o arquivo encontrado tiver mais de um quadro.
- `/packsticker animado cachorro`: pesquisa GIFs e exige animação real. Não substitui por uma foto estática.
- `/stickeranimado gato` ou `/packerstick gato gif`: alternativas.

Sessão significa cada comando/pedido. Intervalo de 30 segundos entre pedidos mantido. Sem fontes e links nos packs. Sugestões continuam trazendo links.

Animações WebP de até 6 segundos, 512×512, em loop, até 500 KB. Reduz duração, quadros e qualidade quando necessário. Requer ffmpeg e ffprobe (ambos no pacote ffmpeg do Termux). Disponibilidade e correspondência ao tema dependem da busca.

```sh
cd ~
unzip -o ~/storage/downloads/Megatron_Bot_v19_14_Animadas.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

Preserve dados/ e sessao/.

## Histórico de versões anteriores

# V19.13 — pesquisa ampliada por tema

/packsticker TEMA ou /packerstick TEMA: procura o texto completo na pesquisa de imagens Bing, com Brave opcional e Wikimedia como alternativa. Não exige que o título repita o pedido; aceita resultados classificados pela pesquisa como relevantes, por exemplo fotos intituladas Labrador na busca cachorro. Sem análise visual independente: relevância depende do buscador. Não há garantia de resultados para todos os temas.

Envia até 5 figurinhas individuais, sem fontes ou links. Continua liberado aos membros em grupos ativos, respeitando as regras de moderação. HTML Bing pode mudar ou bloquear consultas; nesse caso tenta outra fonte. Brave exige chave própria. Não contorna captcha nem bloqueios.

Instalação da atualização:

```sh
cd ~
unzip -o ~/storage/downloads/Megatron_Bot_v19_13_Busca_Temas.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

FFmpeg necessário. Preserve dados/ e sessao/.

## Histórico e instruções anteriores

# V19.12 — packsticker por tema, sem fontes

Filtra cada resultado pelo título: todos os termos do tema devem aparecer. Para gato/gatos, aceita também cat/cats/kitten. Descarta títulos de outros assuntos. O filtro textual reduz resultados fora do tema, mas não analisa visualmente a imagem. Se não encontrar títulos correspondentes, avisa e não envia imagens aleatórias.

Figurinhas são enviadas sem fontes e links de origem. /sugestao continua enviando links.

# V19.11 — correção de conexão da pesquisa

Corrige o resolvedor DNS personalizado para Node com seleção automática IPv4/IPv6. Antes ele retornava um único endereço mesmo quando Node exigia uma lista, causando ERR_INVALID_IP_ADDRESS. Agora preserva a lista de endereços públicos e permite tentar IPv4 e IPv6. Mensagens específicas para falha DNS, indisponibilidade e limite do serviço.

Para atualizar, pare o processo com Ctrl+C e execute:

```sh
cd ~
unzip -o ~/storage/downloads/Megatron_Bot_v19_12_Packsticker_Tema.zip -d ~
cd ~/Eleva_Bot
npm install && npm start
```

Preserve dados/ e sessao/. Continua exigindo FFmpeg para criar figurinhas.

# Megatron V12 — cotas e comandos de mensagens

Bot de moderação para grupos, usando Baileys (biblioteca não oficial). Precisa de conta vinculada, conexão à internet e cargo de administrador no grupo. Não foi conectado a uma conta neste ambiente. Sua conexão existente no celular será reutilizada ao atualizar.

## Atualizar no Termux

Baixe Megatron_Bot_Aprovacao_Admin_v18.zip em Downloads com esse nome. Pare a instância atual com Ctrl+C, depois execute:

```bash
unzip -o ~/storage/downloads/Megatron_Bot_Aprovacao_Admin_v18.zip -d ~/
cd ~/Eleva_Bot
npm start
```

A identificação esperada é: MEGATRON — LISTA NEGRA + HORÁRIOS + COTAS + MENSAGENS + VIP + MENUS + PARCERIAS + APROVAÇÃO V18 — CONECTADO.
Não apague sessao nem dados. Grupos ativos, links permitidos e advertências continuam salvos. Não execute duas instâncias com a mesma sessão. Arquivos baixados com sufixo precisam ter o caminho ajustado.

## Instalação nova

No Termux, instale Node.js 20 ou superior, npm, git e unzip. Extraia a pasta Eleva_Bot em seu diretório pessoal. Dentro dela, execute npm install e npm start. Informe o número com país e DDD, só dígitos. Vincule usando o código em Aparelhos conectados no WhatsApp. Nunca compartilhe o código nem a pasta sessao. Para QR, deixe o número vazio; precisará de outra tela para escanear.

Adicione a conta ao grupo, torne-a administradora e envie /ativar no grupo. Use /status e /menu. Conversas privadas são ignoradas.

## Avisos e moderação

Ao excluir um link não autorizado, publica:

⚠️ @participante sua mensagem foi apagada por conter um link não permitido!
• Advertência: 2/3 — ao atingir 3 você será removido.

A contagem exibida acompanha o total real. Ofensas e outros filtros mostram sua causa em um aviso curto. Nenhum aviso de exclusão inclui as regras completas.

Na terceira advertência acumulada, tenta remover e só anuncia a remoção depois da confirmação:

● Usuário banido do grupo (Modo Força Bruta)!

Advertências de links, ofensas, divulgação proibida e repetição se acumulam. /ban remove imediatamente por ordem de um administrador e confirma: ● Usuário banido do grupo (Modo Força Bruta)! Não existe técnica de “força bruta”; é a operação de remoção do administrador.

O filtro de suspeita forte de golpe continua tentando remover imediatamente por padrões explícitos. Pode gerar falsos positivos; não verifica toda fraude. Falhas automáticas aparecem no Termux, sem anunciar uma remoção não confirmada.

## Antiflood

Habilitado por padrão, inclusive em grupos existentes. Conta cinco mensagens recebidas do mesmo participante em até cinco segundos, inclusive mídia comum sem legenda. Na quinta, apaga essa mensagem e inicia dez minutos de bloqueio. O bot publica uma vez:

🔇 @participante foi silenciado(a) por 10 minutos por flood/spam! (5 msgs em 5s).

Suas mensagens serão apagadas automaticamente até o fim do tempo.

Durante o bloqueio, as novas mensagens são apagadas sem novos avisos ou advertências, inclusive comandos. Isso não impede o envio no aplicativo: o bot apaga depois que recebe. As quatro mensagens anteriores não são apagadas retroativamente. Depende das permissões, conexão e aceitação da exclusão pelo WhatsApp.

O prazo é salvo e continua após reiniciar. A contagem da janela de cinco segundos é apenas em memória. O recebimento de lotes após interrupção de rede pode afetar a contagem. Administradores e a conta do bot são isentos. /flood off desliga o filtro e libera bloqueios existentes; /flood on retoma.

## Comandos

| Comando | Permissão | Função |
| --- | --- | --- |
| /menu | Todos | Lista comandos |
| /status | Todos | Mostra configuração |
| /regras | Todos | Mostra regras |
| /ativar | Administrador | Ativa no grupo |
| /desativar | Administrador | Pausa no grupo |
| /antilink on ou off | Administrador | Filtro de links |
| /flood on ou off | Administrador | Antiflood e bloqueio de 10 min |
| /boasvindas on ou off | Administrador | Boas-vindas |
| /entrada on ou off | Administrador | Aprovação automática de solicitações |
| /autorizado LINK ou /autorizar LINK | Administrador | Libera URL exata |
| /autorizado respondendo à mensagem | Administrador | Libera o único link citado |
| /revogar LINK | Administrador | Revoga URL exata |
| /avisos @pessoa | Administrador | Consulta advertências |
| /zerar @pessoa | Administrador | Zera advertências; não remove bloqueio de flood |
| /ban @pessoa | Administrador | Remove membro comum |
| /regras TEXTO | Administrador | Altera regras exibidas |

/ban, /avisos e /zerar também aceitam resposta à mensagem do alvo. Não remove administradores, dono do grupo ou a própria conta do bot. Comandos usam apenas barra. Links de administradores são permitidos. Autorizar uma página não libera todo o site nem dispensa outros filtros.

As regras completas continuam disponíveis em /regras e nas boas-vindas, se habilitadas. Alterar o texto das regras não cria filtros. /antilink off desliga apenas links.

## Limites e verificação

Ofensas são detectadas por uma lista limitada de padrões em texto e legendas. Não analisa conteúdo visual ou áudio, não revela visualização única e não salva essas mídias. Pode classificar citações de xingamentos incorretamente ou deixar passar variações. Os filtros de anúncio e golpe também usam padrões limitados.

Aprova solicitações pendentes ao ativar/conectar, por evento e a cada 30 segundos, sem verificar identidade. Termux precisa permanecer rodando com internet; retire restrições de bateria se necessário. Para parar use Ctrl+C.

Usar conexão não oficial pode resultar em bloqueio da conta ou deixar de funcionar após mudanças do WhatsApp. O pacote não inclui hospedagem. Dependência fixada: @whiskeysockets/baileys 7.0.0-rc14.

Verificados: sintaxe, 23 testes locais e o handler com WhatsApp simulado para flood, mídia sem legenda, comandos silenciados, isenção de administradores, advertências e falhas de exclusão/remoção. Ainda é necessário validar os avisos e ações reais em um grupo de teste após atualizar.

A frase de banimento acima aparece em /ban e nas remoções automáticas confirmadas. “Modo Força Bruta” é apenas o texto solicitado para o aviso; a remoção continua usando a permissão normal de administrador.


## Lista negra compartilhada — nova função

A lista negra é única nesta instalação e vale em todos os grupos em que /ativar foi usado, desde que o bot seja administrador. Dados ficam em dados/lista-negra.json, com IDs e motivo; são preservados ao reiniciar. Banimentos antigos não são importados retroativamente.

Somente administradores podem gerenciar a lista. Um administrador de qualquer grupo ativo gerencia a lista compartilhada, não apenas seu próprio grupo.

- /listanegra add @pessoa motivo — inclui a pessoa com motivo obrigatório.
- /listanegra add 5517999999999 motivo — inclui número completo com país e DDD.
- Respondendo à mensagem: /listanegra add motivo.
- /listanegra del 5517999999999 — retira da lista.
- /listanegra del @pessoa — retira um membro presente.
- /listanegra del 123456@lid — retira pelo ID quando só esse identificador foi conhecido; copie o ID exato do registro.
- /listanegra listar — exibe os primeiros 30 registros com motivo.

/ban e as remoções automáticas do bot após três advertências ou por suspeita forte de golpe incluem a pessoa na lista, somente depois da confirmação da remoção. O motivo do banimento é salvo. Pessoas incluídas manualmente são removidas dos grupos ativos em que estiverem, respeitando os alvos protegidos.

Se um membro listado pedir entrada com aprovação, o bot rejeita a solicitação, inclusive com /entrada off; os demais pedidos seguem a configuração de aprovação. Se a pessoa entrar diretamente por link ou for adicionada, o bot tenta removê-la e mostra a frase de banimento seguida de Lista negra e Motivo. Isso não altera nem revoga links de convite: a pessoa pode entrar brevemente até o bot processar o evento. Verificação também ocorre ao conectar e aproximadamente a cada 30 segundos, conforme conexão e fila.

Administradores, dono do grupo e a conta do bot não são removidos. A identificação usa os números e LIDs disponíveis no WhatsApp; quando uma identidade nova não puder ser vinculada aos IDs registrados, o bot não presume que seja a mesma pessoa. Remover da lista não readiciona a pessoa aos grupos nem zera advertências; se necessário, use /zerar quando ela estiver identificável no grupo.

## Horário de abrir/fechar — nova função

Horário automático começa desligado. Configure em cada grupo com:

/horario 06:00 23:59

Primeiro horário: abrir. Segundo: fechar. Todos os dias, no fuso America/Sao_Paulo (Brasília), independentemente do relógio/fuso do servidor. Aceita períodos que atravessam a meia-noite. Horários iguais ou inválidos são rejeitados.

- /horario — consulta.
- /horario off — desliga a agenda, sem mudar a configuração atual de envio do grupo.
- /status — mostra a agenda e quantidade de registros na lista negra.

Fechar significa permitir que apenas administradores enviem mensagens; não impede solicitações ou entradas de participantes. Abrir libera o envio a todos. O bot precisa ser administrador, conectado e estar rodando. A agenda verifica aproximadamente a cada 30 segundos e ajusta ao estado atual após reiniciar/reconectar; não executa transições antigas perdidas durante o período offline. A fila ou rede podem atrasar a alteração. Com /desativar, a agenda desse grupo fica pausada.

Quando confirma a mudança, anuncia “🔒 *Grupo fechado!* Apenas admins. Abre às HH:MM (em X horas e Y minutos).” ou “🔓 *Grupo Aberto!* Todos podem enviar mensagens. Fecha às HH:MM (X horas e Y minutos).”. O tempo restante considera o horário de Brasília e atravessa a meia-noite quando necessário. Não anuncia alteração que não conseguiu confirmar. Enquanto a agenda estiver ativa, uma mudança manual divergente será ajustada na próxima verificação.

## Validação V7

23 testes passaram: identidade/razão/persistência da lista, proteção de administradores/dono/bot, rejeição de solicitações, limites de horário, virada de dia, fuso de Brasília, ausência de anúncios em falhas e todos os filtros anteriores. Também foram simulados comandos por número/resposta, exclusão por ID, horários válidos/inválidos e autorização de administrador. Alterações reais de permissão, rejeição e remoção devem ser conferidas em um grupo de teste após instalar.

## Atualização v8 — autorização por pessoa com contagem diária

- `/autorizado @pessoa 1` libera uma mensagem com links por dia.
- `/autorizado @pessoa 2`, `/autorizado @pessoa 3` ou outro inteiro positivo: o administrador define o limite.
- Respondendo à mensagem da pessoa: `/autorizado 2`.
- Também aceita número de participante do grupo com país e DDD: `/autorizado 5517999999999 2`.
- `/cotalinks @pessoa` (ou respondendo à pessoa): consulta consumo e limite.
- `/revogar @pessoa` (ou respondendo à pessoa): retira a autorização diária.

A cota vale por pessoa em cada grupo e libera links em geral, sem precisar autorizar cada URL. Uma mensagem com um ou vários links conta uma publicação; texto sem link não conta. Mensagens apagadas por outros filtros não consomem a cota. Ao exceder o limite, o bot apaga a mensagem inteira e registra uma advertência com o motivo e o limite. Mantém a regra existente de remoção e lista negra na terceira advertência acumulada.

A contagem fica salva em dados/grupos.json, resiste a reinícios e renova à meia-noite no fuso America/Sao_Paulo. Mudar, revogar e reautorizar no mesmo dia preserva o consumo. Administradores são isentos. Com /antilink off não há bloqueio nem contagem de links. Antiflood e demais filtros continuam ativos conforme configuração.

Autorizações antigas por URL continuam válidas para pessoas sem cota. Quando existe cota pessoal ativa, ela prevalece inclusive para URLs liberadas. Revogar a autorização pessoal não revoga as URLs liberadas para o grupo; use /revogar LINK para elas.

Para atualizar, substitua os arquivos do programa, incluindo cotas.js, e preserve sessao/ e dados/. Validação local: testes automatizados e sintaxe; a aplicação real de ações no WhatsApp precisa ser validada em um grupo de teste com o bot administrador.


## Atualização V9 — apagar e revelar

- Administrador: responda à mensagem e envie `/deletar`, `/del` ou `del` (sem barra). O bot também precisa ser administrador. Apaga somente a mensagem respondida, sem advertência e sem banimento. O WhatsApp pode recusar a exclusão.
- `/revelar`: administradores respondem à foto, vídeo ou áudio de visualização única para conferir a mídia na moderação do grupo. O bot reenvia como mídia comum no mesmo grupo. Membros comuns só podem revelar a própria mídia.
- O bot guarda somente referências de até 100 mídias recebidas em grupos ativos, em memória por até 30 minutos. Não baixa arquivos antecipadamente nem guarda mídia em disco; as referências somem ao reiniciar. Mídias indisponíveis, expiradas ou sem dados para download geram uma resposta explicativa. Não recupera mensagens apagadas.
- Limite de 1 GB por mídia. Reenvia sem legenda; filtros, cotas, lista negra, horários e demais comandos permanecem.
- Depois de atualizar, confira `/menu` e a identificação V12 no terminal. Preserve `sessao/` e `dados/`.


## Atualização V12 — revelar por administrador

Administradores podem responder à mídia de visualização única de outro participante e enviar `/revelar`. A permissão é consultada no grupo a cada comando. Membros comuns continuam restritos à própria mídia. O reenvio fica visível ao grupo, depende da disponibilidade da mídia e não realiza exclusão ou advertência automática. `/deletar`, `/del` e `del` continuam para apagar a mensagem respondida.


## Novos comandos V12

Somente administradores, com barra e sem distinção entre maiúsculas e minúsculas:

- `/antilink 3`: liga o antilink com exclusão, advertência e remoção na terceira advertência. Usa a contagem de moderação já existente, preservando autorizações de links, cotas e advertências. Requer bot administrador e grupo ativo.
- `/savegp`: registra o vínculo do grupo e salva suas configurações em dados/grupos.json. Pode ser usado com o bot pausado; não ativa nem despausa o grupo. O vínculo é preservado enquanto os dados locais forem mantidos.
- `/addvip`: marca o grupo como VIP e salva essa marcação. Pode ser usado com o bot pausado; não ativa o grupo, não altera cotas, não libera comandos administrativos nem altera permissões de mídia. Esta versão não possui cobrança de aluguel ou catálogo separado de comandos premium.
- `/status`: também exibe Grupo salvo e VIP.

Para usar o bot em um grupo salvo ou VIP, mantenha-o administrador e envie `/ativar`. Os registros são preservados ao reiniciar.


Boas-vindas V12: mensagem curta da Eleva com convite para negócios e /menu. Não envia as regras completas na entrada; elas continuam disponíveis em /regras. Controle com /boasvindas on ou /boasvindas off.


## Menus V13

/menu e /menu 1 exibem o menu público no grupo. /menu 2 verifica o cargo atual e envia o menu administrativo somente no privado do administrador solicitante. Membros recebem apenas um aviso de acesso restrito. Se o envio privado falhar, não publica o menu administrativo no grupo. Os comandos administrativos continuam protegidos.


## Permissões V14

Todos os comandos são exclusivos dos administradores, incluindo /menu, /menu 1, /menu 2, /regras, /status e /revelar. O menu 1 aparece no grupo quando solicitado por um administrador; o menu 2 é enviado no privado do administrador. Membros continuam sujeitos à moderação automática, inclusive em mensagens que contenham comandos bloqueados.


## Limite de mídia V15

O /revelar aceita até 1 GB (1.073.741.824 bytes), verificando o tamanho informado e o recebido. Baixa em fluxo para um arquivo temporário e o remove após sucesso ou falha. Requer espaço livre no celular. A alteração do limite local não garante o envio: disponibilidade da mídia e limites do WhatsApp por tipo ainda se aplicam.


## Mensagem de parceria V16

A autorização diária /autorizado @pessoa QUANTIDADE (ou respondendo à pessoa) anuncia: 🤝 @pessoa agora é parceiro(a) e pode enviar até QUANTIDADE link(s) por dia neste grupo, mesmo com antilink ativo. A pessoa é mencionada. A cota continua contando mensagens com links: uma publicação com vários links consome uma unidade. Esta alteração é apenas no aviso e não muda limites, filtros ou permissões.


## Modo parceria V17

Somente administradores, em grupos ativos. Reconhece /addparceiro, !addparceiro e addparceiro (também rmparceiro nas três formas).

- /addparceiro @membro/8: até 8 mensagens com links por dia. Também aceita espaço antes de /8.
- /addparceiro @membro: ilimitado.
- /addparceiro 5517999999999/8: por número completo.
- Respondendo à pessoa: /addparceiro /8, /addparceiro 8 ou /addparceiro para ilimitado.
- /rmparceiro @membro, número completo ou respondendo à pessoa: retira a parceria.
- /addparceiro listar ou /addparceiro lista: menciona parceiros ativos com consumo/limite de hoje.

As autorizações antigas também aparecem na lista, pois usam o mesmo cadastro. Cotas são por grupo e reiniciam à meia-noite de Brasília. Alterar ou remover e restaurar a parceria não zera o consumo de hoje. Quantidades inválidas são rejeitadas; o número/ID do participante não é interpretado como cota. Ilimitado é salvo explicitamente. Cada mensagem com links conta uma unidade, mesmo com vários links. Sem antilink ligado não é contabilizado consumo. Parceria não promove a administrador nem libera comandos, ofensas ou spam. /revogar também retira parceria ilimitada; URL autorizada separadamente continua liberada.


## Aprovação manual V18

/entrada on ou /entrada manual habilita avisos; /entrada off desliga os avisos. Apenas administradores podem decidir, respondendo ao aviso com /aprovar, /recusar, ✅ Aprovar ou ❌ Recusar. O aviso mostra solicitante e nome do grupo. As opções são texto, não botões nativos. É necessário habilitar a aprovação de novos participantes nas configurações do grupo no WhatsApp; o bot não cria uma solicitação para entradas já permitidas diretamente.

Ao atualizar, grupos com aprovação automática ligada passam para aprovação manual. Grupos com entrada off continuam sem avisos. Nenhuma solicitação comum é aprovada automaticamente. Lista negra continua rejeitada automaticamente. O bot precisa ser administrador, ativo, conectado e em execução. O aviso também é verificado a cada 30 segundos e após conectar.

Membros que responderem a um aviso real tentando aprovar ou recusar recebem uma advertência, sem executar a decisão. Usa a contagem geral de 3 advertências; na terceira, remove e inclui na lista negra se o bot tiver permissão. Mensagens comuns contendo aprovar sem responder a um aviso não geram punição. Solicitações resolvidas não podem ser aprovadas de novo pelo mesmo aviso. Avisos e decisões são persistidos junto às configurações. Mudanças diretas feitas no WhatsApp fora do bot não são punidas por este mecanismo.


## V19 — decisão automática após 1 minuto

Com `/entrada on`, administradores podem responder ao aviso com `/aprovar` ou `/recusar`. Sem decisão em 60 segundos a partir do aviso, o bot aprova quem estiver fora da lista negra. A lista negra continua recusada automaticamente. Foto, nome e descrição não são usados como prova de segurança: o bot não verifica a identidade nem garante que o perfil seja confiável.

A verificação ocorre a cada 10 segundos: normalmente a decisão sai entre 60 e 70 segundos, podendo atrasar por fila, conexão ou resposta do WhatsApp. É necessário manter o bot ligado, administrador e habilitar a aprovação de novos participantes no WhatsApp. `/entrada off` desliga os avisos e essa aprovação automática. Os prazos pendentes persistem ao reiniciar. Sucesso só é anunciado após confirmação do WhatsApp.


## V19.1 — correção de rate-overlimit
Consultas periódicas reduzidas para uma rodada por minuto, metadados reutilizados por até 60 segundos e invalidados quando o grupo muda. Em rate-overlimit, pausa as operações por 2 minutos; reincidências aumentam a pausa até 15 minutos. A moderação e decisões podem atrasar durante essa pausa. O prazo é de pelo menos 1 minuto; verificações normalmente ocorrem entre 60 e 120 segundos, com atraso adicional em caso de limite ou conexão. Não apague dados ou sessão para corrigir esse erro.


## V19.2 — consultas de entrada por solicitação
Não busca solicitações repetidamente em grupos sem aviso pendente. Uma nova solicitação recebida pelo evento do WhatsApp dispara a consulta; nova consulta ocorre na resposta administrativa ou após o prazo de 1 minuto de uma solicitação conhecida. Eventos recebidos durante pausa ficam registrados para nova tentativa. Ativar `/entrada on` não busca entradas antigas: aguarda nova solicitação. Avisos pendentes salvos continuam após reinício. Sem evento recebido e sem aviso salvo, o bot não descobre entradas antigas por varredura. Horários e lista negra de membros continuam com suas verificações próprias.


## V19.3 — reações e advertências de comandos
Comando reconhecido de administrador recebe reação ✅, que indica permissão de uso; os parâmetros e o resultado ainda são validados e informados pelo comando. Membro recebe reação ❌ e uma advertência nos grupos ativos, sem executar o comando. Três advertências acumuladas levam à remoção e lista negra se o bot tiver permissão. Mensagens comuns e comandos desconhecidos não recebem essa punição. No grupo pausado, há recusa e reação, sem acumular advertência. Antiflood e bloqueio já existente continuam tendo precedência.


## V19.4 — reação de parceria
Mensagens com links permitidas de parceiros recebem ✅ após passar pela moderação. Vale para cota diária e parceria ilimitada, inclusive autorizações antigas. Não reage a links que excedem a cota, mensagens infratoras, conversas sem link ou parceria revogada. Comandos continuam exclusivos dos administradores.


## V19.5 — reação negativa às infrações
Cota excedida, links não autorizados e demais infrações da moderação recebem ❌ antes de apagar e aplicar a advertência existente. A exclusão pode fazer a reação desaparecer junto com a mensagem. Golpes continuam com remoção imediata; flood mantém o bloqueio de 10 minutos, com reação negativa no disparo. A reação não muda essas penalidades.


## V19.6 — mensagem de decisão de entrada
Aprovação e recusa confirmadas sempre publicam a mensagem de resultado no grupo, tanto por comando de administrador quanto por decisão automática. Identifica quem decidiu e o motivo automático. Recusa por lista negra também é anunciada, após confirmação. Sem confirmação do WhatsApp não anuncia sucesso.


## V19.7 — Aprovar-pessoas
`Aprovar-pessoas 1` ou `/aprovar-pessoas 1` liga a aprovação; `Aprovar-pessoas 0` desliga. Somente administradores podem configurar. Ative "Aprovar novos participantes" no próprio WhatsApp e mantenha o bot administrador. Responda ao aviso de entrada com `1` para aprovar ou `2` para recusar. Números soltos sem resposta ao aviso não executam decisões nem geram advertências. Membros tentando decidir recebem advertência e reação negativa. Permanecem a decisão automática após 1 minuto, consultas por solicitação e mensagens de resultado confirmadas.


## V19.8 — botões clicáveis de entrada
Cada nova solicitação recebe dois botões nativos: ✅ Aprovar e ❌ Recusar. Identificadores aleatórios vinculam o clique ao aviso salvo daquele grupo. O bot verifica o cargo do remetente: somente administradores decidem; membros recebem advertência. Solicitações já resolvidas não são executadas novamente. Respostas 1/2 ou /aprovar e /recusar continuam válidas respondendo ao aviso.

O envio usa o formato interativo nativo por relayMessage, sem novas dependências. A renderização depende do WhatsApp; foi validada por testes simulados, ainda precisa ser confirmada em um aparelho real. Se o envio falhar, o bot tenta o aviso textual, respeitando a pausa por rate-overlimit. Não reaplica botões retroativamente em avisos já enviados; teste com nova solicitação após atualizar. A decisão automática após 1 minuto permanece.


## V19.9 — controle manual e cargos
Admin pode enviar `a` para abrir e `f` para fechar imediatamente, independentemente do horário atual. Aceita /a, /f, /abrir e /fechar. Se houver agenda, a escolha manual persiste até a próxima abertura ou fechamento programado; sem agenda, permanece até outra alteração.
`/promover @pessoa` e `/rebaixar @pessoa` (também sem barra) alteram o cargo. Pode responder à mensagem da pessoa. Requer bot administrador e grupo ativo. Não rebaixa dono nem o próprio bot. Resultado só é anunciado após confirmação. Os comandos de membros seguem reação negativa e advertência.


## V19.10 — figurinhas e pesquisa (base V19.9 Grupo Admin)

Os comandos administrativos e a moderação permanecem da V19.9.
Novos pedidos são permitidos aos membros em grupos com /ativar, sujeitos ao antiflood, bloqueio de links e regras de conteúdo. Pedidos explícitos de pesquisa e figurinhas do próprio número do bot também são aceitos.

- `/packsticker gato`: busca imagens e envia até 5 figurinhas estáticas individuais (WebP 512×512, até 100 KB). É uma sequência de figurinhas, não um pacote nativo instalável em um clique. Adicione cada figurinha aos favoritos.
- `/sugestao aplicativo de edição gratuito`: busca resultados e envia até 5 links.
- `/pesquisar assunto` e `/buscar assunto`: a mesma busca.
- `Megatron, me sugira um editor de fotos`: pedido em linguagem natural; precisa começar com Megatron para não responder a conversas aleatórias.

### Instalação no Termux

```sh
pkg install ffmpeg
cd Eleva_Bot
npm install
npm start
```

Ao atualizar, pare o processo antigo e copie os arquivos desta versão para sua pasta do bot. Preserve `dados/` e `sessao/`; o ZIP não contém essas pastas. Não precisa vincular novamente se conservar a sessão.

### Busca sem chave e opção Brave

Sem chave: imagens do Wikimedia Commons (pode haver poucos memes); links pesquisados no HTML do DuckDuckGo. O DuckDuckGo pode limitar buscas automatizadas ou mudar sua página. Quando não houver resultados ou ocorrer bloqueio, o bot informa a falha e fornece um link de pesquisa manual, sem inventar resultados.

Para ampliar a busca de imagens/memes e usar uma API de pesquisa, configure uma chave própria Brave Search com acesso a Web e Images. Pode haver custos/quota do provedor. Nunca envie sua chave no grupo.

```sh
read -s -p "Chave Brave: " BRAVE_API_KEY
export BRAVE_API_KEY
npm start
```

Guia do provedor: https://brave.com/search/api/
Imagens: https://api-dashboard.search.brave.com/api-reference/images/image_search
FFmpeg: https://ffmpeg.org/ffmpeg.html
Wikimedia: https://www.mediawiki.org/wiki/API:Imageinfo

As imagens são baixadas da internet; o bot não gera desenhos por IA. Imagens com direitos autorais continuam sujeitas às condições da fonte. O pack não exibe links de origem. Buscas Brave usam SafeSearch estrito.

Limites: uma busca por vez, 30 segundos entre pedidos por membro/grupo, download de até 8 MB, tempo limitado de download e conversão. FFmpeg deve estar instalado e oferecer libwebp. Nada é enviado pelo ChatGPT ao WhatsApp: os comandos funcionam quando você executar o bot.
