'use strict';
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),newID=k=>k+crypto.randomUUID().slice(0,8),zero=()=>[0,0,0,0,0,0],axes=['Fx','Fy','Fz','Mx','My','Mz'];
const support=()=>({h:250,b:210,tw:12,tf:16,grade:275,face:'Flange'}),member=()=>({id:newID('M'),family:'I',h:146,b:80,tw:8,tf:10,alpha:0,beta:0,roll:0,y:0,z:0,offset:0,grade:275}),group=()=>({rows:2,cols:2,pitch:64,gauge:70,d:16,hole:18,grade:'8.8',y:0,z:0}),pair=()=>({leg:5,length:100,sides:'Both'}),part=(member,type='End')=>({id:newID('P'),member,type,w:130,h:160,t:10,y:0,z:0,grade:275,bolts:null,weld:null});
function load(members,number){return {id:newID('L'),kind:'ULS',points:Object.fromEntries(members.map(m=>[m.id,zero()]))}}
function starter(blank=false){
 let d={schema:'SC-Builder-1',title:blank?'New connection':'Beam to column joint',support:null,members:[],plates:[],cases:[]};
 if(!blank){let m=Sections.initial(member(),false),p=part(m.id);p.h=220;p.bolts=group();p.weld=pair();d.support=Sections.initial(support(),true);d.members=[m];d.plates=[p];let l=load(d.members);l.points[m.id]=[0,0,-15,0,0,0];d.cases.push(l)}
 return d
}
let d=starter(true),sel='S',dirty=false,rev=0,token='',job=null,study=null,user='',timer,reqno=0;
const msg=s=>$('message').textContent=s, act=(id,f)=>$(id).onclick=async()=>{try{await f()}catch(e){msg(e.message);if($('modal').open)$('feedback').textContent=e.message}},
btn=(id,s,cl='')=>'<button id="'+id+'" class="'+cl+'">'+s+'</button>', meta=s=>'<span class="meta">'+s+'</span>', band=(s,warn=false)=>'<div class="band'+(warn?' attn':'')+'">'+s+'</div>',
options=(vs,val)=>vs.map(v=>{let [k,t]=Array.isArray(v)?v:[v,v];return '<option value="'+esc(k)+'" '+(String(k)===String(val)?'selected':'')+'>'+esc(t)+'</option>'}).join(''),
dlg=(title,txt)=>{$('mt').textContent=title;$('content').innerHTML=txt+'<p id="feedback" role="alert"></p>';$('modal').showModal()},close=()=>$('modal').close();
function redraw(){V.draw(d,sel)}
function flags(){
 if(!d.support||!d.members.length)return 'Add a support and a connecting member.';
 if(!d.plates.length)return 'Add a plate to a connecting member.';
 if(d.members.length!==1||d.plates.length!==1||d.plates[0].type!=='End')return 'Draft only. The worker currently supports a single end plate and one member.';
 let m=d.members[0],p=d.plates[0];
 if([m,d.support].some(a=>a.b<40||a.h<40||a.b>900||a.h>900||a.tw<4||a.tw>40||a.tf<4||a.tf>40))return 'Draft only. This worker requires depth and width 40–900 mm and thicknesses 4–40 mm.';
 if(m.family==='I'&&(m.h>p.h||m.b>p.w))return 'Draft only. The end plate must cover the incoming section depth and width for this worker.';
 if(p.weld&&p.weld.leg>m.tw)return 'Draft only. The fillet leg exceeds the incoming web thickness. Edit the weld or choose a different member.';
 if(p.weld&&p.weld.leg>p.t)return 'Draft only. The fillet leg exceeds the end plate thickness.';
 if(m.grade!==p.grade)return 'Draft only. Use matching member and plate grades for this worker.';if(m.alpha||m.beta||m.roll||m.y||m.z||p.y||p.z)return 'Draft only. The worker requires a centred, square connection.';
 if(p.bolts&&(p.bolts.grade!=='8.8'||p.bolts.rows>4))return 'Draft only. Screening supports grade 8.8 and 2 to 4 rows.';if(!p.weld||p.weld.sides!=='Both'||!p.bolts||p.bolts.cols!==2||p.bolts.y||p.bolts.z)return 'Use a centred two-column bolt group and a paired web weld.';
 if(!d.cases.length||d.cases.some(l=>!Object.values(l.points).some(a=>a.some(Boolean))))return 'Enter a nonzero load for every case.';
 return ''
}
function update(){if(job&&['queued','running'].includes(job.status)&&token)api('/jobs/'+job.id+'/cancel',{}).catch(()=>msg('Previous job detached. Cancellation could not be confirmed.'));rev++;dirty=true;job=null;study=null;clearTimeout(timer);reqno++;$('changed').textContent='Edited';$('refs').value='';msg(flags()||'Unverified · Run checks to validate geometry and loads');$('info').textContent=flags()||'Worker validation required. No active results.';redraw()}
function pick(k){Sections.ready();sel=k;render();if(innerWidth<950)$('inspect').scrollIntoView({block:'nearest'})}
function edit(k){update();pick(k)}
function tree(){
 let node=(id,tag,s,b,t='')=>'<button class="'+t+(sel===id?' on':'')+'" data-pick="'+id+'"><span class="tag">'+tag+'</span><span><b>'+s+'</b>'+(b?'<small>'+b+'</small>':'')+'</span></button>';
 let a=d.support;
 $('tree').innerHTML=meta('Supporting member')+(a?node('S','S',esc(Sections.labels(a)),a.h+' × '+a.b+' · '+a.face):btn('newS','+ Support'))+meta('Connecting members')+d.members.map((m,i)=>node(m.id,'M'+(i+1),esc(Sections.labels(m)),m.h+' × '+(m.family==='Flat'?m.tw:m.b)+' · S'+m.grade,'member')).join('')+(d.members.length<3?btn('newM','+ Member'):'')+meta('Connection details')+d.plates.map((p,i)=>node(p.id,'P'+(i+1),p.type+(p.type==='Stiffener'?'':' plate'),p.w+' × '+p.h+' × '+p.t,'plate')+(p.bolts?node('B'+p.id,'B','M'+p.bolts.d+' · '+p.bolts.rows+' × '+p.bolts.cols,'','child'):'')+(p.weld?node('W'+p.id,'W',p.weld.leg+' mm fillet','','child'):'')).join('')+(d.members.length&&d.plates.length<8?btn('newP','+ Plate'):'');
 $('tree').querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>pick(b.dataset.pick));for(let [id,k]of [['newS','S'],['newM','M'],['newP','P']])if($(id))act(id,()=>insert(k))
}
function insert(k){
 if(k==='S'&&!d.support){d.support=Sections.initial(support(),true);edit('S')}
 else if(k==='M'&&d.members.length<3){let m=Sections.initial(member(),false);m.z=d.members.length*175;d.members.push(m);d.cases.forEach(c=>c.points[m.id]=zero());edit(m.id)}
 else if(k==='P'&&d.members.length&&d.plates.length<8){
  dlg('Add plate','<label>Owner<select id="owner">'+options(d.members.map((m,i)=>[m.id,'M'+(i+1)]),sel)+'</select></label><label>Component<select id="type">'+options(['End','Fin','Stiffener'],'End')+'</select></label>'+btn('makeP','Add plate','primary'));
  act('makeP',()=>{let p=part($('owner').value,$('type').value);d.plates.push(p);close();edit(p.id)})
 }
}
function inspect(){
 let m=d.members.find(x=>x.id===sel),p=d.plates.find(x=>x.id===sel||sel.slice(1)===x.id),g=sel[0],o=m||(sel==='S'?d.support:g==='B'?p?.bolts:g==='W'?p?.weld:p);
 let h=$('inspect');if(sel==='results')return resultPanel();
 if(!o){h.innerHTML='<div class="heading">Properties</div><div class="props">'+band('Select a component or start with Add. The sketch is editable without an account.')+'</div>';return}
 let field=(k,s,vs=null,min=1,max=1500,wide=false)=>'<label class="'+(wide?'wide':'')+'">'+s+(vs?'<select data-prop="'+k+'">'+options(vs,o[k])+'</select>':'<input type="number" step="0.001" required data-prop="'+k+'" value="'+o[k]+'" min="'+min+'" max="'+max+'">')+'</label>';
 let mat=()=>field('grade','Steel grade',[[235,'S235'],[275,'S275'],[355,'S355']]),pos=(k,s)=>field(k,s,null,-500,500),grid=s=>'<div class="grid">'+s+'</div>',title,body;
 if(m||g==='S'){
  title=m?'Connecting member':'Supporting member';
  body=Sections.panel(o)+(Sections.isCatalogue(o)?grid((m?'':field('face','Bearing face',['Flange','Web']))+mat()):grid((m?field('family','Profile',[['I','I / H'],['Flat','Flat bar']]):field('face','Bearing face',['Flange','Web']))+mat()+field('h','Depth H')+(m?.family==='Flat'?field('tw','Width t'):field('b','Width B')+field('tw','Web t')+field('tf','Flange t'))));
  if(m)body+=meta('Placement · mm')+grid(pos('y','Across y')+pos('z','Vertical z')+field('offset','Load point from weld face · x',null,-500,500,true))+meta('Orientation · degrees')+grid(field('alpha','Elevation α',null,-75,75)+field('beta','Azimuth β',null,-75,75)+field('roll','Roll',[0,90,-90,180]))+band('Angles rotate the member preview. Only zero angles and zero y and z offsets are eligible for this analysis.');
  else body+=band('Steel support with local compression-only contact. The complete support member is outside the calculation scope.')
 }else if(g==='P'){
  title='Plate properties';body=meta('Assignment')+grid(field('member','Owner',d.members.map((v,i)=>[v.id,'M'+(i+1)]))+field('type','Type',['End','Fin','Stiffener']))+meta('Dimensions · mm')+grid(field('w','Width')+field('h','Height')+field('t','Thickness')+mat()+pos('y','Across y')+pos('z','Vertical z'))+meta('Attachments')+btn('bolts',p.bolts?'Edit bolts':'+ Bolt group','soft')+' '+btn('weld',p.weld?'Edit weld':'+ Weld','soft')+band('End plates lie in yz, fin plates in xz. Stiffeners are drawn in xy. Only a single end plate can run here.');
 }else if(g==='B'){
  title='Bolt group';body=meta('Fasteners · mm')+grid(field('d','Diameter',[12,16,20,24])+field('hole','Hole Ø')+field('grade','Grade',['8.8','10.9'])+field('cols','Columns',[1,2,3,4])+field('rows','Rows',[2,3,4,5,6,7,8])+field('pitch','Pitch')+field('gauge','Gauge')+pos('y','Across offset')+pos('z','Height offset'))+band('Centred pattern measured from plate centre. 8.8 bolts, normal round holes and threads in shear are required for screening.')
 }else{
  title='Web weld';body=meta('Fillet · mm')+grid(field('leg','Equal leg')+field('length','Length')+field('sides','Weld sides',['Both','Left','Right'],1,1,true))+band('Web welds are centred vertically. The leg dimension is not the throat. No flange weld is assumed.')
 }
 h.innerHTML='<div class="heading">'+title+'</div><div class="props">'+body+'<div class="row">'+(p&&g!=='P'?btn('parentP','Plate'):'')+btn('delete','Remove','warn')+'</div></div>';
 if(m||g==='S')Sections.bind(o);
 h.querySelectorAll('[data-prop]').forEach(el=>{
  let k=el.dataset.prop;
  el.oninput=()=>{if(el.validity.valid){o[k]=typeof o[k]==='number'?Number(el.value):el.value;if(k==='d')o.hole=({12:13,16:18,20:22,24:26})[o.d];update();tree()}else{update();msg('Invalid dimension. Correct it before continuing.')}};
  el.onchange=()=>{if(!el.validity.valid){msg('Invalid dimension. Correct before continuing.');return}if(['family','d','type'].includes(k))inspect()}
 });
 if(g==='P'){act('bolts',()=>{if(!p.bolts){p.bolts=group();edit('B'+p.id)}else pick('B'+p.id)});act('weld',()=>{if(!p.weld){p.weld=pair();edit('W'+p.id)}else pick('W'+p.id)})}
 if($('parentP'))act('parentP',()=>pick(p.id));
 act('delete',()=>{if(m){if(!confirm('Remove member and its plates, bolts, welds and load points?'))return;d.members=d.members.filter(v=>v!==m);d.plates=d.plates.filter(x=>x.member!==sel);d.cases.forEach(c=>delete c.points[m.id])}else if(g==='S')d.support=null;else if(g==='P')d.plates=d.plates.filter(x=>x!==p);else p[g==='B'?'bolts':'weld']=null;edit(p&&g!=='P'?p.id:'S')})
}
function inputs(){
 let body=$('rows');body.innerHTML='';
 d.cases.forEach((c,i)=>d.members.forEach((m,j)=>{
  let tr=body.insertRow(),name='L'+(i+1),pref=name+' M'+(j+1);
  tr.innerHTML='<td>'+name+'</td><td>'+(j?c.kind:'<select aria-label="'+name+' state">'+options(['ULS','SLS'],c.kind)+'</select>')+'</td><td>M'+(j+1)+'</td>'+c.points[m.id].map((x,k)=>'<td><input required step=".001" min="-'+(k<3?1000:100)+'" max="'+(k<3?1000:100)+'" aria-label="'+pref+' '+axes[k]+'" type="number" value="'+x+'"></td>').join('')+'<td>'+(j?'':'<button aria-label="Remove '+name+'">×</button>')+'</td>';
  if(!j){tr.querySelector('select').onchange=e=>{c.kind=e.target.value;update();inputs();inspect()};tr.querySelector('button').onclick=()=>{d.cases.splice(i,1);update();inputs();inspect()}}
  tr.querySelectorAll('input').forEach((v,k)=>{v.oninput=()=>{c.points[m.id][k]=v.validity.valid?Number(v.value):null;update();if(sel==='results')inspect()}})
 }));
 $('addload').disabled=!d.members.length||d.cases.length>=3
}
function render(){$('title').value=d.title;tree();inspect();inputs();redraw();$('model').classList.toggle('on',sel!=='results');$('analysis').classList.toggle('on',sel==='results')}
function valid(){Sections.ready();Sections.entries(d);let el=document.querySelector('main :invalid');if(el){el.reportValidity();throw Error('Correct the highlighted value.')}if(d.cases.some(c=>Object.values(c.points).some(v=>v.includes(null))))throw Error('Restore a valid action.');if(!d.title.trim())throw Error('Enter a project title.')}
function download(filename,data,type='application/json'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function checkDraft(x){
 const exact=(o,keys)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).sort().join(' ')!==keys.split(' ').sort().join(' '))throw Error('Invalid draft fields')};
 const assert=b=>{if(!b)throw Error('Invalid draft. Use a SteelCon Builder JSON file.')};
 const shape=(o,ex)=>{exact(o,Object.keys(ex).join(' '));for(let k in ex)if(typeof ex[k]==='number')assert(Number.isFinite(o[k])&&Math.abs(o[k])<=1500)};
 shape(x,starter(true));assert(x.schema==='SC-Builder-1'&&typeof x.title==='string'&&x.title.length<=60&&Array.isArray(x.members)&&x.members.length<=3&&Array.isArray(x.plates)&&x.plates.length<=8&&Array.isArray(x.cases)&&x.cases.length<=3);
 let ids=new Set(),id=(o,key)=>{assert(typeof o.id==='string'&&new RegExp('^'+key+'[a-f0-9]{8}$').test(o.id)&&!ids.has(o.id));ids.add(o.id)};
 if(x.support!==null){shape(x.support,support());assert(['Web','Flange'].includes(x.support.face))}
 for(let m of x.members){shape(m,member());id(m,'M');assert(['Flat','I'].includes(m.family))}
 for(let p of x.plates){shape(p,part(''));id(p,'P');assert(ids.has(p.member)&&/^M/.test(p.member)&&['End','Fin','Stiffener'].includes(p.type));if(p.bolts!==null){shape(p.bolts,group());assert(['8.8','10.9'].includes(p.bolts.grade)&&Number.isInteger(p.bolts.rows)&&Number.isInteger(p.bolts.cols)&&p.bolts.rows>=2&&p.bolts.rows<=8&&p.bolts.cols>=1&&p.bolts.cols<=4)}if(p.weld!==null){shape(p.weld,pair());assert(['Both','Left','Right'].includes(p.weld.sides))}}
 for(let c of x.cases){exact(c,'id kind points');id(c,'L');assert(['ULS','SLS'].includes(c.kind));exact(c.points,x.members.map(m=>m.id).join(' '));for(let a of Object.values(c.points))assert(Array.isArray(a)&&a.length===6&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000))}
 return x
}
document.addEventListener('click',e=>{if(Sections.pending()&&!e.target.closest('#selectors,#catalogue')&&!$('modal').open){e.preventDefault();e.stopImmediatePropagation();msg('Choose a size or cancel the section change.');return}let el=document.querySelector('#inspect input:invalid');if(el&&!el.contains(e.target)&&!$('modal').open){e.preventDefault();e.stopImmediatePropagation();el.reportValidity();msg('Correct the invalid dimension before continuing.')}},true);
act('close',close);act('new',()=>{if(dirty&&!confirm('Discard changes and start a blank connection?'))return;d=starter(true);update();render();insert('S')});
act('open',()=>$('file').click());$('file').onchange=async e=>{try{let f=e.target.files[0];if(!f)return;if(f.size>24000)throw Error('File exceeds 24 kB');let x=Sections.read(JSON.parse(await f.text()));if(dirty&&!confirm('Replace the current draft?'))return;d=x;update();dirty=false;$('changed').textContent='Opened';pick(d.support?'S':d.members[0]?.id||'S');msg(Sections.entries(d).length?'Saved section designations verified.':'Numeric draft opened as custom. No catalogue assumed.')}catch(e){msg(e.message)}finally{$('file').value=''}};
act('save',()=>{valid();checkDraft(d);download('SteelCon-project.json',JSON.stringify(Sections.project(d),null,2));dirty=false;$('changed').textContent='Saved';msg('Draft with section IDs saved. Use Solver JSON for the local launcher.')});
act('packet',()=>{valid();checkDraft(d);if(flags())throw Error(flags());download('SteelCon-draft.json',JSON.stringify(d,null,2));msg('Numeric worker input exported. Save draft separately to retain catalogue designations.')});
act('insert',()=>{dlg('Add component',(!d.support?btn('is','Supporting member')+' ':'')+(d.members.length<3?btn('im','Connecting member')+' ':'')+(d.members.length&&d.plates.length<8?btn('ip','Plate'):'')+'<p>Select a plate to attach bolts and welds.</p>');for(let [id,k] of [['is','S'],['im','M'],['ip','P']])if($(id))act(id,()=>{close();insert(k)})});
$('title').oninput=e=>{d.title=e.target.value;update();if(sel==='results')inspect()};
act('addload',()=>{d.cases.push(load(d.members));update();inputs();inspect()});act('model',()=>pick(d.support?'S':d.members[0]?.id||'S'));act('actions',()=>{$('dock').scrollIntoView({block:'center'});$('rows').querySelector('input')?.focus()});act('analysis',()=>pick('results'));act('go',()=>run('auto'));

