'use strict';
// Section display data stays outside the versioned numeric worker contract.
const Sections=(()=>{
 const books={UK:['UK · BS EN 10365 (Blue Book) · UB / UC','d9465122d543d495a79796906af2c9bb4023f5f7ee33a55a1a6a16b7deb46f1f'],EN:['EN · European I and H sections','fc3258578820f61aa684eaedb1186bdc26a229dd7c83f90563332225bf8936e4']};
 const rows=new Map,chosen=new WeakMap,unavailable=[],familyNames={UB:'Universal beam',UC:'Universal column',IPE:'Parallel flange beam',HEA:'Light wide flange',HEB:'Wide flange',HEM:'Heavy wide flange'};
 const tidy=x=>String(x).toUpperCase().replace(/[\s×X_-]/g,'');
 const SHA=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');
 const dims=r=>({h:r[2],b:r[3],tw:r[4],tf:r[5]});
 const list=x=>[[x.support,'S'],...x.members.map(m=>[m,m.id])].filter(([a])=>a);
 const text=r=>r[0]==='UB'||r[0]==='UC'?r[0]+' '+r[1]:r[1];
 const labels=o=>chosen.get(o)?text(chosen.get(o).row):o?.family==='Flat'?'Custom flat bar':'Custom I / H';
 const key=(code,f,n)=>[code,f,n].join('|');
 function put(code,r){
   let id=key(code,r[0],r[1]);
   if(rows.has(id)||r.length!==13||r.slice(2).some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid catalogue entry');
   rows.set(id,{row:r,id,code});
 }
 async function load(){
  for(let [code,[,hash]] of Object.entries(books)){
   try{
    const res=await fetch(code.toLowerCase()+'-sections.json?v=sc4',{cache:'no-cache',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(9000)});
    const bytes=await res.arrayBuffer();
    if(!res.ok||await SHA(bytes)!==hash)throw Error();
    const data=JSON.parse(new TextDecoder().decode(bytes));for(let r of data)put(code,r)
   }catch{unavailable.push(code)}
  }
 }
 function apply(o,a){if(!a)throw Error('Section unavailable. No substitution made.');Object.assign(o,dims(a.row));if(o.id)o.family='I';chosen.set(o,a);return o}
 function initial(o,isSupport){let a=rows.get(isSupport?'UK|UC|254 × 254 × 73':'UK|UB|203 × 102 × 23');if(!a)throw Error('Missing UK defaults. Reload to restore the catalogue.');return apply(o,a)}
 function entries(x){
  const sections=[];
  for(let [o,k] of list(x)){
   let a=chosen.get(o);if(!a)continue;
   if((k!=='S'&&o.family!=='I')||Object.keys(dims(a.row)).some(v=>o[v]!==dims(a.row)[v]))throw Error('Section geometry mismatch. Reselect the member.');
   sections.push({member:k,id:a.id,source:books[a.code][1]})
  }
  return sections
 }
 function project(x){return {schema:'SC-Catalogue-1',draft:x,sections:entries(x)}}
 function read(x){
  if(x?.schema!=='SC-Catalogue-1')return checkDraft(x);
  if(Object.keys(x).sort().join('|')!=='draft|schema|sections'||!Array.isArray(x.sections)||x.sections.length>4)throw Error('Invalid project.');
  let draft=checkDraft(x.draft),objs=new Map(list(draft).map(([o,k])=>[k,o]));
  for(let record of x.sections){
   let o=objs.get(record.member),a=rows.get(record.id);
   if(!o||!a||record.source!==books[a.code][1]||Object.keys(record).sort().join('|')!=='id|member|source')throw Error('Missing or changed catalogue. Load the exact source before opening. No substitution made.');
   chosen.set(o,a);objs.delete(record.member)
  }
  entries(draft);return draft
 }
 function panel(o){
  let a=chosen.get(o),r=a?.row;
  const names=[['Custom','User defined · custom dimensions'],...Object.entries(books).filter(([c])=>!unavailable.includes(c)).map(([c,b])=>[c,b[0]])];
  let val=r?'<div class="profile-stats"><strong>'+esc(text(r))+'</strong><span>'+r[7]+' kg/m</span></div>'+
   '<dl class="dimensions">'+['Depth h','Width b','Web tw','Flange tf','Root r'].map((t,i)=>'<div><dt>'+t+'</dt><dd>'+r[i+2]+'</dd></div>').join('')+'</dl>'+
   '<details class="section-info"><summary>Section properties · mm</summary><dl>'+['Area · mm²','Iᵧ · mm⁴','Iz · mm⁴','Wₑₗ,y · mm³','Wₑₗ,z · mm³'].map((s,i)=>'<div><dt>'+s+'</dt><dd>'+r[8+i].toLocaleString('en-US',{maximumFractionDigits:5})+'</dd></div>').join('')+'</dl><small>Catalogue properties are for reference. The worker receives h, b, web and flange only. Check fillet clearance separately.</small></details>':'';
  return '<div class="section-ui">'+
   '<label>Catalogue<select id="catalogue">'+options(names,a?.code||'Custom')+'</select></label>'+
   '<div id="selectors"><label>Section family<select id="series"></select></label><label hidden id="findRow">Find designation<input id="findSection" type="search" autocomplete="off" placeholder="e.g. UC 254 × 254 × 73"></label>'+
   '<label>Section size<span class="row"><select id="sectionSize"></select><button id="search" aria-label="Find designation">Find…</button></span></label>'+
   '<div class="row" id="pending" hidden><small role="status" id="matches"></small><button hidden id="undoFilter">Cancel selection</button></div></div>'+
   '<details id="properties"><summary>Section properties &amp; sources</summary>'+val+'<div class="sourceLine"><a href="SECTION-SOURCES.txt" target="_blank" rel="noopener noreferrer">Sources &amp; units</a><button id="localCatalogue">Load local catalogue</button></div>'+
   '<input type="file" id="catalogueFile" accept=".json" hidden></details></div>'
 }
 let pending=false;
 function bind(o){
  const c=$('catalogue'),s=$('series'),n=$('sectionSize'),f=$('findSection'),cancel=$('undoFilter'),a=chosen.get(o);
  const reset=()=>{
   $('selectors').hidden=c.value==='Custom';
   const families=[...new Set([...rows.values()].filter(b=>b.code===c.value).map(b=>b.row[0]))];
   s.innerHTML=options([['','All series'],...families.map(v=>[v,v==='UC'?'H section · universal column':v==='UB'?'I section · universal beam':v+(familyNames[v]?' · '+familyNames[v]:'')])],a?.code===c.value?a.row[0]:'');
   f.value='';f.placeholder=c.value==='UK'?'e.g. UC 254 × 254 × 73':c.value==='EN'?'e.g. IPE 160':'e.g. W200X19.3';
  };
  function filter(){
   const q=tidy(f.value);
   const data=[...rows.values()].filter(b=>b.code===c.value&&(!s.value||b.row[0]===s.value)&&tidy(text(b.row)).includes(q));
   n.innerHTML=options([['',data.length?'Choose a size…':'No matches'],...data.map(b=>[b.id,((b.code==='UK'&&s.value)?b.row[1]:text(b.row))+(outside(dims(b.row))?' · draft only':'')])],pending?'':a?.id||'');
   $('matches').textContent=data.length+' available'+(pending?' · choose a size to apply':'');n.disabled=!data.length;cancel.hidden=!pending;$('pending').hidden=!pending
  }
  function wait(){pending=true;filter();msg('Select a section size or cancel. The drawing still shows the previous section.')}
  $('search').onclick=()=>{$('findRow').hidden=false;f.focus()};s.onchange=()=>{f.value='';wait()};
  f.oninput=()=>{if(/^(UB|UC|HEA|HEB|HEM|IPE|W|HP|M|S)/.test(tidy(f.value)))s.value='';wait()};
  f.onkeydown=e=>{if(e.key==='Enter'&&n.options.length===2){e.preventDefault();n.selectedIndex=1;n.onchange()}else if(e.key==='Escape'){e.preventDefault();cancel.click()}};
  c.onchange=()=>{if(c.value==='Custom'){chosen.delete(o);pending=false;edit(sel);msg('Custom section. Edit the dimensions directly.');return}reset();wait()};
  n.onchange=()=>{if(!n.value)return;apply(o,rows.get(n.value));pending=false;edit(sel);msg(flags()||labels(o)+' applied. Check bolt, plate and weld clearances.')};
  cancel.onclick=()=>{pending=false;inspect();msg('Selection cancelled. Previous section retained.')};
  $('localCatalogue').onclick=()=>$('catalogueFile').click();
  $('catalogueFile').onchange=async ev=>{
   let file=ev.target.files[0];if(!file)return;const marker=rev;
   try{
    if(file.size>850000)throw Error();
    let buf=await file.arrayBuffer(),hash=await SHA(buf);
    if(hash!=='959f9033c99c7884c834c989df2d7e6e1f904bad66126ffb403f41a7ec0b592b')throw Error();
    if(marker!==rev||!ev.target.isConnected)return;
    if(!books.AISC){
     let data=JSON.parse(new TextDecoder().decode(buf));
     let source=data.filter(r=>r.Kind==='I'&&['W (AISC)','S (AISC)','M (AISC)','HP (AISC)'].includes(r.Family));
     for(let r of source)put('AISC',[r.Family,r.Name,...['H','B','Tw','Tf','Radius','Mass','Area','Iy','Iz','WelY','WelZ'].map(k=>Number(r[k].toFixed(5)))]);
     books.AISC=['US · AISC v15 SI · local',hash]
    }
    pending=false;inspect();msg('Local AISC I profiles available in Catalogue for this tab. No file upload.')
   }catch{msg('Select the desktop Catalogues/catalogue.aisc.json file for Mesh Revision 43790262977-1. Other files are not accepted.')}
  };
  reset();filter()
 }
 function ready(){if(pending)throw Error('Choose a section size or cancel before continuing.')}
 return {load,initial,labels,panel,bind,entries,read,project,ready,unavailable,isCatalogue:o=>chosen.has(o),pending:()=>pending};
})();
