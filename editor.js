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
dlg=(title,txt)=>{if($('content').contains($('session')))$('parking').append($('session'));$('mt').textContent=title;$('content').innerHTML=txt+'<p id="feedback" role="alert"></p>';$('modal').showModal()},close=()=>$('modal').close();
function redraw(){V.draw(d,sel)}
function flags(){
 if(!d.support||!d.members.length)return 'Add a support and a connecting member.';
 if(!d.plates.length)return 'Add a plate to a connecting member.';
 if(d.members.length!==1||d.plates.length!==1||d.plates[0].type!=='End')return 'Draft only. The worker currently supports a single end plate and one member.';
 let m=d.members[0],p=d.plates[0];
 if(Object.keys(studio.rest).length)return 'Draft only. Custom lengths and restraints are outside the worker model.';
 if([m,d.support].some(outside))return 'Draft only. This worker requires depth and width 40–900 mm and thicknesses 4–40 mm.';
 if(m.family==='I'&&(m.h>p.h||m.b>p.w))return 'Draft only. The end plate must cover the incoming section depth and width for this worker.';
 if(p.weld&&p.weld.leg>m.tw)return 'Draft only. The fillet leg exceeds the incoming web thickness. Edit the weld or choose a different member.';
 if(p.weld&&p.weld.leg>p.t)return 'Draft only. The fillet leg exceeds the end plate thickness.';
 if(m.grade!==p.grade)return 'Draft only. Use matching member and plate grades for this worker.';if(m.alpha||m.beta||m.roll||m.y||m.z||p.y||p.z)return 'Draft only. The worker requires a centred, square connection.';
 if(p.bolts&&(p.bolts.grade!=='8.8'||p.bolts.rows>4))return 'Draft only. Screening supports grade 8.8 and 2 to 4 rows.';if(!p.weld||p.weld.sides!=='Both'||!p.bolts||p.bolts.cols!==2||p.bolts.y||p.bolts.z)return 'Use a centred two-column bolt group and a paired web weld.';
 if(m.offset<0||m.offset>500||p.w<80||p.w>250||p.h<90||p.h>280||p.t<6||p.t>16)return 'Draft only. The worker requires an 80–250 × 90–280 × 6–16 mm end plate and 0–500 mm offset.';
 if([m,d.support,p].some(o=>![235,275,355].includes(o.grade)))return 'Draft only. The worker supports S235, S275 and S355.';
 if(p.weld.leg<3||p.weld.leg>8||p.weld.length<32||p.weld.length>260||p.bolts.pitch<20||p.bolts.pitch>180||p.bolts.gauge<40||p.bolts.gauge>180||p.bolts.hole<13||p.bolts.hole>26)return 'Draft only. Bolt or weld dimensions are outside worker limits.';
 if(d.cases.some(c=>Object.values(c.points).some(v=>v.some((x,i)=>x===null||Math.abs(x)>(i<3?1000:100)))))return 'Check action limits of ±1000 kN and ±100 kNm.';
 if(!d.cases.length||d.cases.some(l=>!Object.values(l.points).some(a=>a.some(Boolean))))return 'Enter a nonzero load for every case.';
 return ''
}
function update(){if(job&&['queued','running'].includes(job.status)&&token)api('/jobs/'+job.id+'/cancel',{}).catch(()=>msg('Previous job detached. Cancellation could not be confirmed.'));rev++;dirty=true;job=null;study=null;clearTimeout(timer);reqno++;$('changed').textContent='Edited';$('refs').value='';msg(flags()||'Unverified · Run checks to validate geometry and loads');$('info').textContent=flags()||'Worker validation required. No active results.';redraw()}