const labels=['Bolt shear · kN','Bolt tension · kN','Bolt ratio','Plate VM · MPa','Plate / yield','Weld eq. · MPa','Weld / yield','Weld normal · MPa','Weld normal / limit','Shank VM · MPa','Shank ratio'];
const fmt=x=>Number(x.toPrecision(6)).toString();
function validCases(cases,mode){return !(!Array.isArray(cases)||cases.length!==d.cases.length||!cases.every(c=>c.coverage==='none'&&[2,4,6,8,10].includes(c.governing)&&typeof c.within==='boolean'&&typeof c.adjustedOver==='boolean'&&[c.fe,c.estimate].every(a=>Array.isArray(a)&&a.length===11&&a.every(Number.isFinite))&&(mode!=='auto'?c.hand===null:c.hand.length===3&&c.hand.every(Number.isFinite))))}
function resultPanel(){
 let body='<div class="heading">Results</div><div class="props">';
 if(study)$('info').textContent='Reference only. The model in the drawing is your draft.';
 if(study)body+=meta('Stored reference · separate model')+band(esc(study.id)+' · '+esc(study.title))+'<p>'+esc(study.member)+' → '+esc(study.support)+'</p><p>Plate '+esc(study.geometry.join(' × '))+' mm · '+esc(study.bolts.length)+' M'+esc(study.diam)+'</p><p>ULS · kN, kN·m<br>'+esc(study.uls.join(', '))+'</p>'+study.sls.map(l=>'<p>SLS · '+esc(l.origin)+'<br>'+esc(l.q.join(', '))+'</p>').join('')+study.runs.map(r=>'<h3>'+esc(r.method)+'</h3><div>'+esc(r.latest)+' / '+esc(r.total)+' regional rows · 3.5 → 2.5 mm</div><div>'+esc(r.metric)+' '+esc(r.demand)+' '+esc(r.unit)+' at '+esc(r.at)+' mm'+'</div>').join('')+band('Reference only. No result transfers to an editable assembly.');
 else if(!job)body+=band(esc(flags()||'No current results. Save your draft or run the hand and elastic FEM checks.'))+btn('basic','Hand + FEM 5 mm','primary');
 else{
  let j=job;
  $('info').textContent=j.status==='complete'?'Result for this exact draft. Any edit invalidates it.':'Current job · '+j.status;body+=meta('Current packet')+band(esc(j.status)+' · '+esc(j.mode==='auto'?'Hand + FEM 5 mm':j.mode+' 6 mm')+(j.stage&&j.stage!==j.status?' · '+esc(j.stage):''));
  if(j.status==='complete'){
   body+='<div class="small">'+fmt(j.elapsed)+' seconds · '+fmt(j.peak/1048576)+' MiB</div>'+btn('pdf','Download A4 PDF','primary');
   for(let [i,r] of j.cases.entries())body+='<div class="result"><h3>L'+(i+1)+' · '+d.cases[i].kind+'</h3>'+band((!r.within||r.adjustedOver?'Limit exceeded. ':'')+'Refinement needed. Provisional 5% on listed demands only.',true)+'<b>'+labels[r.governing]+'</b><div class="n">'+fmt(r.fe[r.governing])+'</div><div class="scroll"><table><tr><th>Quantity</th><th>Raw</th><th>+5%</th></tr>'+r.fe.map((x,k)=>'<tr><td>'+labels[k]+'</td><td>'+fmt(x)+'</td><td>'+fmt(r.estimate[k])+'</td></tr>').join('')+'</table></div>'+(r.hand?'Hand bolt ratio '+fmt(r.hand[2]):'')+'</div>';
   body+=meta('Other runs · 6 mm comparisons')+btn('fem','FEM')+' '+btn('mf','Meshfree')+' '+btn('basic','Basic')
  }else if(['queued','running'].includes(j.status))body+=btn('stop','Cancel this job');
  else body+=btn('basic','Retry basic')
 }
 if(token){
   body+=meta('Private queue')+'<p>Give this session ID to the operator for one 60-second submission slot.</p><code id="applicant">'+esc(visitorID)+'</code><p class="small">Save the draft locally before closing. Reports need this session, the exact draft and the job ID. Download before closing this tab or the 55-minute limit. Re-entering an email cannot restore access.</p>';
   if(job&&!job.local)body+='<p>Job ID</p><code id="receipt">'+esc(job.id)+'</code>';
   body+='<p><label for="recover">Open a completed report</label></p><input type="text" id="recover" maxlength="36" placeholder="Job ID"> '+btn('lookup','Open report');
  }
 body+=meta('Private laptop files')+btn('importProof','Open local results')+'<p class="small">In one job folder, select request.json, result.json, timing.json and SteelCon.pdf together. Only load trusted files.</p>';
 $('inspect').innerHTML=body+band('Research only. No plastic redistribution, inverse SLS search, full assembly verification or engineering acceptance.')+'</div>';
 if($('lookup'))act('lookup',async()=>{
  valid();checkDraft(d);if(flags())throw Error(flags());
  let id=$('recover').value.trim(),seq=reqno;
  if(job&&['queued','running'].includes(job.status)&&job.id!==id)throw Error('Finish your current job first.');
  const j=await receipt(id,false);if(seq!==reqno)return;
  reqno++;clearTimeout(timer);study=null;job=j;pick('results');msg('Report verified for this draft.')
 });
 act('importProof',localImport);for(let [id,mode] of [['basic','auto'],['fem','FEM'],['mf','Meshfree']])if($(id))act(id,()=>run(mode));
 if($('stop'))act('stop',async()=>{let j=job.id;let out=await api('/jobs/'+j+'/cancel',{});if(job?.id===j){job=out;inspect()}});
 if($('pdf'))act('pdf',async()=>{let j=job.id,doc=job.local||await api('/jobs/'+j+'/report',null,true);if(job?.id===j&&!job.local&&await sha256(await doc.arrayBuffer())!==job.checksum)throw Error('Report integrity mismatch');if(job?.id===j)download('SteelCon-'+j+'.pdf',doc,'application/pdf')})
}

