export function isRateLimit(error){return /rate-overlimit/i.test(error?.message || '') || Number(error?.data)===429 || error?.output?.statusCode===429;}
export function protectQueries(socket,{now=Date.now,onLimit=()=>{}}={}){
 const cache=new Map();let blockedUntil=0,strikes=0;
 const cached=id=>{const item=cache.get(id);return item && now()-item.at<60000?item.value:undefined;};
 const invalidate=id=>cache.delete(id);
 const call=async(fn,args)=>{
  if(now()<blockedUntil){const e=Error('Consultas pausadas temporariamente pelo limite do WhatsApp');e.cooldown=true;throw e;}
  try{return await fn(...args);}catch(e){
   if(isRateLimit(e)){strikes++;const delay=Math.min(900000,120000*2**(strikes-1));blockedUntil=now()+delay;onLimit(delay);}
   throw e;
  }
 };
 const metadata=socket.groupMetadata.bind(socket);
 socket.groupMetadata=async id=>{const hit=cached(id);if(hit)return hit;const value=await call(metadata,[id]);cache.set(id,{at:now(),value});return value;};
 for(const name of ['groupRequestParticipantsList','groupRequestParticipantsUpdate','groupParticipantsUpdate','groupSettingUpdate','sendMessage','relayMessage']){
  if(typeof socket[name]!=='function')continue;
  const original=socket[name].bind(socket);
  socket[name]=async(...args)=>{const result=await call(original,args);if(['groupParticipantsUpdate','groupSettingUpdate','groupRequestParticipantsUpdate'].includes(name))invalidate(args[0]);return result;};
 }
 return {cached,invalidate,paused:()=>now()<blockedUntil};
}