const outside=a=>a.b<40||a.h<40||a.b>900||a.h>900||a.tw<4||a.tw>40||a.tf<4||a.tf>40;
const defaults=()=>({rest:{},names:{},prepared:'',checked:'',notes:'',include:[true,true,true,true],arrange:'End'});
let studio=defaults(),page=1,active=0,plateID='',memberID='S',mode='auto';
const pages=['model','actions','geometry','analysis','report','studies'],titles=['Connection workspace','Load cases & auto design','Connection detail editor','Quick analysis','Report settings','Study results'],kickers=['mm  /  kN','02 / LOADS','03 / GEOMETRY','ELASTIC HAND MODEL','05 / REPORT','RESEARCH RECORD'];
const line=(s,n='')=>'<div class="line">'+s+'<i></i><small>'+n+'</small></div>',row=x=>'<div class="row">'+x+'</div>',uiField=(s,x)=>'<label>'+s+x+'</label>',select=(id,vs,val)=>'<select id="'+id+'">'+options(vs,val)+'</select>',note=()=>band(esc(flags()||'The laptop worker must validate the joint. No design approval.'),!!flags());
const cols=(headers,rows,empty='')=>'<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'+(!rows.length&&empty?'<p>'+empty+'</p>':'')+'</div>';
const grades=[235,275,355,420,460],types=[['End','End Plate'],['Fin','Fin Plate'],['Stiffener','Stiffener']],num=i=>String(i+1).padStart(2,'0');
const mid=id=>'M'+(1+d.members.findIndex(m=>m.id===id)),pname=p=>'P'+(1+d.plates.indexOf(p))+'_'+p.type.toLowerCase()+'_'+mid(p.member).toLowerCase()+'_S';
const make=(id,type)=>Object.assign(part(id,type),type==='End'?{h:220}:{});
function go(n){
 Sections.ready();if(page===2&&n!==2&&d.cases.some(c=>Object.values(c.points).some(v=>v.includes(null))))throw Error('Correct the action before leaving Loads.');page=n;sel=n===1?memberID:n===3?plateID:n===4?'results':'page'+n;
 render();$('inspect').scrollTop=0;$(pages[n-1]).scrollIntoView({inline:'nearest',block:'nearest'});
 if(innerWidth<=780)window.scrollTo(0,0)
}
function pick(k){
 if(Sections.pending()||document.querySelector('#inspect :invalid'))return msg('Resolve the pending edit first.');
 if(k==='results'){go(4);return}
 if(k==='S'||k.startsWith('M')){memberID=k;go(1);return}
 const p=d.plates.find(x=>k.endsWith(x.id));if(p){plateID=p.id;go(3);if(k!==p.id)partEditor(k[0],p)}
}
function edit(k){update();pick(k)}
function render(){
 for(let key of ['refs','session'])$('parking').append($(key));
 document.body.dataset.page=page;
 pages.forEach((id,i)=>{$(id).classList.toggle('on',i===page-1);$(id).setAttribute('aria-current',i===page-1?'step':'false')});
 $('head').textContent=titles[page-1];$('kicker').textContent=kickers[page-1];
 $('right').textContent=page===5?'Calculation report':page===4?'Connection results viewer':'Joint geometry';
 $('hint').textContent=page===5?'PRINT PREVIEW':'3D   /   drag to rotate';
 $('boundary').textContent=supportInfo();
 $('tools').innerHTML='';$('foot').innerHTML='';$('preview').hidden=page!==5;$('preview').innerHTML='';
 $('inspect').innerHTML='';active=Math.min(active,Math.max(0,d.cases.length-1));
 [setup,inputs,details,results,report,studies][page-1]();redraw()
}
function inspect(){render()}
function supportInfo(){let b=studio.rest.S;return !d.support?'No support':b?'Column: bottom/top '+b.bottom+'/'+b.top+' mm; '+b.base+' / '+b.head+' · draft only':'Column: bottom/top 700/700 mm; Fixed / Fixed · preview'}
function titleForm(){return uiField('Project title','<input id="title" required maxlength="60" value="'+esc(d.title)+'">')}
function bindTitle(){$('title').oninput=e=>{if(e.target.value.trim()&&d.title!==e.target.value){d.title=e.target.value;update();if(page===4||page===5||page===6)render()}};$('title').onchange=e=>{e.target.value=d.title}}
function setup(){
 let m=d.members.find(a=>a.id===memberID),o=m||d.support;sel=memberID=m?m.id:'S';
 function tile(x,k,name){return '<button class="tile '+(sel===k?'selected':'')+'" data-member="'+k+'"><span>'+(k==='S'?'S':mid(k))+'</span><span>'+name+'<small>'+esc(Sections.labels(x))+(outside(x)?' · draft only':'')+'</small></span><small>'+(sel===k?'Editing':'Edit  ›')+'</small></button>'}
 let b=studio.rest[sel],r=m?{length:500,end:'Free'}:{bottom:700,top:700,base:'Fixed',head:'Fixed'};
 $('inspect').innerHTML='<h1>Joint setup</h1>'+line('Members',d.members.length+' of 3 connecting members')+
 (d.support?tile(d.support,'S','Supporting member'):'')+d.members.map((x,i)=>tile(x,x.id,'Connecting member '+(i+1))).join('')+
 row((d.support?'':btn('support','+ Supporting member'))+btn('member','+ Add member'))+
 (o?line(m?'Connecting member '+mid(m.id):'Supporting member')+Sections.panel(o)+
 uiField('Steel grade',select('grade',grades,o.grade))+
 (!Sections.isCatalogue(o)?custom(o,m):'')+
 '<label class="tick"><input type="checkbox" id="rest" '+(b?'checked':'')+'>Specify length and boundary conditions</label>'+
 (b?'<div class="pair">'+Object.keys(b).map(k=>uiField(({bottom:'Bottom · mm',top:'Top · mm',base:'Bottom end',head:'Top end',length:'Length · mm',end:'Far end'})[k],typeof b[k]==='number'?'<input id="bc'+k+'" type="number" min="50" max="6000" required value="'+b[k]+'">':select('bc'+k,['Free','Pinned','Fixed'],b[k]))).join('')+'</div>':'')+
 '<p>'+(m?(b?'Custom member restraints · draft only':'Assumed member length 500 mm · free far end. The worker uses the joint actions.'):supportInfo())+'</p>'+
 row(btn('place',m?'Position, rotation and material…':'Material, face and support geometry…')+btn('props','Section properties…')+btn('remove','Remove')):'')+
 line('Connection arrangement')+uiField('One per member',select('arrange',types,studio.arrange))+row(btn('missing','Create missing plates','primary')+btn('stiff','Stiffeners & plate details'))+
 '<p>' + esc(flags()||'The preliminary check takes no credit for far-end restraint or stiffener load sharing. The governing response depends on the joint and loading.')+'</p>';
 $('foot').innerHTML=btn('next','Enter loads  →','primary')+btn('examples','Section examples…')+btn('project','Project & materials…');
 document.querySelectorAll('[data-member]').forEach(el=>el.onclick=()=>pick(el.dataset.member));
 if(!d.support)act('support',()=>insert('S'));act('member',()=>insert('M'));$('member').disabled=d.members.length>=3;
 if(o){
  Sections.bind(o);$('inspect').append($('properties'));
  act('props',()=>{let p=$('properties');p.open=!p.open;if(p.open)p.scrollIntoView({block:'nearest'})});
  $('grade').onchange=e=>{o.grade=Number(e.target.value);edit(sel)};
  $('rest').onchange=e=>{if(e.target.checked)studio.rest[sel]=r;else delete studio.rest[sel];edit(sel)};
  if(b)for(let k in b)$('bc'+k).oninput=e=>{if(!e.target.validity.valid)return;b[k]=typeof b[k]==='number'?+e.target.value:e.target.value;update();$('boundary').textContent=supportInfo()};
  act('place',()=>partEditor(m?'M':'S',o));act('remove',()=>{
   if(!confirm(m?'Remove this member and all attached components and load points?':'Remove supporting member?'))return;
   delete studio.rest[sel];if(m){d.members=d.members.filter(v=>v!==m);d.plates=d.plates.filter(x=>x.member!==sel);d.cases.forEach(c=>delete c.points[m.id])}else d.support=null;
   edit(d.support?'S':d.members[0]?.id||'S')
  });
  if(!Sections.isCatalogue(o))bindCustom(o);
 }
 $('arrange').onchange=e=>{studio.arrange=e.target.value;dirty=true;msg('Applies to new plates only. Edit existing plates on 03.')};
 act('missing',()=>{let missing=d.members.filter(m=>!d.plates.some(p=>p.member===m.id&&p.type!=='Stiffener'));if(!missing.length||d.plates.length+missing.length>8)return msg('No missing member plates or no free plate slots.');for(let m of missing)d.plates.push(make(m.id,studio.arrange));update();render();msg('Plates added. Assign bolts and welds on 03.')});
 act('stiff',()=>go(3));act('next',()=>go(2));act('project',projectPanel);act('examples',examples)
}
function custom(o,m){
 return '<div class="pair">'+(m?uiField('Section type',select('family',[['I','I / H'],['Flat','Flat bar']],o.family)):'')+['h','b','tw','tf'].filter(k=>o.family!=='Flat'||['h','tw'].includes(k)).map(k=>uiField(({h:'Depth h',b:'Width b',tw:o.family==='Flat'?'Width t':'Web tw',tf:'Flange tf'})[k],'<input data-prop="'+k+'" type="number" min="1" max="1500" required step=".001" value="'+o[k]+'">')).join('')+'</div>'
}
function bindCustom(o){
 if($('family'))$('family').onchange=e=>{o.family=e.target.value;edit(sel)};
 document.querySelectorAll('#inspect [data-prop]').forEach(el=>el.oninput=()=>{if(el.validity.valid)o[el.dataset.prop]=+el.value;update();if(!el.validity.valid)msg('Correct the highlighted dimension before continuing.')})
}
function projectPanel(){
 dlg('Project & materials',titleForm()+line('Steel grades · MPa')+[d.support,...d.members].filter(Boolean).map(x=>'<p>'+esc(Sections.labels(x))+' · S'+x.grade+'</p>').join('')+band('Change material on 01 or 03. Member and plate grades must match for the current worker.')+btn('done','Done','primary'));bindTitle();act('done',close)
}
function examples(){
 dlg('Section examples',band('Replace this draft with a catalogue example. Only the first is configured for the basic worker.')+btn('reset','UC 254 × 254 × 73 · UB 203 × 102 × 23')+' '+btn('multiple','Two connecting members'));
 for(let id of ['reset','multiple'])act(id,()=>{if(dirty&&!confirm('Replace the current connection?'))return;d=starter();studio=defaults();close();edit('S');if(id==='multiple')insert('M')})
}
function insert(k){
 if(k==='S'&&!d.support){d.support=Sections.initial(support(),true);edit('S')}
 else if(k==='M'&&d.members.length<3){let m=Sections.initial(member(),false);m.z=d.members.length*175;d.members.push(m);d.cases.forEach(c=>c.points[m.id]=zero());edit(m.id)}
}