// Local result import. The files never leave this browser. File integrity does not authenticate a third party.
const laptopVersion='601c18fff55d182f6247ea807f4bed2d898052eeac38ab6579642bb1af1458a9';
const sameOrder=v=>Array.isArray(v)?v.map(sameOrder):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sameOrder(v[k])])):v;
const canonical=v=>JSON.stringify(sameOrder(v)).replace(/[^\x00-\x7e]/g,c=>'\\u'+c.charCodeAt().toString(16).padStart(4,'0'));
const sha256=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x))).map(b=>b.toString(16).padStart(2,'0')).join('');
function localImport(){
 valid();checkDraft(d);
 if(flags())throw Error(flags());
 if(job&&['queued','running'].includes(job.status))throw Error('Finish or cancel the active job first.');
 let r=++reqno;
 let file=document.createElement('input');file.type='file';file.multiple=true;file.accept='.json,.pdf';
 file.onchange=async()=>{try{
  let take=(name,max=32000)=>{let a=[...file.files].filter(f=>f.name===name);if(a.length!==1||a[0].size>max)throw Error();return a[0]};
  let j=JSON.parse(await take('request.json').text()),res=JSON.parse(await take('result.json').text()),t=JSON.parse(await take('timing.json').text()),pdf=take('SteelCon.pdf',900000);
  let mode=j.payload.mode;
  if(!['auto','FEM','Meshfree'].includes(mode)||t.status!=='complete'||t.exit!==0||t.version!==laptopVersion||!Number.isFinite(t.peak)||!Number.isFinite(t.elapsed)||!/^[0-9a-f-]{36}$/.test(j.id))throw Error();
  if(canonical(j.payload)!==canonical({draft:d,mode})||j.hash!==await sha256(new TextEncoder().encode(canonical([laptopVersion,j.payload]))))throw Error();
  if(!validCases(res.cases,mode))throw Error();
  if(await sha256(await pdf.arrayBuffer())!==t.pdf||(await pdf.slice(0,5).text())!=='%PDF-')throw Error();
  if(r!==reqno)return;study=null;job={id:j.id,hash:j.hash,mode,status:'complete',stage:'Local files · integrity checked, source unverified',cases:res.cases,peak:t.peak,elapsed:t.elapsed,local:pdf};pick('results');msg('Local report loaded. No remote transfer.')
 }catch{msg('No import. Check exact draft, worker version and the four unmodified result files.')}};
 file.click()
}
function account(){
 $('signin').textContent=token?'End session':'Start session';$('account').textContent=token?user:'Local draft · no session';
 $('refs').innerHTML='<option value="">Reference studies</option><option value="local">Open private study file…</option>';
 let current=token;if(token)api('/studies').then(data=>{if(!token||token!==current)return;library=data;showStudies()}).catch(()=>{})
}
let library=[];
function showStudies(){let r=$('refs');r.length=2;library.forEach((v,i)=>r.add(new Option(v.id+' · '+v.runs.map(j=>j.method).join(' + '),String(i))))}
$('refs').onchange=async e=>{let x=e.target.value;if(x==='local'){
 let f=document.createElement('input');f.type='file';f.accept='.json';f.onchange=async()=>{try{let file=f.files[0];if(file.size>50000||Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).map(b=>b.toString(16).padStart(2,'0')).join('')!=='58cc0ebaf0754064ab6dadf5db9cf34f01f94f9c123c4c807417aeeeb592b485')throw Error();let a=JSON.parse(await file.text());if(!Array.isArray(a)||a.length>8||!a.every(x=>typeof x.title==='string'&&Array.isArray(x.runs)&&x.runs.every(r=>['FEM','Meshfree'].includes(r.method)&&Number.isFinite(r.demand))))throw Error();library=a;showStudies();msg('Private comparison data loaded locally. Choose a study.')}catch{msg('Use the separate reference-study JSON file.')}};e.target.value='';f.click()
 }else{study=x===''?null:library[Number(x)];pick('results')}};

