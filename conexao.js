const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function deadline(operation,ms){
 let timer;
 try{return await Promise.race([operation,new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('Tempo de espera esgotado'),{code:'ETIMEDOUT'})),ms);})]);}
 finally{clearTimeout(timer);}
}
export function connectionLifecycle({socket,state,number,saveCreds,reasons,onOpen=()=>{},onClosed=()=>{},onReconnect=()=>{},onStop=()=>{},onQR=()=>{},onCode=()=>{},log=console.log,stopping=()=>false,sleep=delay,pairingTimeout=30000,streak={count:0},maxServerErrors=5}){
 let pending=Promise.resolve(),saveError,closed=false,requested=false;
 const save=()=>{
  pending=pending.then(()=>saveCreds()).catch(e=>{saveError=e;log('Não consegui salvar a sessão. Confira espaço livre e permissão da pasta sessao.');});
  return pending;
 };
 const update=async event=>{
  if(closed||stopping())return;
  if(event.connection==='close'){
   closed=true;onClosed();await pending;
   if(saveError){onStop();return;}
   const status=event.lastDisconnect?.error?.output?.statusCode;
   log('Conexão com WhatsApp encerrada. Código: '+(status??'não informado'));
   // Código 500 é genérico no Baileys (erro na conexão ou erro desconhecido do servidor) e quase
   // sempre passa sozinho: reconecta. Só desiste se repetir várias vezes seguidas sem conectar.
   if(Number.isInteger(status)&&status===reasons.badSession&&++streak.count<=maxServerErrors){
    log(`Erro temporário do WhatsApp (código 500). Reconectando com a sessão salva (${streak.count}/${maxServerErrors})…`);onReconnect();
   }else if([reasons.loggedOut,reasons.badSession,reasons.multideviceMismatch].filter(Number.isInteger).includes(status)){
    log('A sessão foi recusada ou encerrada. Execute npm run reconectar e confirme um novo vínculo no WhatsApp.');onStop();
   }else if(Number.isInteger(status)&&status===reasons.forbidden){
    log('O WhatsApp recusou este número (código 403): pode estar bloqueado ou restrito. Confira o número no celular e gere um novo vínculo pelo painel.');onStop();
   }else if(Number.isInteger(status)&&status===reasons.connectionReplaced){
    log('Outra conexão substituiu esta. Pare a outra instância do bot antes de iniciar novamente.');onStop();
   }else{
    log('Tentando reconectar com a sessão salva…');onReconnect();
   }
   return;
  }
  if(event.connection==='open'){
   await pending;
   if(closed||stopping())return;
   if(saveError){onStop();return;}
   streak.count=0;onOpen();return;
  }
  if(event.qr&&!number)onQR(event.qr);
  if((event.connection==='connecting'||event.qr)&&number&&!state.creds.registered&&!requested){
   requested=true;
   try{
    await sleep(3000);
    if(closed||stopping()||state.creds.registered)return;
    // Use this socket, never the global socket from a later reconnect.
    const code=await deadline(socket.requestPairingCode(number),pairingTimeout);
    if(closed||stopping()||state.creds.registered)return;
    log('Use o código no WhatsApp do mesmo número informado. Mantenha o Termux aberto.');onCode(code);
   }catch(e){
    if(closed||stopping())return;
    log('Falha ao gerar o código de vínculo. Código do erro: '+(e.code||e.output?.statusCode||'não informado'));
    log('Confira o número e a conexão. Para tentar uma nova vinculação: npm run reconectar');
   }
  }
 };
 return {save,update};
}