function caseName(c,i){return studio.names[c.id]||('Load case '+(i+1))}
function inputs(){
 const empty=!d.members.length?'Add a connecting member on 01 to create load points.':'Add a case to enter signed actions.';
 $('inspect').innerHTML=line('Load cases','Click a point to edit · kN / kNm')+
 '<div class="loads">'+(d.cases.map((c,i)=>'<div class="load" data-case="'+i+'"><button class="loadname" id="case'+i+'">Load case '+(i+1)+' &nbsp; · &nbsp; '+esc(studio.names[c.id]||c.kind)+'</button>'+
 cols(['Point','Type',...axes],d.members.map((m,j)=>'<tr><td>Point '+(j+1)+'</td><td>'+(j?c.kind:'<select aria-label="L'+(i+1)+' state">'+options(['ULS','SLS'],c.kind)+'</select>')+'</td>'+c.points[m.id].map((x,k)=>'<td><input aria-label="L'+(i+1)+' M'+(j+1)+' '+axes[k]+'" type="number" required step="0.001" max="'+(k<3?1000:100)+'" min="-'+(k<3?1000:100)+'" value="'+x+'"></td>').join('')+'</tr>'),empty)+'</div>').join('')||band(empty))+'</div>'+
 row(btn('addload','+ Add load')+btn('delcase','Delete load')+'<span>All active points act together.</span>')+line('Auto design')+
 row('<button disabled>Auto design</button>Component target <input class="short" value="70" aria-label="Component target" disabled> % <small>Desktop only</small>')+
 band('Use signed worker axes +X out from support, +Y across, +Z up. Enter independent elastic SLS explicitly. Submit all cases together on 04. No automatic sizing.');
 $('foot').innerHTML=btn('next','Next · Details →','primary');act('next',()=>go(3));
 function choose(i){active=i;document.querySelectorAll('.load').forEach((x,j)=>x.classList.toggle('current',i===j))}
 choose(active);
 d.cases.forEach((c,i)=>{
  let block=$('case'+i).parentElement;block.onfocusin=()=>choose(i);
  act('case'+i,()=>{choose(i);dlg('Load case '+(i+1),uiField('Name','<input id="caseName" maxlength="60" value="'+esc(studio.names[c.id]||'')+'">')+btn('rename','Apply changes','primary'));act('rename',()=>{studio.names[c.id]=$('caseName').value.trim();dirty=true;close();render()})});
  if(!d.members.length)return;
  block.querySelector('select').onchange=e=>{c.kind=e.target.value;update();render()};
  block.querySelectorAll('input').forEach((v,k)=>v.oninput=()=>{
   let m=d.members[Math.floor(k/6)];c.points[m.id][k%6]=v.validity.valid?Number(v.value):null;update();if(!v.validity.valid)msg('Invalid action. Correct the value before continuing.')
  })
 });
 $('addload').disabled=!d.members.length||d.cases.length>=3;
 $('delcase').disabled=!d.cases.length;
 act('addload',()=>{active=d.cases.length;d.cases.push(load(d.members));update();render();$('case'+active).parentElement.querySelector('input').focus()});
 act('delcase',()=>{if(!confirm('Remove load case '+(active+1)+'?'))return;delete studio.names[d.cases[active].id];d.cases.splice(active,1);update();render()})
}
function details(){
 const ps=d.plates,fast=ps.filter(p=>p.bolts),p=ps.find(x=>x.id===plateID)||ps[0];
 sel=plateID=p?.id||'';
 let complete=job?.status==='complete',r=complete?job.cases[active]:null;
 $('inspect').innerHTML='<div class="detail">'+line('Plates',ps.length+(ps.length===1?' plate component':' plate components'))+
 cols(['No. / component','t mm','fy MPa','Width','Height','Weld leg / mm'],ps.map((x,i)=>'<tr class="'+(x===p?'chosen':'')+'"><td><button data-p="'+i+'">'+num(i)+' &nbsp;'+pname(x)+'</button></td><td>'+x.t+'</td><td>'+x.grade+'</td><td>'+x.w+'</td><td>'+x.h+'</td><td><button data-w="'+i+'">'+(x.weld?x.weld.leg:'+ Weld')+'</button></td></tr>'),'No plates. Choose a member and add a plate.')+
 row(btn('addplate','+ Add plate')+select('type',types,studio.arrange)+select('owner',d.members.map(m=>[m.id,mid(m.id)]),p?.member||memberID)+btn('delplate','Delete pair / plate'))+
 line('Bolts & anchors',fast.reduce((n,x)=>n+x.bolts.cols*x.bolts.rows,0)+' fasteners')+
 cols(['Group / connection','Ø mm','Qty','Type','Hole mm','Class'],fast.map((x,i)=>'<tr><td><button data-b="'+i+'">Bolts_S_P'+(ps.indexOf(x)+1)+' · '+pname(x)+'</button></td><td>'+x.bolts.d+'</td><td>'+x.bolts.rows*x.bolts.cols+'</td><td>Bolt</td><td>'+x.bolts.hole+'</td><td>'+x.bolts.grade+'</td></tr>'),'Select a plate to attach a bolt group.')+
 row(btn('bolts','Add / modify bolts','primary')+btn('delbolts','Delete arrangement')+btn('weld',p?.weld?'Edit weld':'+ Weld'))+
 '<div class="governing">'+line('Governing components',r?'L'+(active+1)+' · raw':'')+
 '<p>Plate / yield &nbsp; '+(r?fmt(r.fe[4]):'—')+'</p><p>Bolt ratio &nbsp; '+(r?fmt(r.fe[2]):'—')+'</p><small>'+esc(flags()||'Utilisation and governing actions require qualified design checks.')+'</small></div></div>';
 $('foot').innerHTML='Click components to edit.'+btn('next','Next · Results →','primary');
 $('tools').innerHTML=btn('plate','Plate')+btn('group','Bolt group')+select('component',ps.map(x=>[x.id,pname(x)]),plateID)+btn('expand','Expand / edit ↗︎');
 $('component').setAttribute('aria-label','Selected plate');$('owner').setAttribute('aria-label','Owner');$('type').setAttribute('aria-label','New plate type');
 $('component').onchange=e=>{plateID=e.target.value;render()};
 $('addplate').disabled=!d.members.length||ps.length>=8;
 act('addplate',()=>{let x=make($('owner').value,$('type').value);ps.push(x);edit(x.id)});
 for(let id of ['plate','group','component','expand','bolts','delplate','weld'])$(id).disabled=!p;
 $('delbolts').disabled=!p?.bolts;
 act('delplate',()=>{if(confirm('Remove this plate and its attachments?')){ps.splice(ps.indexOf(p),1);update();render()}});
 act('delbolts',()=>{if(confirm('Remove the selected bolt group?')){p.bolts=null;update();render()}});
 for(let id of ['plate','expand','bolts','group','weld'])act(id,()=>partEditor(({bolts:'B',group:'B',weld:'W'})[id]||'P',p));
 for(let k of ['p','b','w'])document.querySelectorAll('[data-'+k+']').forEach(el=>el.onclick=()=>{const x=(k==='b'?fast:ps)[el.dataset[k]];plateID=x.id;render();partEditor(k.toUpperCase(),x)});
 act('next',()=>go(4))
}
function partEditor(kind,o){
 const q=structuredClone(kind==='B'?o.bolts||group():kind==='W'?o.weld||pair():o);
 const fld=(k,title,values=null,min=1,max=1500)=>uiField(title,values?'<select data-prop="'+k+'">'+options(values,q[k])+'</select>':'<input data-prop="'+k+'" type="number" required step=".001" min="'+min+'" max="'+max+'" value="'+q[k]+'">');
 const grade=()=>fld('grade','Grade preset',grades),pos=(k,t)=>fld(k,t,null,-500,500);
 let title=({M:'Connecting member '+mid(o.id),S:'Supporting member',P:'Plate geometry',B:'Bolt group',W:'Web weld'})[kind],content;
 if(kind==='M'||kind==='S')content=line(kind==='M'?'Member '+mid(o.id):'Supporting member')+uiField('Material','<select disabled><option>Steel</option></select>')+grade()+
 '<p>'+esc(Sections.labels(o))+' · h '+o.h+' · b '+o.b+' · tw '+o.tw+' · tf '+o.tf+' mm</p>'+
 (kind==='M'?fld('roll','Rotation about member',[0,90,-90,180])+fld('alpha','α vertical °',null,-75,75)+fld('beta','β horizontal °',null,-75,75)+line('Section centre / load point')+pos('y','Across Y · mm')+pos('z','Vertical Z · mm')+pos('offset','X · load offset mm')+band('Position follows this member in every case. Worker axes are X out, Y across and Z up. Offset sets the load point, not a gap.'):fld('face','Bearing face',['Flange','Web'])+band('The worker represents the local support face. It does not check a complete column.'));
 if(kind==='P')content=line(pname(o))+fld('type','Plate type',types)+fld('member','Owner',d.members.map(m=>[m.id,mid(m.id)]))+grade()+line('Dimensions · mm')+fld('w','Width')+fld('h','Height')+fld('t','Thickness')+pos('y','Across Y')+pos('z','Vertical Z')+band('Edit the bolt arrangement and weld separately. Fin plates and stiffeners are for drafting only.');
 if(kind==='B')content=line('Connection / existing arrangement')+'<p>'+pname(o)+' · '+(o.bolts?o.bolts.rows*o.bolts.cols:0)+' existing fasteners</p>'+line('Bolt properties')+fld('d','Diameter d',[12,16,20,24])+fld('grade','Property class',['8.8','10.9'])+uiField('Fastener type','<select disabled><option>Bolt</option></select>')+fld('hole','Hole diameter d₀')+fld('rows','Bolts / column',[2,3,4,5,6,7,8])+fld('cols','Columns / symmetric',[1,2,3,4])+fld('pitch','Bolt spacing · vertical')+fld('gauge','Bolt spacing · across')+pos('y','Across offset')+pos('z','Height offset')+band('Dimensions in mm. Edge distances and clearance require worker checks. Anchors are unavailable.');
 if(kind==='W')content=line(pname(o))+fld('leg','Equal leg · mm')+fld('length','Weld length · mm')+fld('sides','Web sides',['Both','Left','Right'])+band('Enter fillet leg, not throat. Only paired web welds run on the worker. No flange or all-round weld assumed.');
 dlg(title,'<div class="editor"><div>'+content+'</div><div id="localView"></div></div>'+row((kind==='W'&&o.weld?btn('delweld','Remove weld'):'')+'<i></i>'+btn('cancel','Cancel')+btn('apply',kind==='B'?'Apply bolt arrangement':'Apply changes','primary')));
 function draw(){
  let mem=kind==='M'||kind==='S',p=kind==='P'||mem?q:o,b=kind==='B'?q:mem?null:o.bolts;
  const w=mem?p.b:p.w,h=p.h,r=Math.max(w,h,40)*.18;
  let outline=mem&&p.family!=='Flat'?[-1,1].map(a=>'<rect x="'+(-w/2)+'" y="'+(a<0?-h/2:h/2-p.tf)+'" width="'+w+'" height="'+p.tf+'"/>').join('')+'<rect x="'+(-p.tw/2)+'" y="'+(-h/2+p.tf)+'" width="'+p.tw+'" height="'+Math.max(0,h-2*p.tf)+'"/>':'<rect x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'"/>';
  let holes='';if(b)for(let i=0;i<b.rows;i++)for(let j=0;j<b.cols;j++)holes+='<circle cx="'+((j-(b.cols-1)/2)*b.gauge+b.y)+'" cy="'+((i-(b.rows-1)/2)*b.pitch-b.z)+'" r="'+b.hole/2+'" fill="white" stroke="#bc8332"/>';
  $('localView').innerHTML='<svg viewBox="'+[-w/2-r,-h/2-r,w+2*r,h+2*r].join(' ')+'"><g fill="#dbe8f0" stroke="#5a88a6" stroke-width="'+r/55+'">'+outline+holes+'</g><g text-anchor="middle" fill="#183851" font-size="'+r/4+'"><text y="'+(-h/2-r/3)+'">'+w+' mm</text><text transform="translate('+(w/2+r/2)+' 0)rotate(-90)">'+h+' mm</text></g></svg><p>'+esc(mem?Sections.labels(o):pname(o))+' · section view</p>'+(kind==='W'?'<svg viewBox="0 0 250 60"><path d="M30 50H220M120 50V6H130V50" stroke="#395675" fill="#e2edf3"/><path d="'+(q.sides==='Left'||q.sides==='Both'?'M120 50v-24l-24 24z':'')+(q.sides==='Right'||q.sides==='Both'?'M130 50v-24l24 24z':'')+'" fill="#de9b46"/><text x="155" y="25" font-size="10">'+q.leg+' mm leg</text></svg>':'')
 }
 draw();
 const nodes=[...$('content').querySelectorAll('[data-prop]')];
 for(let el of nodes)el.oninput=()=>{
  if(!el.validity.valid)return;let k=el.dataset.prop;q[k]=typeof q[k]==='number'?+el.value:el.value;
  if(k==='d'){q.hole=({12:13,16:18,20:22,24:26})[q.d];nodes.find(a=>a.dataset.prop==='hole').value=q.hole}
  draw()
 };
 act('cancel',close);if($('delweld'))act('delweld',()=>{o.weld=null;close();update();render()});
 act('apply',()=>{
  for(let el of nodes)if(!el.reportValidity())return;
  if(kind==='B')o.bolts=q;else if(kind==='W')o.weld=q;else Object.assign(o,q);
  close();update();render()
 })
}