const guestKey='steelcon-builder/visitor/v2',guestDuration=55*60*1000;
const surveyPattern=/^[a-zA-Z0-9_+%-]+([.][a-zA-Z0-9_+%-]+)*@([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?[.])+[a-zA-Z]{2,63}$/;
function startSession(v){
 if(v.end<=Date.now()||v.end>Date.now()+guestDuration||!Number.isSafeInteger(v.end)||!/^[A-Za-z0-9_-]{20,64}$/.test(v.uid)||!/^[A-Za-z0-9._-]{100,4096}$/.test(v.key))throw Error('Session expired.');
 visitorID=v.uid;token=v.key;user='Private session · this tab';account();
 endSession=setTimeout(()=>{clearSession();msg('Session ended. Save your draft locally.')},v.end-Date.now())
}
function restoreSession(){
 try{const x=sessionStorage.getItem(guestKey);if(x)startSession(JSON.parse(x))}
 catch{try{sessionStorage.removeItem(guestKey)}catch{}}
}
const authBase='https://identitytoolkit.googleapis.com/v1/accounts:';
async function sessionAPI(action,body){
 const r=await fetch(authBase+action+'?key='+encodeURIComponent(WEB_APP_KEY),{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'},credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(13000)});
 if(!r.ok)throw Error(r.status===429?'Session limit reached. Retry later.':'Could not start the private session. Local editing is available.');
 return r.json()
}
async function surveyRequest(path,key,body){
 return fetch('https://firestore.googleapis.com/v1/'+dbName+path,{headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,method:body?'POST':'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)})
}
async function beginVisitor(email){
 if(email!==null&&(email.length>128||!surveyPattern.test(email)))throw Error('Enter an email like name@example.org.');
 const end=Date.now()+guestDuration;
 const {localId:uid,idToken:key}=await sessionAPI('signUp',{returnSecureToken:true});
 if(!/^[A-Za-z0-9_-]{20,64}$/.test(uid)||typeof key!=='string')throw Error('Session unavailable.');
 const write=(name,obj,ts,pre={exists:false})=>({update:{name:dbName+'/'+name,fields:field(obj).mapValue.fields},currentDocument:pre,updateTransforms:ts.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))});
 if(email===null)return {uid,key,end};
 try{
  for(let i=0;i<3;i++){
   let a=await surveyRequest('/limit/survey',key);
   if(!a.ok&&a.status!==404)throw Error('Survey temporarily unavailable. You can still edit locally.');
   const old=a.ok?await a.json():null,period=old?.fields?.period?.timestampValue;
   const roll=!old||Date.parse(a.headers.get('date')||new Date().toISOString())>=Date.parse(period)+86400000;
   const count=roll?1:Number(old.fields.count.integerValue)+1;
   if(count>150)throw Error('Daily survey limit reached. You can still edit locally.');
   const limit=write('limit/survey',{count},roll?['period','stamp']:['stamp'],old?{updateTime:old.updateTime}:undefined);
   if(!roll)limit.update.fields.period={timestampValue:period};
   let ack=false;
   try{
    let receipt=await surveyRequest(':commit',key,{writes:[limit,write('survey/'+uid,{email},['stamp']),write('surveyExpiry/'+uid,{},['stamp'])]});
    ack=receipt.ok;
    if(receipt.status===429)throw Error('Quota reached.');
   }catch{}
   if(ack||(await surveyRequest('/surveyExpiry/'+uid,key)).ok)return {uid,key,end};
  }
  throw Error('Survey was not confirmed. Retry later or edit locally.')
 }catch(e){sessionAPI('delete',{idToken:key}).catch(()=>{});throw e}
}
function login(){
 dlg('Start a private session','<form id="visit"><label for="surveyMail">Survey email (optional)</label><input id="surveyMail" type="email" maxlength="128" autocomplete="off" placeholder="Email address"><p>Share an address only if you want it recorded for the SteelCon survey. Only the owner can read it. No password, verification email or marketing.</p><p class="small">Survey addresses are separate. The next worker cleanup after 7 days deletes them. An offline laptop delays deletion. Submitted models go to the operator’s laptop. Use non-sensitive data.</p><p class="small">This tab keeps your session for up to 55 minutes. An email cannot recover a session or unlock reports. Save a local draft and download reports before leaving.</p><button class="primary" type="button" id="skipVisit">Continue without email</button> <button type="submit" id="startVisit">Share email & continue</button> <button id="draftOnly" type="button">Edit locally</button></form>');
 const mail=$('surveyMail'),button=$('startVisit'),form=$('visit');
 mail.focus();$('draftOnly').onclick=close;
 form.onsubmit=ev=>{ev.preventDefault();begin(true)};
 $('skipVisit').onclick=()=>begin(false);
 const begin=async optin=>{
  if(button.disabled)return;
  try{const email=optin?mail.value.trim():null;
   if(optin&&!surveyPattern.test(email))throw Error('Enter a valid email address.');
   button.disabled=true;$('skipVisit').disabled=true;button.textContent='Starting…';$('feedback').textContent='';$('draftOnly').disabled=true;
   let v=await beginVisitor(email);
   if(!form.isConnected||!$('modal').open||token)return;
   let transient=false;try{sessionStorage.setItem(guestKey,JSON.stringify(v))}catch{transient=true}
   startSession(v);mail.value='';close();pick('results');msg(transient?'Storage blocked. Keep this page open.':'Session ready. Laptop time requires owner approval.')
  }catch(e){if(form.isConnected)$('feedback').textContent=e instanceof TypeError||e.name==='TimeoutError'?'Connection unavailable. You can keep editing locally.':e.message}
  finally{button.disabled=false;button.textContent='Share email & continue';if(form.isConnected){$('skipVisit').disabled=false;$('draftOnly').disabled=false}}
 }
}
act('signin',async()=>{if(!token)return login();if(submitting||job&&['queued','running'].includes(job.status))throw Error('Finish or cancel the active job first.');
 if(!confirm('End this private session? Download your reports first. Email cannot restore them.'))return;
 const k=token;clearSession();sessionAPI('delete',{idToken:k}).catch(()=>{});msg('Session ended. Local draft still open.')
});
let submitting=false;
async function run(mode){
 valid();checkDraft(d);if(flags())return dlg('Review connection',band(esc(flags()),true)+'<p>You can still save the editable draft.</p>');
 if(!token)return login();
 if(job&&['queued','running'].includes(job.status))return pick('results');
 if(submitting)return;submitting=true;try{
 let r=++reqno;clearTimeout(timer);study=null;if(sel==='results')inspect();msg('Checking availability…');
 let body={draft:structuredClone(d),mode},hash=await sha256(new TextEncoder().encode(canonical([laptopVersion,body])));if(r!==reqno)return;let j=await api('/jobs',body);if(r!==reqno){if(['queued','running'].includes(j.status)&&token)api('/jobs/'+j.id+'/cancel',{}).catch(()=>msg('Cancellation unconfirmed.'));return}if(j.hash!==hash)throw Error('Worker or draft mismatch');job=j;pick('results');msg(j.status);
 async function poll(){if(r!==reqno)return;try{let v=await api('/jobs/'+j.id);if(r!==reqno)return;if(v.id!==j.id||v.hash!==j.hash)throw Error('Report identity mismatch');job=v;msg(v.stage||v.status);if(sel==='results')inspect();if(['queued','running'].includes(v.status))timer=setTimeout(poll,2500)}catch(e){if(r!==reqno)return;msg(e.message);if(job?.id===j.id){job={...job,status:'unconfirmed',stage:e.message};if(sel==='results')inspect()}}}
 if(['queued','running'].includes(j.status))timer=setTimeout(poll,1200)
 }finally{submitting=false}
}
Sections.load().then(()=>{
 if(!Sections.unavailable.includes('UK')) d=starter();
 V.init(redraw,pick);restoreSession();account();render();$('info').textContent='Fresh elastic calculation required.';document.querySelector('main').inert=false;document.querySelector('header').inert=false;document.querySelector('.strip').inert=false;
 msg(Sections.unavailable.length?'Catalogue could not be verified: '+Sections.unavailable.join(', ')+'. Reload before using it.':'Select a member, choose a family and search for a section size.')
}).catch(()=>msg('Editor could not start. Refresh to reload the files.'))
