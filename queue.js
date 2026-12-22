'use strict';
// Data transport only. Keep UID and short-lived visitor credentials in this tab.
let visitorID='',endSession;
const jobID=/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
const dbName='projects/'+PROJECT+'/databases/(default)/documents';
const unavailable='No active slot for this session. Give the operator your ID from Results and agree a start time.';
function clearSession(){
 try{sessionStorage.removeItem(guestKey)}catch{}
 visitorID='';token='';user='';library=[];job=study=null;reqno++;clearTimeout(timer);clearTimeout(endSession);account();render()
}
function field(v){
 if(typeof v==='string')return {stringValue:v};
 if(typeof v==='number'&&Number.isFinite(v))return Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v};
 if(Array.isArray(v))return {arrayValue:{values:v.map(field)}};
 if(v&&typeof v==='object')return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,field(x)]))}};
 throw Error('Invalid job field')
}
function value(v){
 if(v.mapValue)return Object.fromEntries(Object.entries(v.mapValue.fields).map(([k,x])=>[k,value(x)]));
 if(v.arrayValue)return (v.arrayValue.values||[]).map(value);
 if('integerValue' in v)return Number(v.integerValue);
 return v.doubleValue??v.timestampValue??v.bytesValue??v.stringValue
}
const sendDraft=draft=>({...draft,cases:draft.cases.map(c=>({id:c.id,action:[c.kind,...Object.entries(c.points).flat(2)].join(',')}))});
const readDraft=x=>({...x,cases:x.cases.map(c=>{const [kind,m,...a]=c.action.split(',');return {id:c.id,kind,points:{[m]:a.map(Number)}}})});
const identityOf=(draft,mode)=>sha256(new TextEncoder().encode(canonical([laptopVersion,{draft,mode}])));
async function fire(path,body=null){
 const key=token;
 if(!key||!PROJECT)throw Error('Enter a session before submitting a connection.');
 let r;
 try{r=await fetch('https://firestore.googleapis.com/v1/'+dbName+path,{
  headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,
  method:body?'POST':'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)})
 }catch{throw Error(body?'Connection lost. Check the job ID before retrying.':'Queue offline. Your draft remains local.')}
 if(token!==key)throw Error('Session changed. Start a new session.');
 if(r.status===401){clearSession();throw Error('Session expired. Start a new session.')}
 if(r.status===429)throw Error('Service quota reached. Retry later.');
 if(!r.ok)throw Error(path.includes('/reports/')?'Report unavailable for this session or expired.':body?'Queue declined this change. Check the slot, draft and job status.':unavailable);
 return await r.json()
}
async function record(path){const o=await fire(path);return [value({mapValue:o}),o.updateTime]}
function commit(slot,rev,sent){
 const w={update:{name:dbName+'/queue/slot',fields:field(slot).mapValue.fields},updateMask:{fieldPaths:Object.keys(slot)},currentDocument:{updateTime:rev}};
 if(sent)w.updateTransforms=[{fieldPath:'sent',setToServerValue:'REQUEST_TIME'}];
 return fire(':commit',{writes:[w]})
}
async function receipt(id,pdf){
 if(!jobID.test(id))throw Error('Enter the full job ID.');
 const [r]=await record('/reports/'+id);
 if(r.id!==id||r.uid!==visitorID||r.version!==laptopVersion||!['auto','FEM','Meshfree'].includes(r.mode)
 ||canonical(readDraft(r.draft))!==canonical(d)||r.hash!==await identityOf(d,r.mode))throw Error('This report belongs to a different draft or solver version.');
 let doc=Uint8Array.from(atob(r.pdf),x=>x.charCodeAt(0));
 if(doc.length>680000||new TextDecoder().decode(doc.slice(0,5))!=='%PDF-'||await sha256(doc)!==r.checksum)throw Error('Report integrity mismatch.');
 if(pdf)return new Blob([doc],{type:'application/pdf'});
 const result=JSON.parse(r.result);
 if(!validCases(result.cases,r.mode)||!Number.isFinite(result.elapsed)||!Number.isFinite(result.peak))throw Error('Result structure invalid.');
 return {id,mode:r.mode,hash:r.hash,checksum:r.checksum,status:'complete',stage:'Verified file · laptop',elapsed:result.elapsed,peak:result.peak,cases:result.cases}
}
async function api(route,data=null,pdf=false){
 if(route==='/studies')return [];
 if(route==='/auth/logout')return clearSession();
 const id=route.split('/')[2];
 if(id&&!jobID.test(id))throw Error('Invalid job ID.');
 if(pdf)return receipt(id,true);
 const [s,rev]=await record('/queue/slot');
 if(!visitorID||s.uid!==visitorID||!jobID.test(s.id)||s.version!==laptopVersion)throw Error(unavailable);
 if(route==='/jobs'){
  if(s.state!=='open'||s.mode!==data.mode)throw Error('Ask the owner for a fresh '+(data.mode==='auto'?'basic':data.mode)+' slot.');
  const hash=await identityOf(data.draft,data.mode);
  if(!token||canonical(data.draft)!==canonical(d))throw Error('Input changed. Review the new draft.');
  try{await commit({state:'queued',hash,draft:sendDraft(data.draft)},rev,true)}
  catch(e){
   let check;
   try{[check]=await record('/queue/slot')}catch{throw Error('Submission unconfirmed. Save this job ID and check with the owner before retrying: '+s.id)}
   if(check.id!==s.id||check.hash!==hash||check.uid!==visitorID||!['queued','running','complete'].includes(check.state))throw e
  }
  return {id:s.id,hash,status:'queued',mode:s.mode}
 }
 if(s.id!==id){if(route.endsWith('cancel'))throw Error('Slot changed. No cancellation sent.');return receipt(id,false)}
 if(route.endsWith('cancel')&&['running','queued'].includes(s.state)){
  await commit({state:'cancelled'},rev,false);s.state='cancelled';s.stage='cancelled'
 }
 if(s.state==='complete')return receipt(id,false);
 if(['running','queued'].includes(s.state)&&Date.now()-Date.parse(s.beat||s.sent)>25000)throw Error('No recent worker update. Verify status by job ID.');
 return {id,status:s.state,mode:s.mode,hash:s.hash,stage:s.stage}
}
