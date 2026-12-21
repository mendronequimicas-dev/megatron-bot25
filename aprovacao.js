import {aliases, participant} from './moderacao.js';
import {blacklistEntry} from './gestao.js';
import {t, tag} from './textos.js';
function requestPerson(p){return {id:p.jid,phoneNumber:p.phoneNumber,lid:p.lid};}
export function approvalAction(text){
  const t=text.trim().toLowerCase().replace(/[\uFE0E\uFE0F]/g,'');
  if (['/aprovar','aprovar','✅ aprovar','1'].includes(t)) return 'approve';
  if (['/recusar','recusar','❌ recusar','2'].includes(t)) return 'reject';
  return null;
}
export async function managePending(sock,group,cfg,blacklist,save,now=Date.now()){
  if (!cfg?.active || !group.endsWith('@g.us')) return;
  if (!cfg.manualApproval && !blacklist.length) return;
  const meta=await sock.groupMetadata(group);
  const me=participant(meta.participants,[sock.user?.id,sock.user?.lid]);
  if (!me?.admin) return;
  const pending=await sock.groupRequestParticipantsList(group);
  cfg.entryNotices ??= [];
  let changed=false;
  for(const old of cfg.entryNotices){
    if(old.pending && !pending.some(p=>aliases(requestPerson(p)).some(id=>old.ids.includes(id)))){old.pending=false;changed=true;}
  }
  if(changed)save();
  for(const p of pending){
    const person=requestPerson(p);
    if(typeof person.id!=='string' || !/^\d+@(lid|s\.whatsapp\.net)$/.test(person.id))continue;
    const ids=aliases(person);
    const notice=cfg.entryNotices.find(n=>n.pending && n.ids.some(id=>ids.includes(id)));
    const blockedEntry=blacklistEntry(blacklist,person);
    if(blockedEntry){
      const result=await sock.groupRequestParticipantsUpdate(group,[person.id],'reject');
      if(result?.some(r=>r.jid===person.id && String(r.status)==='200')){
        if(notice){notice.pending=false;notice.decision='reject';notice.automatic=true;save();}
        await sendDecision(sock,group,person.id,'reject','Megatron',`Lista negra: ${blockedEntry.reason}`);
      }
      continue;
    }
    if(!cfg.manualApproval)continue;
    if(notice){
      if(!Number.isFinite(notice.at)){notice.at=now;save();}
      if(now-notice.at>=60000){
        // Reconsulta antes de decidir: o administrador pode ter resolvido pelo aplicativo.
        const fresh=await sock.groupRequestParticipantsList(group);
        const current=fresh.find(p=>aliases(requestPerson(p)).some(id=>notice.ids.includes(id)));
        if(!current){notice.pending=false;save();continue;}
        const blocked=blacklistEntry(blacklist,requestPerson(current));
        const action=blocked?'reject':'approve';
        const result=await sock.groupRequestParticipantsUpdate(group,[current.jid],action);
        if(result?.some(r=>r.jid===current.jid && String(r.status)==='200')){
          notice.pending=false;notice.decision=action;notice.automatic=true;save();
          await sendDecision(sock,group,current.jid,action,'Megatron',blocked?'Participante na lista negra.':'Nenhum administrador decidiu em 1 minuto; participante fora da lista negra.');
        }
      }
      continue;
    }
    const text=t('solicitacaoEntrada',{membro:tag(person.id),grupo:meta.subject || 'Este grupo'});
    let sent;
    try{
      sent=typeof sock.sendApprovalNotice==='function'
        ? await sock.sendApprovalNotice(group,{text,mentions:[person.id]})
        : await sock.sendMessage(group,{text,mentions:[person.id]});
    }catch(e){
      if(e.cooldown || /rate-overlimit/i.test(e.message || ''))throw e;
      console.error('Falha ao enviar botões; usando aviso por resposta:',e.message);
      sent=await sock.sendMessage(group,{text,mentions:[person.id]});
    }
    if(!sent?.key?.id)continue;
    cfg.entryNotices.push({jid:person.id,ids,noticeId:sent.key.id,buttonToken:sent.buttonToken,pending:true,at:now});
    // Preserva os avisos pendentes; limita apenas o histórico já encerrado.
    const old=cfg.entryNotices.filter(n=>!n.pending).slice(-100);
    cfg.entryNotices=[...old,...cfg.entryNotices.filter(n=>n.pending)];
    save();
  }
}
export async function handleApproval({text,context,group,cfg,admin,sender,sock,blacklist,save,warn}){
  const action=approvalAction(text);
  if(!action)return false;
  const notice=(cfg?.entryNotices || []).find(n=>n.noticeId===context?.stanzaId);
  if(!notice){
    if(text.trim().startsWith('/')){
      await sock.sendMessage(group,{text:'Responda ao aviso de solicitação do Megatron com /aprovar ou /recusar.'});
      return true;
    }
    return false; // Conversas comuns com "aprovar" sem resposta não são comandos.
  }
  if(!admin){await warn(sender);return true;}
  if(!cfg.active || !cfg.manualApproval){await sock.sendMessage(group,{text:'A aprovação manual está desligada neste grupo.'});return true;}
  if(!notice.pending){await sock.sendMessage(group,{text:'Essa solicitação já foi resolvida ou não está mais pendente.'});return true;}
  const meta=await sock.groupMetadata(group);
  const me=participant(meta.participants,[sock.user?.id,sock.user?.lid]);
  if(!me?.admin){await sock.sendMessage(group,{text:'O bot precisa ser administrador para aprovar ou recusar.'});return true;}
  if(!participant(meta.participants,aliases(sender))?.admin){await warn(sender);return true;}
  const pending=await sock.groupRequestParticipantsList(group);
  const current=pending.find(p=>aliases(requestPerson(p)).some(id=>notice.ids.includes(id)));
  if(!current){notice.pending=false;save();await sock.sendMessage(group,{text:'Essa solicitação não está mais pendente.'});return true;}
  const person=requestPerson(current);
  if(action==='approve' && blacklistEntry(blacklist,person)){
    await sock.sendMessage(group,{text:'🚫 Não aprovo participantes que estão na lista negra.'});return true;
  }
  try{
    const result=await sock.groupRequestParticipantsUpdate(group,[current.jid],action);
    if(!result?.some(r=>r.jid===current.jid && String(r.status)==='200'))throw Error('Não confirmado');
    notice.pending=false;notice.decision=action;save();
    await sendDecision(sock,group,current.jid,action,`Administrador @${sender.id.split('@')[0]}`,'',[sender.id]);
  }catch{
    await sock.sendMessage(group,{text:'Não consegui confirmar a decisão. Confira se a solicitação continua pendente.'});
  }
  return true;
}

export function entryCheckNeeded(cfg,now,nextCheck=0){
  if(!cfg?.active || now<nextCheck)return false;
  return Boolean(cfg.entryEventPending || (cfg.manualApproval && (cfg.entryNotices||[]).some(n=>n.pending && now-n.at>=60000)));
}

export async function sendDecision(sock,group,jid,action,actor,reason='',extraMentions=[]){
  const text=action==='approve'
    ? t('entradaAprovada',{membro:tag(jid)})
    : t('entradaRecusada',{membro:tag(jid)});
  await sock.sendMessage(group,{text:`${text}\nDecisão: ${actor}.${reason?`\nMotivo: ${reason}`:''}`,mentions:[...new Set([jid,...extraMentions])]});
}
