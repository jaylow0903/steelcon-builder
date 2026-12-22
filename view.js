// Orthographic drafting only. +x normal, +y across the plate, +z vertical.
'use strict';
const V=(()=>{let az=.90,el=.34,zoom=1,cut=false,sv,from,drag=false;
const pt=(p,d)=>p.map((x,i)=>x+d[i]),colors={steel:['#b8cbd8','#8fa8bd','#d6e3eb','#496781'],beam:['#7db6e4','#3f82b8','#aed7f6','#205881'],plate:['#ffc277','#e09746','#ffe2aa','#975721'],weld:['#1fbaa9','#07867e','#74ddcf','#056e67'],bolt:['#486075','#223f58','#7990a3','#17354b']};
const rad=a=>a*Math.PI/180;
function draw(d,selected){
 if(!sv)return;
 let shapes=[],layer=0,marks=[],c=Math.cos(az),s=Math.sin(az),h=Math.sin(el),k=Math.cos(el);
 const proj=([x,y,z])=>[x*s+y*c,(x*c-y*s)*h-z*k,(x*c-y*s)*k+z*h];
 function face(points,color,id,order=0){
  let q=points.map(proj),ink=colors[color];
  shapes.push({q,id,layer,fill:ink[order],line:ink[3],depth:q.reduce((t,v)=>t+v[2],0)/q.length})
 }
 function box(p,size,color,id,map=v=>v){
  let v=Array.from({length:8},(_,i)=>map(p.map((x,j)=>x+((i>>j)&1?1:-1)*size[j]/2)));
  [[0,2,6,4],[1,5,7,3],[0,4,5,1],[2,3,7,6],[0,1,3,2],[4,6,7,5]].forEach((a,i)=>face(a.map(j=>v[j]),color,id,i>>1))
 }
 function bolt(p,r,id,fin){
  const ring=(x,rr,n)=>Array.from({length:n},(_,i)=>{let u=2*Math.PI*i/n+.52,y=rr*Math.cos(u),z=rr*Math.sin(u);return pt(p,fin?[y,x,z]:[x,y,z])});
  for(let [x,y,R,n] of [[0,3,r*1.85,18],[3,10,r*1.52,6],[10,12,r*.94,14]]){
   let a=ring(x,R,n),b=ring(y,R,n);
   for(let i=0;i<n;i++)face([a[i],b[i],b[(i+1)%n],a[(i+1)%n]],'bolt',id,i%2);
   face(b,'bolt',id,2)
  }
 }
 let a=d.support,W=a?.b||180,H=a?.h||200,L=Math.max(390,...d.plates.map(p=>p.h+100));
 if(a){
  let web=a.face==='Web',t=web?a.tw:a.tf;
  let parts=[[[0,0,0],[H-2*a.tf,a.tw,L]],...[-1,1].map(sign=>[[sign*(H-a.tf)/2,0,0],[a.tf,W,L]])];
  for(let [p,b] of parts)box(p,b,'steel','S',([x,y,z])=>web?[y-t/2,x,z]:[x-H/2,y,z])
 }
 for(let i=0;i<d.plates.length;i++){
  let p=d.plates[i],m=d.members.find(m=>m.id===p.member);if(!m)continue;
  let y=p.y+m.y,z=p.z+m.z,fin=p.type==='Fin',x=cut?45:0;
  layer=1;let axis=fin?[x+p.w/2,y+m.tw/2+p.t/2,z]:[x+p.t/2,y,z];
  if(p.type==='Stiffener')box([x+p.w/2,y,z],[p.w,p.h,p.t],'plate',p.id);
  else box(axis,fin?[p.w,p.t,p.h]:[p.t,p.w,p.h],'plate',p.id);
  layer=2;
  let b=p.bolts;
  if(b)for(let j=0;j<Math.min(b.rows,8);j++)for(let l=0;l<Math.min(b.cols,4);l++){
   let u=(l-(b.cols-1)/2)*b.gauge+b.y,v=(j-(b.rows-1)/2)*b.pitch+b.z;
   bolt(pt(axis,fin?[u,p.t/2+(cut?35:0),v]:[p.t/2+(cut?35:0),u,v]),b.d/2,'B'+p.id,fin)
  }
  let w=p.weld;
  if(w)for(let side of w.sides==='Both'?[-1,1]:[w.sides==='Left'?-1:1]){
   let dx=x+(fin?0:p.t),dy=fin?axis[1]+side*p.t/2:m.y+side*m.tw/2;
   box([dx+w.leg/2,dy+side*w.leg/2,z],[w.leg,w.leg,w.length],'weld','W'+p.id)
  }
  if(i===0||selected.endsWith(p.id)){
   marks.push([pt(axis,fin?[-p.w/2,0,-p.h/2]:[0,-p.w/2,-p.h/2]),pt(axis,fin?[p.w/2,0,-p.h/2]:[0,p.w/2,-p.h/2]),p.w,0]);
   marks.push([pt(axis,fin?[-p.w/2,0,-p.h/2]:[0,-p.w/2,-p.h/2]),pt(axis,fin?[-p.w/2,0,p.h/2]:[0,-p.w/2,p.h/2]),p.h,1])
  }
 }
 layer=3;
 for(let m of d.members){
  let t=d.plates.find(p=>p.member===m.id&&p.type==='End')?.t||0,al=rad(m.alpha),be=rad(m.beta),rr=rad(-m.roll);
  let move=([x,Y,Z])=>{let y=Y*Math.cos(rr)-Z*Math.sin(rr),z=Y*Math.sin(rr)+Z*Math.cos(rr),xx=x*Math.cos(al)+z*Math.sin(al);return [t+(cut?125:0)+xx*Math.cos(be)-y*Math.sin(be),m.y+y*Math.cos(be)+xx*Math.sin(be),m.z+z*Math.cos(al)-x*Math.sin(al)]};
  let l=265;
  box([l/2,0,0],[l,m.tw,m.family==='Flat'?m.h:m.h-2*m.tf],'beam',m.id,move);
  if(m.family!=='Flat')for(let sign of [-1,1])box([l/2,0,sign*(m.h-m.tf)/2],[l,m.b,m.tf],'beam',m.id,move);
 }
 let points=shapes.flatMap(o=>o.q),bounds=[0,1].map(j=>{let v=points.map(p=>p[j]);return [Math.min(-5,...v),Math.max(5,...v)]});
 let scale=zoom*Math.min(610/(bounds[0][1]-bounds[0][0]),394/(bounds[1][1]-bounds[1][0])),map=q=>[0,1].map(j=>[370,271][j]+(q[j]-(bounds[j][1]+bounds[j][0])/2)*scale);
 let svg='<g stroke-linejoin="round">'+shapes.sort((a,b)=>a.layer-b.layer||a.depth-b.depth).map(({q,id,fill,line})=>'<polygon data-id="'+id+'" points="'+q.map(p=>map(p).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+(selected===id?'#005b64':line)+'" stroke-width="'+(selected===id?1.5:.85)+'"/>').join('')+'</g>';
 if(Math.abs(c)>.12)for(let [start,end,num,vert] of marks.slice(-2)){
  let [x,y]=map(proj(start)),[X,Y]=map(proj(end)),ox=vert?-36:0,oy=vert?0:34,u=(x+X)/2+ox,v=(y+Y)/2+oy;
  svg+='<g pointer-events="none"><path stroke="#325675" stroke-width="1" fill="none" d="M'+x+' '+y+'l'+ox+' '+oy+'L'+(X+ox)+' '+(Y+oy)+'L'+X+' '+Y+'"/><rect rx="4" x="'+(u-29)+'" y="'+(v-11)+'" width="58" height="22" fill="#eff5fa"/><text x="'+u+'" y="'+(v+5)+'" text-anchor="middle" fill="#1f415f" font-size="15">'+Number(num)+'</text></g>'
 }
 for(let [i,col] of ['#c95042','#078477','#2871b7'].entries()){
  let [dx,dy]=proj([0,1,2].map(j=>j===i?33:0));svg+='<g transform="translate(64 428)" fill="'+col+'"><path stroke="'+col+'" stroke-width="2.8" d="M0 0L'+dx+' '+dy+'"/><text x="'+(1.4*dx-4)+'" y="'+(1.4*dy+4)+'" font-size="15">'+('xyz'[i])+'</text></g>'
 }
 sv.innerHTML=svg
}
function init(update,select){
 sv=document.getElementById('scene');
 const on=(id,f)=>document.getElementById(id).onclick=()=>{f();update()};
 for(let [id,a,e] of [['iso',.90,.34],['side',Math.PI/2,0],['front',0,0]])on(id,()=>{az=a;el=e;zoom=1;for(let x of ['iso','side','front'])document.getElementById(x).classList.toggle('on',id===x)});
 on('fit',()=>zoom=1);on('minus',()=>zoom=Math.max(.35,zoom/1.22));on('plus',()=>zoom=Math.min(3,zoom*1.22));on('explode',()=>document.getElementById('explode').classList.toggle('on',cut=!cut));
 sv.onpointerdown=e=>{from=[e.clientX,e.clientY,az,el,e.target.dataset.id];drag=false;sv.setPointerCapture(e.pointerId)};
 sv.onpointermove=e=>{if(!from)return;let [x,y,a,b]=from;if(Math.abs(e.clientX-x)+Math.abs(e.clientY-y)>4)drag=true;if(drag){az=a+(e.clientX-x)*.01;el=Math.min(1.3,Math.max(-1.3,b+(e.clientY-y)*.01));update()}};
 sv.onpointerup=()=>{let id=from?.[4];from=null;if(id&&!drag)select(id)};sv.onpointercancel=()=>from=null;
}
return {init,draw}})();
