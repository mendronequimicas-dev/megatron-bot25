import {randomBytes} from 'node:crypto';
export function approvalInput(body,cfg){
  let id=body?.buttonsResponseMessage?.selectedButtonId || body?.templateButtonReplyMessage?.selectedId;
  const native=body?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if(native){
    if(typeof native!=='string' || native.length>4096)return null;
    try{id=JSON.parse(native).id;}catch{return null;}
  }
  if(typeof id!=='string')return null;
  const match=/^megatron-entry:(approve|reject):([a-f0-9]{32})$/.exec(id);
  if(!match)return null;
  const notice=cfg?.entryNotices?.find(n=>n.buttonToken===match[2]);
  if(!notice)return null;
  return {text:match[1]==='approve'?'/aprovar':'/recusar',context:{stanzaId:notice.noticeId},action:match[1]};
}
export function noticeContent(text,mentions,token){
  return {viewOnceMessage:{message:{messageContextInfo:{deviceListMetadata:{},deviceListMetadataVersion:2},interactiveMessage:{
    header:{title:'Megatron • Solicitação de entrada',hasMediaAttachment:false},
    body:{text},footer:{text:'Somente administradores podem decidir'},contextInfo:{mentionedJid:mentions},
    nativeFlowMessage:{buttons:[
      {name:'quick_reply',buttonParamsJson:JSON.stringify({display_text:'✅ Aprovar',id:`megatron-entry:approve:${token}`})},
      {name:'quick_reply',buttonParamsJson:JSON.stringify({display_text:'❌ Recusar',id:`megatron-entry:reject:${token}`})}
    ],messageParamsJson:''}
  }}}};
}
export async function sendApprovalNotice(sock,group,payload,generate){
  const buttonToken=randomBytes(16).toString('hex');
  const content=noticeContent(payload.text,payload.mentions,buttonToken);
  const message=generate(group,content,{userJid:sock.user.id});
  if(!message?.key?.id || !message.message)throw Error('Não foi possível gerar os botões de entrada');
  await sock.relayMessage(group,message.message,{messageId:message.key.id,additionalNodes:[
    {tag:'biz',attrs:{},content:[{tag:'interactive',attrs:{type:'native_flow',v:'1'},content:[{tag:'native_flow',attrs:{v:'9',name:'mixed'}}]}]}
  ]});
  return {key:message.key,buttonToken};
}

// Botões de link (cta_url) com imagem opcional no cabeçalho, usados pelas campanhas.
const BIZ_NODE=[{tag:'biz',attrs:{},content:[{tag:'interactive',attrs:{type:'native_flow',v:'1'},content:[{tag:'native_flow',attrs:{v:'9',name:'mixed'}}]}]}];
export function linkButtonsContent({text,footer='',buttons,mentions=[],header=null}){
  return {viewOnceMessage:{message:{messageContextInfo:{deviceListMetadata:{},deviceListMetadataVersion:2},interactiveMessage:{
    header:header?{title:'',hasMediaAttachment:true,...header}:{title:'',hasMediaAttachment:false},
    body:{text:text||'👇'},footer:{text:footer},
    ...(mentions.length?{contextInfo:{mentionedJid:mentions}}:{}),
    nativeFlowMessage:{buttons:buttons.map(b=>({name:'cta_url',buttonParamsJson:JSON.stringify({display_text:b.text,url:b.url,merchant_url:b.url})})),messageParamsJson:''}
  }}}};
}
export async function sendLinkButtons(sock,jid,payload,generate){
  const message=generate(jid,linkButtonsContent(payload),{userJid:sock.user.id});
  if(!message?.key?.id || !message.message)throw Error('Não foi possível gerar os botões de link');
  await sock.relayMessage(jid,message.message,{messageId:message.key.id,additionalNodes:BIZ_NODE});
  return message.key;
}