function verdict(r,hand=true){
 return cols(['Component / quantity','Raw','Hand','+5%'],r.fe.map((x,k)=>'<tr><td>'+labels[k]+(k===r.governing?' · governing':'')+'</td><td>'+fmt(x)+'</td><td>'+(hand&&r.hand&&k<3?fmt(r.hand[k]):'—')+'</td><td>'+fmt(r.estimate[k])+'</td></tr>'))+band((!r.within||r.adjustedOver?'Limit exceeded. ':'')+'Refinement needed. Provisional 5% applies only to listed numerical demands. Raw hand checks and contours are unchanged.',true)
}
function results(){
 let j=job,r=j?.status==='complete'?j.cases[active]:null;
 let body=uiField('Analysis',select('method',[['auto','Quick screen'],['FEM','Finite elements'],['Meshfree','Meshfree']],mode))+
 '<h2>'+(mode==='auto'?'Preliminary stress screen':'Optional 6 mm comparison')+'</h2><p>Full entered actions at each joint. No credit for restraint or reinforcement load sharing.</p>'+
 uiField('Load case',select('case',d.cases.map((c,i)=>[i,(i+1)+' · '+c.kind+' · '+caseName(c,i)]),active))+
 row(btn('go',mode==='auto'?'Run quick screen':'Run '+mode,'primary')+btn('moreFE','FEM / Meshfree…'))+
 line('Stress comparison','kN · MPa · ratios')+
 (r?'<p>Displayed result · '+(j.mode==='auto'?'Hand + FEM 5 mm':esc(j.mode)+' 6 mm')+' · L'+(active+1)+'</p>'+verdict(r):
 cols(['Component / quantity','Raw','Hand','+5%'],[],esc(flags()||'No results for this draft. Open a local receipt or request an operator slot.')))+
 '<p>Use the worker PDF for the original calculations, applied loads and contours. No estimate qualifies as convergence.</p>'+
 row(btn('forces','View bolt forces and component checks')+btn('openReport','Report →'))+
 band('The browser edits inputs and reads receipts. A laptop worker is required for calculations. Remote slots are currently disabled.')+
 row(btn('local','Local FEM settings…')+btn('packet','Solver JSON')+'<span id="visitor"></span>');
  if(!job)body+=note();
 else{
  let j=job;
  $('info').textContent=j.status==='complete'?'Result for this exact draft. Any edit invalidates it.':'Current job · '+j.status;body+=meta('Current packet')+band(esc(j.status)+' · '+esc(j.mode==='auto'?'Hand + FEM 5 mm':j.mode+' 6 mm')+(j.stage&&j.stage!==j.status?' · '+esc(j.stage):''));
  if(j.status==='complete'){
   body+='<div class="small">'+fmt(j.elapsed)+' seconds · '+fmt(j.peak/1048576)+' MiB</div>'+btn('pdf','Download A4 PDF','primary');
   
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
 $('inspect').innerHTML=body+band('Research only. No plastic redistribution, inverse SLS search, full assembly verification or engineering acceptance.');

 $('visitor').append($('session'));
 $('method').onchange=e=>{mode=e.target.value;render()};
 $('case').onchange=e=>{active=Number(e.target.value);render()};
 act('go',()=>run(mode));act('moreFE',fePanel);act('local',fePanel);act('packet',packet);act('openReport',()=>go(5));
 act('forces',()=>dlg('Bolt forces and component checks',r?verdict(r):note()));
  if($('lookup'))act('lookup',async()=>{
  valid();checkDraft(d);if(flags())throw Error(flags());
  let id=$('recover').value.trim(),seq=reqno;
  if(job&&['queued','running'].includes(job.status)&&job.id!==id)throw Error('Finish your current job first.');
  const j=await receipt(id,false);if(seq!==reqno)return;
  reqno++;clearTimeout(timer);study=null;job=j;pick('results');msg('Report verified for this draft.')
 });
 act('importProof',localImport);for(let [id,mode] of [['basic','auto'],['fem','FEM'],['mf','Meshfree']])if($(id))act(id,()=>run(mode));
 if($('stop'))act('stop',async()=>{let j=job.id;let out=await api('/jobs/'+j+'/cancel',{});if(job?.id===j){job=out;inspect()}});
 if($('pdf'))act('pdf',downloadReport)
}
const downloadReport=async()=>{let j=job.id,doc=job.local||await api('/jobs/'+j+'/report',null,true);if(job?.id===j&&!job.local&&await sha256(await doc.arrayBuffer())!==job.checksum)throw Error('Report integrity mismatch');if(job?.id===j)download('SteelCon-'+j+'.pdf',doc,'application/pdf')}
function fePanel(){
 dlg('FEM / Meshfree',line('Calculation stage')+uiField('Analysis',select('feChoice',[['auto','Quick screen · Hand + FEM 5 mm'],['FEM','FEM · 6 mm comparison'],['Meshfree','Meshfree · 6 mm comparison']],mode))+
 band('Each option requires the private laptop worker. All complete load cases are included. These are fixed screening grades, without a refinement verdict. The time limit is 300 s. No operator slots are enabled.')+note()+
 row(btn('toResults','Results →')+btn('input','Solver JSON')+btn('compute','Run selected','primary')));
 $('feChoice').onchange=e=>mode=e.target.value;act('input',packet);act('toResults',()=>{close();go(4)});act('compute',()=>{close();go(4);return run(mode)})
}
function report(){
 const labels=['Member & material definition','Load cases & application points','Plates, bolts & welds','Dimensioned connection drawings'];
 $('inspect').innerHTML=line('Report information')+['prepared','checked'].map((k,i)=>uiField(i?'Checked by':'Prepared by','<input id="'+k+'" maxlength="70" value="'+esc(studio[k])+'">')).join('')+
 line('Include in report')+labels.map((s,i)=>'<label class="tick"><input id="inc'+i+'" type="checkbox" '+(studio.include[i]?'checked':'')+'>'+s+'</label>').join('')+
 line('Engineer’s notes')+'<textarea id="notes" maxlength="1500" aria-label="Engineer’s notes">'+esc(studio.notes)+'</textarea>'+
 band('NOT VERIFIED status is always included. Print the input record here. Worker calculations and contours stay in the original PDF.',true)+
 btn('refresh','Refresh preview')+row(btn('print','Export printable report','primary'))+(job?.status==='complete'?btn('pdf','Download A4 PDF'):btn('toResults','Open results on 04 →'));
 for(let key of ['prepared','checked','notes'])$(key).oninput=e=>{studio[key]=e.target.value;dirty=true;preview()};
 labels.forEach((_,i)=>$('inc'+i).onchange=e=>{studio.include[i]=e.target.checked;dirty=true;preview()});
 act('refresh',preview);act('print',()=>{preview();window.print()});if($('pdf'))act('pdf',downloadReport);else act('toResults',()=>go(4));preview()
}
function preview(){
 const [ms,loads,parts,draw]=studio.include;
 const entry=(k,v)=>'<p><b>'+k+'</b> &nbsp; '+v+'</p>',j=job?.status==='complete'?job:null;
 $('preview').innerHTML='<article><div class="paperhead">SteelCon<i></i><small>CALCULATION RECORD<br>'+new Date().toISOString().slice(0,10)+'</small></div><h2>'+esc(d.title)+'</h2><p>Connection Studio · '+(j?'Worker receipt summary':'Input record only')+'</p>'+
 band('STATUS: NOT VERIFIED · Full joint verification outstanding',true)+
 '<div class="pair">'+entry('Prepared by',esc(studio.prepared)||'—')+entry('Checked by',esc(studio.checked)||'—')+'</div>'+
 (ms?line('01 / Design basis & members')+entry('Standard','Eurocode &nbsp; · &nbsp; kN / mm / kNm / MPa')+[d.support,...d.members].filter(Boolean).map(o=>entry(o.id?mid(o.id):'Supporting',esc(Sections.labels(o))+' · S'+o.grade+' · h, b, tw, tf = '+[o.h,o.b,o.tw,o.tf].join(', ')+' mm · '+(o.face||('α, β, roll '+[o.alpha,o.beta,o.roll].join(', ')+'° · Y, Z, load offset '+[o.y,o.z,o.offset].join(', ')+' mm'))+(studio.rest[o.id||'S']?' · draft only '+esc(JSON.stringify(studio.rest[o.id||'S'])):''))).join(''):'')+
 (loads?line('02 / Applied loads')+d.cases.map((c,i)=>d.members.map((m,k)=>entry(num(i)+'.'+(k+1)+' &nbsp; '+esc(caseName(c,i))+' · '+c.kind,mid(m.id)+' &nbsp; '+axes.map((a,n)=>a+' '+c.points[m.id][n]+(n===2?' kN':n===5?' kNm':'')).join(' / '))).join('')).join('')+'<p>Worker axes X normal, Y across, Z vertical. No derived service actions.</p>':'')+
 (parts?line('03 / Connection components')+d.plates.map(p=>entry(pname(p),[p.w,p.h,p.t].join(' × ')+' mm · S'+p.grade+' · Y/Z '+p.y+'/'+p.z+' mm · '+(p.bolts?p.bolts.rows+' × '+p.bolts.cols+' M'+p.bolts.d+' '+p.bolts.grade+' Ø'+p.bolts.hole+' pitch/gauge '+p.bolts.pitch+'/'+p.bolts.gauge+' mm · Y/Z '+p.bolts.y+'/'+p.bolts.z:'No bolts')+' · '+(p.weld?'Weld leg '+p.weld.leg+' × '+p.weld.length+' mm · '+p.weld.sides:'No weld'))).join(''):'')+
 (draw?line('Connection drawings','Plate elevations · mm')+d.plates.map(p=>'<figure>'+plateDrawing(p)+'<figcaption>'+pname(p)+'</figcaption></figure>').join(''):'')+
 (j?line('04 / Worker receipt')+entry(esc(j.mode),esc(j.id)+' · '+fmt(j.elapsed)+' seconds · '+esc(j.stage))+
 j.cases.map((r,i)=>'<h3>L'+(i+1)+' · '+d.cases[i].kind+'</h3>'+verdict(r)).join(''):'')+
 (studio.notes?line('Engineer’s notes')+'<p class="notes">'+esc(studio.notes)+'</p>':'')+note()+'</article>'
}
function plateDrawing(p){
 let b=p.bolts,holes='',w=p.w,h=p.h,pad=Math.max(w,h)*.23;
 if(b)for(let i=0;i<b.rows;i++)for(let j=0;j<b.cols;j++)holes+='<circle fill="white" stroke="#476c86" r="'+b.hole/2+'" cx="'+(w/2+b.y+(j-(b.cols-1)/2)*b.gauge)+'" cy="'+(h/2-b.z+(i-(b.rows-1)/2)*b.pitch)+'"/>';
 return '<svg viewBox="'+[-pad,-pad,w+2*pad,h+2*pad].join(' ')+'"><rect width="'+w+'" height="'+h+'" fill="#e5edf2" stroke="#476c86"/>'+holes+'<g font-size="'+pad/3+'" text-anchor="middle"><text x="'+w/2+'" y="'+(-pad/3)+'">'+w+'</text><text transform="translate('+(-pad/3)+' '+h/2+')rotate(-90)">'+h+'</text></g></svg>'
}
function studies(){
 let body='<h1>Accuracy and convergence</h1><p>Archived measurements apply to the named fixture and quantity. Mesh agreement and physical model sensitivity are assessed separately.</p>'+
 line('Choose a time limit')+cols(['Stage','Calculation','Result'],['<tr><td>Quick screen</td><td>Hand + 5 mm FEM</td><td>300 seconds maximum · screening only</td></tr>','<tr><td>5 minutes</td><td>FEM or Meshfree · 6 mm</td><td>Separate comparison runs · no refinement verdict</td></tr>','<tr><td>10 minutes / 30 minutes</td><td>Desktop only</td><td>Unavailable with the bounded web worker</td></tr>'])+
 line('Previous convergence study · historical reference')+'<details class="prior"><summary>Previous convergence study · desktop archive</summary><p>The original timed cases, mesh comparisons and local weld study remain in the private desktop archive. They are separate from the reference file below and from any new analysis.</p></details>'+line('Steel plate stress · matched refinement pairs')+'<div id="library"></div>';
 if(study)body+='<h3>'+esc(study.id)+' · '+esc(study.title)+'</h3><p>'+esc(study.member)+' → '+esc(study.support)+' · Plate '+esc(study.geometry.join(' × '))+' mm · '+esc(study.bolts.length)+' M'+esc(study.diam)+'</p><p>ULS · kN, kNm &nbsp; '+esc(study.uls.join(', '))+'</p>'+study.sls.map(l=>'<p>SLS · '+esc(l.origin)+' '+esc(l.q.join(', '))+'</p>').join('');
 body+=cols(['Fixture','Method','3.5 → 2.5 mm','Two transitions¹','Quantity','Value','Grade'],study?study.runs.map(r=>'<tr>'+[study.id,r.method,r.latest+' / '+r.total+' regional rows',r.both==null?'—':r.both+' / '+r.total,r.metric,r.demand+' '+r.unit,r.at+' mm'].map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>'):[],'Select a private reference study. No archived result is assigned to your editable connection.')+
 '<p>¹ The 3.5 → 2.5 mm comparison is the latest pair. The native two-transition count is diagnostic only. The 5% allowance cannot establish convergence. Assumed service inputs are diagnostic only.</p>'+
 line('New study · current draft · weld and steel bolts')+(job?.status==='complete'?job.cases.map((r,i)=>'<h3>L'+(i+1)+' · '+d.cases[i].kind+' · '+esc(job.mode)+'</h3>'+verdict(r)).join(''):band('No matching worker result. Use 04 Results to load verified files. Private study data stays separate.'))+btn('back','Results →');
 $('inspect').innerHTML=body;$('library').append($('refs'));act('back',()=>go(4))
}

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
 for(let a of [x.support,...x.members,...x.plates].filter(Boolean)){
  assert(grades.includes(a.grade)&&a.h>0);
  if('tw' in a)assert(a.tw>0&&a.tf>0&&a.b>0);
  if('w' in a)assert(a.w>0&&a.t>0);
  if(a.bolts)assert([12,16,20,24].includes(a.bolts.d)&&a.bolts.pitch>0&&a.bolts.gauge>0&&a.bolts.hole>0);
  if(a.weld)assert(a.weld.leg>0&&a.weld.length>0)
 }
 for(let c of x.cases){exact(c,'id kind points');id(c,'L');assert(['ULS','SLS'].includes(c.kind));if(x.members.length)exact(c.points,x.members.map(m=>m.id).join(' '));else assert(c.points&&typeof c.points==='object'&&!Array.isArray(c.points)&&!Object.keys(c.points).length);for(let a of Object.values(c.points))assert(Array.isArray(a)&&a.length===6&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000))}
 return x
}

function projectFile(){
 const p=Sections.project(d);
 if(JSON.stringify(studio)===JSON.stringify(defaults()))return p;
 return {schema:'SC-Studio-1',project:p,pages:studio}
}
function readProject(obj){
 if(obj?.schema!=='SC-Studio-1')return [Sections.read(obj),defaults()];
 const x=Sections.read(obj.project),y=obj.pages;
 const ensure=v=>{if(!v)throw Error('Invalid studio settings.')},keys=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).sort().join(',')===b.sort().join(','),str=(v,l)=>typeof v==='string'&&v.length<=l;
 ensure(keys(obj,['schema','project','pages'])&&keys(y,Object.keys(defaults()))&&str(y.notes,1500)&&str(y.prepared,70)&&str(y.checked,70)&&Array.isArray(y.include)&&y.include.length===4&&y.include.every(v=>typeof v==='boolean')&&types.some(([k])=>y.arrange===k));
 for(let key of ['names','rest'])ensure(y[key]&&typeof y[key]==='object'&&!Array.isArray(y[key]));
 for(let [id,name] of Object.entries(y.names))ensure(x.cases.some(c=>c.id===id)&&str(name,60));
 for(let [id,b] of Object.entries(y.rest)){
  ensure((id==='S'?x.support:x.members.some(m=>m.id===id))&&keys(b,id==='S'?['bottom','top','base','head']:['length','end']));
  for(let [key,v] of Object.entries(b))ensure(['end','base','head'].includes(key)?['Fixed','Free','Pinned'].includes(v):Number.isInteger(v)&&v>=50&&v<=6000)
 }
 return [x,y]
}
function packet(){
 valid();checkDraft(d);if(flags())throw Error(flags());
 download('SteelCon-draft.json',JSON.stringify(d,null,2));close();msg('Numeric worker input exported. Save separately to retain catalogue and page settings.')
}
document.addEventListener('click',e=>{if(Sections.pending()&&!e.target.closest('#selectors,#catalogue')&&!$('modal').open){e.preventDefault();e.stopImmediatePropagation();msg('Choose a size or cancel the section change.');return}let el=document.querySelector('#inspect input:invalid');if(el&&!el.contains(e.target)&&!$('modal').open){e.preventDefault();e.stopImmediatePropagation();el.reportValidity();msg('Correct the invalid dimension before continuing.')}},true);
pages.forEach((id,i)=>act(id,()=>go(i+1)));
act('close',close);act('advancedFE',fePanel);
act('open',()=>$('file').click());
$('file').onchange=async e=>{try{
 let f=e.target.files[0];if(!f)return;if(f.size>24000)throw Error('File exceeds 24 kB');
 let [x,y]=readProject(JSON.parse(await f.text()));if(dirty&&!confirm('Replace the current draft?'))return;
 d=x;studio=y;plateID='';active=0;mode='auto';update();dirty=false;$('changed').textContent='Opened';pick(d.support?'S':d.members[0]?.id||'S');msg(Sections.entries(d).length?'Saved section designations verified.':'Numeric draft opened as custom. No catalogue assumed.')
 }catch(e){msg(e.message)}finally{$('file').value=''}
};
act('save',()=>{valid();checkDraft(d);let data=JSON.stringify(projectFile(),null,2);if(new Blob([data]).size>24000)throw Error('Project exceeds 24 kB. Shorten notes before saving.');download('SteelCon-project.json',data);dirty=false;$('changed').textContent='Saved';msg('Project saved. Use Export V2 for the separate worker JSON option.')});
act('export',()=>{dlg('Export V2',band('Native desktop V2 export is unavailable in this browser. Use Save for an editable web project, or download the numeric SC-Builder-1 JSON for the separate Windows worker. These formats are different.')+note()+btn('exportPacket','Solver JSON','primary'));act('exportPacket',packet)});
act('advanced',()=>{
 dlg('Advanced workspace tools',titleForm()+row(btn('new','New')+btn('advProject','Project & materials…')+btn('advStudy','Study results'))+
 line('Private session')+'<div id="advAccount"></div>'+band('Draft locally without an account. Optional survey email only. Laptop compute requires an operator slot. Save files before leaving this tab.')+
 line('Local calculations')+row(btn('input','Solver JSON')+btn('proof','Open local results'))+note()+
 '<p>End plate · one centred member · two bolt columns · paired web weld · up to three independent load cases. Final eligibility is checked by the worker. Other arrangements are editable drafts.</p><a href="SECTION-SOURCES.txt" target="_blank" rel="noopener">Section sources, licences and units</a>');
 bindTitle();$('advAccount').append($('session'));act('input',packet);act('proof',()=>{close();go(4);localImport()});
 act('advProject',projectPanel);act('advStudy',()=>{close();go(6)});
 act('new',()=>{if(dirty&&!confirm('Discard changes and start a blank connection?'))return;close();d=starter(true);studio=defaults();active=0;mode='auto';plateID='';update();memberID='S';go(1);if(!Sections.unavailable.includes('UK'))insert('S')})
});
$('modal').addEventListener('close',()=>{if($('modal').open)return;if($('content').contains($('session'))){$('parking').append($('session'));if(page===4)render()}$('content').innerHTML=''});
const labels=['Bolt shear · kN','Bolt tension · kN','Bolt ratio','Plate VM · MPa','Plate / yield','Weld eq. · MPa','Weld / yield','Weld normal · MPa','Weld normal / limit','Shank VM · MPa','Shank ratio'];
const fmt=x=>Number(x.toPrecision(6)).toString();
function validCases(cases,mode){return !(!Array.isArray(cases)||cases.length!==d.cases.length||!cases.every(c=>c.coverage==='none'&&[2,4,6,8,10].includes(c.governing)&&typeof c.within==='boolean'&&typeof c.adjustedOver==='boolean'&&[c.fe,c.estimate].every(a=>Array.isArray(a)&&a.length===11&&a.every(Number.isFinite))&&(mode!=='auto'?c.hand===null:c.hand.length===3&&c.hand.every(Number.isFinite))))}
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
  if(r!==reqno)return;job={id:j.id,hash:j.hash,mode,status:'complete',stage:'Local files · integrity checked, source unverified',cases:res.cases,peak:t.peak,elapsed:t.elapsed,local:pdf};pick('results');msg('Local report loaded. No remote transfer.')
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
 }else{study=x===''?null:library[Number(x)];render()}};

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
 const k=token;close();clearSession();sessionAPI('delete',{idToken:k}).catch(()=>{});msg('Session ended. Local draft still open.')
});
let submitting=false;
async function run(mode){
 valid();checkDraft(d);if(flags())return dlg('Review connection',band(esc(flags()),true)+'<p>You can still save the editable draft.</p>');
 if(!token)return login();
 if(job&&['queued','running'].includes(job.status))return pick('results');
 if(submitting)return;submitting=true;try{
 let r=++reqno;clearTimeout(timer);if(sel==='results')inspect();msg('Checking availability…');
 let body={draft:structuredClone(d),mode},hash=await sha256(new TextEncoder().encode(canonical([laptopVersion,body])));if(r!==reqno)return;let j=await api('/jobs',body);if(r!==reqno){if(['queued','running'].includes(j.status)&&token)api('/jobs/'+j.id+'/cancel',{}).catch(()=>msg('Cancellation unconfirmed.'));return}if(j.hash!==hash)throw Error('Worker or draft mismatch');job=j;pick('results');msg(j.status);
 async function poll(){if(r!==reqno)return;try{let v=await api('/jobs/'+j.id);if(r!==reqno)return;if(v.id!==j.id||v.hash!==j.hash)throw Error('Report identity mismatch');job=v;msg(v.stage||v.status);if(sel==='results'||(v.status==='complete'&&[3,5,6].includes(page)))inspect();if(['queued','running'].includes(v.status))timer=setTimeout(poll,2500)}catch(e){if(r!==reqno)return;msg(e.message);if(job?.id===j.id){job={...job,status:'unconfirmed',stage:e.message};if(sel==='results')inspect()}}}
 if(['queued','running'].includes(j.status))timer=setTimeout(poll,1200)
 }finally{submitting=false}
}
Sections.load().then(()=>{
 if(!Sections.unavailable.includes('UK')) d=starter();
 V.init(redraw,pick);restoreSession();account();render();$('info').textContent='Fresh elastic calculation required.';document.querySelector('main').inert=false;document.querySelector('header').inert=false;document.querySelector('.strip').inert=false;
 msg(Sections.unavailable.length?'Catalogue could not be verified: '+Sections.unavailable.join(', ')+'. Reload before using it.':'Select a member, choose a family and search for a section size.')
}).catch(()=>msg('Editor could not start. Refresh to reload the files.'))
