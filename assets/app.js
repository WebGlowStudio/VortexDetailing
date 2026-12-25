(function(){
'use strict';
/* ---------- mobile menu ---------- */
var burger=document.getElementById('burger'),nav=document.getElementById('nav');
function setMenu(open){nav.classList.toggle('is-open',open);burger.setAttribute('aria-expanded',open?'true':'false');burger.setAttribute('aria-label',open?'Zatvori meni':'Otvori meni');}
burger.addEventListener('click',function(){setMenu(!nav.classList.contains('is-open'));});
nav.addEventListener('click',function(e){if(e.target.closest('a'))setMenu(false);});
document.addEventListener('keydown',function(e){if(e.key==='Escape')setMenu(false);});
window.addEventListener('resize',function(){if(window.innerWidth>900)setMenu(false);});

/* ---------- water-jet before/after ---------- */
var SETS={
  auto:{pre:'assets/img/auto-pre.webp',post:'assets/img/auto-posle.webp',label:'Prljav automobil koji se ispira mlazom vode',
    preTxt:'Prašina, blato sa puta i fleke od kiše na laku i felnama',postTxt:'Spoljašnje pranje, voskiranje i sjaj bez tragova'},
  tepih:{pre:'assets/img/tepih-pre.webp',post:'assets/img/tepih-posle.webp',label:'Zaprljan tepih koji se ispira mlazom vode',
    preTxt:'Ulegla prašina, fleke od kafe i dlake u vlaknima',postTxt:'Mašinsko pranje, ispiranje i sušenje u komori'}
};
var cv=document.getElementById('jetCanvas');
if(!cv)return;
var ctx=cv.getContext('2d');
var dirty=document.createElement('canvas'),dctx=dirty.getContext('2d');
var mask=document.createElement('canvas'),mctx=mask.getContext('2d');
var spot=document.createElement('canvas'),sctx=spot.getContext('2d');
var probe=document.createElement('canvas');probe.width=64;probe.height=40;var pctx=probe.getContext('2d',{willReadFrequently:true});
var btnGo=document.getElementById('jetGo'),btnReset=document.getElementById('jetReset'),btnHand=document.getElementById('jetHand');
var meter=document.getElementById('jetMeter'),pct=document.getElementById('jetPct');
var preTxt=document.getElementById('jetPre'),postTxt=document.getElementById('jetPost');
var tabs=[].slice.call(document.querySelectorAll('.tab'));
var cache={},cur='auto',imgPre=null,imgPost=null;
var W=0,H=0,dpr=1;
var sweep=null;           // {t0,dur}
var front=-1;             // sweep front x (px, canvas space); -1 = not started
var done=false,wet=0,wetT=0;
var rows=[],parts=[],drips=[];
var hand=false,pointerDown=false,lastP=null,handActive=0;
var raf=0,lastPct=-1,MS=26;

function load(src){return cache[src]||(cache[src]=new Promise(function(res,rej){var i=new Image();i.decoding='async';i.onload=function(){res(i)};i.onerror=rej;i.src=src;}));}
function seedRows(){rows=[];var n=Math.ceil(H/(4*dpr))+1,a=Math.random()*10,b=Math.random()*10;for(var i=0;i<n;i++){rows.push((Math.sin(i*.05+a)*.65+Math.sin(i*.17+b)*.35)*7*dpr);}}
function size(){
  var r=cv.getBoundingClientRect();dpr=Math.min(window.devicePixelRatio||1,2);
  var nw=Math.max(1,Math.round(r.width*dpr)),nh=Math.max(1,Math.round(r.height*dpr));
  if(nw===W&&nh===H)return;
  var old=null;if(W&&H){old=document.createElement('canvas');old.width=W;old.height=H;old.getContext('2d').drawImage(spot,0,0);}
  W=nw;H=nh;[cv,dirty,mask,spot].forEach(function(c){c.width=W;c.height=H;});
  if(old)sctx.drawImage(old,0,0,W,H);
  seedRows();draw();
}
function cover(c,img){ // draw image covering canvas
  var s=Math.max(W/img.naturalWidth,H/img.naturalHeight),w=img.naturalWidth*s,h=img.naturalHeight*s;
  c.drawImage(img,(W-w)/2,(H-h)/2,w,h);
}
function buildMask(){
  mctx.globalCompositeOperation='source-over';
  mctx.clearRect(0,0,W,H);
  if(done){mctx.fillStyle='#000';mctx.fillRect(0,0,W,H);return;}
  mctx.drawImage(spot,0,0);
  if(front>=0){
    var band=4*dpr,soft=MS*dpr;
    for(var i=0;i<rows.length;i++){
      var y=i*band,x=front+rows[i]+(y-H*.5)*SL;
      if(x<=0)continue;
      var g=mctx.createLinearGradient(x-soft,0,x,0);
      g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');
      mctx.fillStyle='#000';mctx.fillRect(0,y,Math.max(0,x-soft),band+1);
      mctx.fillStyle=g;mctx.fillRect(Math.max(0,x-soft),y,Math.min(soft,x),band+1);
    }
  }
}
function draw(){
  if(!imgPre||!imgPost||!W)return;
  buildMask();
  dctx.globalCompositeOperation='source-over';dctx.clearRect(0,0,W,H);cover(dctx,imgPre);
  dctx.globalCompositeOperation='destination-out';dctx.drawImage(mask,0,0);
  ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,W,H);cover(ctx,imgPost);ctx.drawImage(dirty,0,0);
  drawWater();
}
var beads=[],tt=0,hjet=null,SL=0.07;
var streaks=[];(function(){for(var i=0;i<170;i++)streaks.push({o:Math.random(),dx:Math.pow(Math.random(),1.3),len:.12+Math.random()*.35,sp:.75+Math.random()*.5,w:.35+Math.random()*.8,b:Math.random()<.4,al:.45+Math.random()*.55});})();
function bead(x,y,r,a){ // glossy liquid droplet: tinted body, dark refracted underside, white specular
  if(a<=0.01)return;ctx.globalAlpha=Math.min(1,a);
  if(r>1.3*dpr){
    ctx.fillStyle='rgba(150,195,220,.22)';ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fill();
    ctx.strokeStyle='rgba(8,16,24,.42)';ctx.lineWidth=Math.max(.6*dpr,r*.32);ctx.beginPath();ctx.arc(x,y,r*.82,.12*Math.PI,.88*Math.PI);ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.38)';ctx.lineWidth=.55*dpr;ctx.beginPath();ctx.arc(x,y,r,1.05*Math.PI,1.75*Math.PI);ctx.stroke();
    ctx.fillStyle='rgba(180,235,255,.7)';ctx.beginPath();ctx.arc(x+r*.28,y+r*.45,r*.2,0,6.2832);ctx.fill();
  }
  ctx.fillStyle='rgba(255,255,255,.95)';ctx.beginPath();ctx.arc(x-r*.32,y-r*.34,Math.max(.45*dpr,r*.3),0,6.2832);ctx.fill();
  ctx.globalAlpha=1;
}
function edgeX(i,soft){return front+rows[i]+(i*4*dpr-H*.5)*SL-soft;}
function drawWater(){
  var soft=MS*dpr;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  // crisp wet-edge meniscus following the rinse boundary
  if(sweep&&front>=0){
    var band=4*dpr,n=rows.length;
    // thin water film just behind the edge
    ctx.beginPath();
    for(var i=0;i<n;i++){var x=edgeX(i,soft*.35),y=i*band;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);}
    for(i=n-1;i>=0;i--){ctx.lineTo(edgeX(i,soft*.35)-22*dpr,i*band);}
    ctx.closePath();var fg=ctx.createLinearGradient(front-soft*.35-24*dpr,0,front-soft*.35,0);
    fg.addColorStop(0,'rgba(190,230,250,0)');fg.addColorStop(1,'rgba(215,242,255,.16)');ctx.fillStyle=fg;ctx.fill();
    // dark refraction line ahead of the meniscus, then a bright glassy rim
    ctx.beginPath();for(i=0;i<n;i++){var x2=edgeX(i,soft*.35)+1.6*dpr;if(i)ctx.lineTo(x2,i*band);else ctx.moveTo(x2,i*band);}
    ctx.strokeStyle='rgba(6,14,22,.22)';ctx.lineWidth=1.4*dpr;ctx.stroke();
    ctx.beginPath();for(i=0;i<n;i++){var x3=edgeX(i,soft*.35);if(i)ctx.lineTo(x3,i*band);else ctx.moveTo(x3,i*band);}
    ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=.9*dpr;ctx.stroke();
    ctx.strokeStyle='rgba(180,235,255,.28)';ctx.lineWidth=2.6*dpr;ctx.globalCompositeOperation='screen';ctx.stroke();ctx.globalCompositeOperation='source-over';
  }
  // rivulets trickling down the washed surface
  for(var d0=0;d0<drips.length;d0++){var d=drips[d0];var a=Math.min(1,d.life)*wet;if(a<=.02)continue;
    if(sweep&&d.x>front-soft*.4)continue;
    ctx.globalAlpha=a;
    ctx.beginPath();ctx.moveTo(d.x+.9*dpr,d.y0);ctx.quadraticCurveTo(d.x+d.dx*.5+.9*dpr,(d.y0+d.y)/2,d.x+d.dx+.9*dpr,d.y);ctx.strokeStyle='rgba(6,14,22,.14)';ctx.lineWidth=d.w+.4*dpr;ctx.stroke();
    ctx.beginPath();ctx.moveTo(d.x,d.y0);ctx.quadraticCurveTo(d.x+d.dx*.5,(d.y0+d.y)/2,d.x+d.dx,d.y);ctx.strokeStyle='rgba(200,232,248,.2)';ctx.lineWidth=d.w;ctx.stroke();
    ctx.beginPath();ctx.moveTo(d.x-d.w*.25,d.y0+4*dpr);ctx.quadraticCurveTo(d.x+d.dx*.5-d.w*.25,(d.y0+d.y)/2,d.x+d.dx-d.w*.25,d.y-2*dpr);ctx.strokeStyle='rgba(255,255,255,.5)';ctx.lineWidth=.45*dpr;ctx.stroke();
    ctx.globalAlpha=1;bead(d.x+d.dx,d.y,(d.w*.8+.5*dpr)*sk(),a*.9);
  }
  // water beads clinging to the freshly washed side
  for(var b0=0;b0<beads.length;b0++){var bd=beads[b0];bead(bd.x,bd.y,bd.r,Math.min(1,bd.life)*wet);}
  // pressurized flat-fan sheet: thin glassy high-speed streaks, angled from the nozzle
  if(sweep&&front>=0&&front<=W+40*dpr){drawFan(front+2*dpr,-H*.05,H*1.05,30*dpr,1);}
  if(hjet&&hjet.a>0.02){drawCone(hjet.x,hjet.y,hjet.r,hjet.a);}
  // flying droplets and spray beads
  for(var k=0;k<parts.length;k++){var p=parts[k],al=Math.max(0,p.life);
    if(Math.abs(p.vx)+Math.abs(p.vy)>260*dpr){ctx.globalAlpha=al*.55;ctx.strokeStyle='rgba(230,246,255,.8)';ctx.lineWidth=Math.max(.4*dpr,p.r*.5);
      ctx.beginPath();ctx.moveTo(p.x-p.vx*.006,p.y-p.vy*.006);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.globalAlpha=1;}
    bead(p.x,p.y,p.r,al);
  }
  ctx.restore();
}
function drawFan(x,ytop,ybot,spread,a){ // sheet of water hitting a vertical line at x
  var h=ybot-ytop;x-=H*.5*SL;ctx.globalAlpha=a;
  // narrow translucent sheet body
  ctx.beginPath();ctx.moveTo(x-spread*.35+ytop*SL,ytop);ctx.lineTo(x+spread*.65+ytop*SL,ytop);ctx.lineTo(x+spread*.65+ybot*SL,ybot);ctx.lineTo(x-spread*.35+ybot*SL,ybot);ctx.closePath();
  ctx.fillStyle='rgba(200,235,255,.12)';ctx.fill();
  for(var i=0;i<streaks.length;i++){var s=streaks[i];
    var off=((s.o+tt*1.9*s.sp)%1)*(1+s.len)-s.len,y0=ytop+off*h,y1=y0+s.len*h*.45,xx=x-spread*.35+s.dx*spread;
    ctx.globalAlpha=a*s.al;ctx.strokeStyle=s.b?'rgba(255,255,255,.88)':'rgba(180,235,255,.55)';ctx.lineWidth=(s.b?s.w:s.w*1.8)*dpr;
    ctx.beginPath();ctx.moveTo(xx+y0*SL,y0);ctx.lineTo(xx+y1*SL,y1);ctx.stroke();}
  ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=.8*dpr;ctx.beginPath();ctx.moveTo(x-spread*.35+ytop*SL,ytop);ctx.lineTo(x-spread*.35+ybot*SL,ybot);ctx.stroke();
  ctx.globalAlpha=1;
}
function drawCone(x,y,r,a){ // manual nozzle: fan converging from above onto the hit zone
  var nx=x-r*.35,ny=Math.min(y-r*2.5,-8*dpr);ctx.globalAlpha=a;
  ctx.beginPath();ctx.moveTo(nx-2*dpr,ny);ctx.lineTo(nx+2*dpr,ny);ctx.lineTo(x+r*.75,y);ctx.lineTo(x-r*.75,y);ctx.closePath();ctx.fillStyle='rgba(200,235,255,.08)';ctx.fill();
  for(var i=0;i<streaks.length;i+=2){ctx.globalAlpha=a*streaks[i].al*.85;var s=streaks[i],t0=(s.o+tt*2.4*s.sp)%1,t1=Math.min(1,t0+s.len*.6);var ex=x-r*.75+s.dx*r*1.5;
    ctx.strokeStyle=s.b?'rgba(255,255,255,.88)':'rgba(180,235,255,.55)';ctx.lineWidth=(s.b?s.w*.8:s.w*1.3)*dpr;
    ctx.beginPath();ctx.moveTo(nx+(ex-nx)*t0,ny+(y-ny)*t0);ctx.lineTo(nx+(ex-nx)*t1,ny+(y-ny)*t1);ctx.stroke();}
  ctx.globalAlpha=1;
}
function emit(x,y0,y1,n,dir){ // splash droplets thrown from the impact zone
  for(var i=0;i<n;i++){
    var y=y0+Math.random()*(y1-y0),big=Math.random()<.3,sp=(120+Math.random()*420)*dpr,ang=(dir>0?0:Math.PI)+(Math.random()-.5)*1.5-.35;
    parts.push({x:x+(Math.random()-.5)*6*dpr,y:y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,r:(big?(1.1+Math.random()*1.2):(0.5+Math.random()*0.8))*dpr*sk(),life:1,decay:1.8+Math.random()*2});
  }
  if(parts.length>900)parts.splice(0,parts.length-900);
}
function sk(){return Math.max(.55,Math.min(1,W/dpr/900));}
function addBead(x,y){beads.push({x:x,y:y,r:(1+Math.random()*Math.random()*2.4)*dpr*sk(),v:Math.random()<.3?(6+Math.random()*26)*dpr:0,life:1.4+Math.random()*1.6});if(beads.length>520)beads.shift();}
function addDrip(x,y){drips.push({x:x,y0:(y==null?Math.random()*H*.85:y),y:0,len:(14+Math.random()*50)*dpr*sk(),dx:(Math.random()-.5)*7*dpr,w:(.8+Math.random()*1)*dpr,v:(60+Math.random()*140)*dpr,life:1.6+Math.random()});var d=drips[drips.length-1];d.y=d.y0;if(drips.length>160)drips.shift();}
function ease(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;}
var lastT=0;
function loop(t){
  raf=0;var dt=Math.min(.05,(t-(lastT||t))/1000);lastT=t;tt=t/1000;
  if(sweep){
    var k=Math.min(1,(t-sweep.t0)/sweep.dur),prev=front;
    front=-40*dpr+ease(k)*(W+80*dpr);
    var step=Math.max(1,Math.round((front-prev)/(3*dpr)));
    emit(front+8*dpr,0,H,Math.min(26,6+step*2),1);emit(front,0,H,4,-1);
    for(var q=0;q<5;q++)addBead(front-MS*dpr*.6-Math.random()*150*dpr,Math.random()*H);
    if(Math.random()<.35)addDrip(front-MS*dpr-Math.random()*60*dpr);
    wet=Math.min(1,wet+dt*3);
    if(k>=1){sweep=null;done=true;front=W;wetT=t;btnGo.disabled=false;setPct(100);}
    else setPct(Math.max(0,Math.min(99,Math.round(front/W*100))));
  } else if(wet>0&&!hand&&!pointerDown&&t-wetT>300){wet=Math.max(0,wet-dt*.6);}
  if(handActive>0){handActive-=dt;wet=Math.min(1,wet+dt*2);}
  for(var i=parts.length-1;i>=0;i--){var p=parts[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=260*dpr*dt;p.vx*=(1-dt*1.4);p.life-=p.decay*dt;if(p.life<=0||p.x>W+60*dpr||p.y>H+40*dpr)parts.splice(i,1);}
  for(var bi=beads.length-1;bi>=0;bi--){var bb=beads[bi];bb.y+=bb.v*dt;if(!sweep&&!pointerDown)bb.life-=dt*.5;if(bb.life<=0||bb.y>H+10)beads.splice(bi,1);}
  if(hjet){hjet.a-=dt*(pointerDown?0:4);if(hjet.a<=0)hjet=null;}
  for(var j=drips.length-1;j>=0;j--){var d=drips[j];d.y=Math.min(d.y0+d.len,d.y+d.v*dt);d.life-=dt*.55;if(d.life<=0)drips.splice(j,1);}
  draw();
  if(sweep||parts.length||drips.length||beads.length||hjet||wet>0.01||handActive>0)raf=requestAnimationFrame(loop);
  else {wet=0;lastT=0;draw();}
}
function kick(){if(!raf){lastT=0;raf=requestAnimationFrame(loop);}}
function setPct(v){if(v===lastPct)return;lastPct=v;meter.style.width=v+'%';pct.textContent='Očišćeno '+v+'%';}
function measure(){ // estimate share of surface washed (for manual mode)
  if(done){setPct(100);return;}
  buildMask();pctx.clearRect(0,0,64,40);pctx.drawImage(mask,0,0,64,40);
  var d=pctx.getImageData(0,0,64,40).data,s=0;for(var i=3;i<d.length;i+=4)s+=d[i];
  var v=Math.round(s/(64*40*255)*100);if(v>=97){done=true;v=100;}setPct(v);
}
function go(){
  if(sweep)return;
  if(done||front>=0)resetState();
  sweep={t0:performance.now(),dur:3600};front=-40*dpr;btnGo.disabled=true;seedRows();kick();
}
function resetState(){sweep=null;front=-1;done=false;wet=0;parts=[];drips=[];beads=[];hjet=null;sctx.clearRect(0,0,W,H);setPct(0);btnGo.disabled=false;}
function reset(){resetState();draw();}
function pick(mode){
  cur=mode;var s=SETS[mode];
  tabs.forEach(function(b){var on=b.dataset.mode===mode;b.classList.toggle('is-on',on);b.setAttribute('aria-selected',on?'true':'false');});
  preTxt.textContent=s.preTxt;postTxt.textContent=s.postTxt;cv.setAttribute('aria-label',s.label);
  Promise.all([load(s.pre),load(s.post)]).then(function(r){if(cur!==mode)return;imgPre=r[0];imgPost=r[1];resetState();draw();});
}
function pt(e){var r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*dpr,y:(e.clientY-r.top)*dpr};}
function rinseAt(p){
  if(sweep)return;
  var rad=46*dpr;
  sctx.save();sctx.globalCompositeOperation='source-over';
  var steps=1,from=lastP||p;var dist=Math.hypot(p.x-from.x,p.y-from.y);steps=Math.max(1,Math.ceil(dist/(rad*.3)));
  for(var i=1;i<=steps;i++){var x=from.x+(p.x-from.x)*i/steps,y=from.y+(p.y-from.y)*i/steps;
    var g=sctx.createRadialGradient(x,y,rad*.62,x,y,rad);g.addColorStop(0,'rgba(0,0,0,.92)');g.addColorStop(1,'rgba(0,0,0,0)');sctx.fillStyle=g;sctx.beginPath();sctx.arc(x,y,rad,0,7);sctx.fill();}
  sctx.restore();
  lastP=p;hjet={x:p.x,y:p.y,r:rad*.8,a:1};emit(p.x,p.y-rad*.3,p.y+rad*.3,7,1);emit(p.x,p.y-rad*.3,p.y+rad*.3,7,-1);
  for(var q=0;q<4;q++){var an=Math.random()*6.28,rr=rad*(.4+Math.random()*.55);addBead(p.x+Math.cos(an)*rr,p.y+Math.sin(an)*rr);}
  if(Math.random()<.12)addDrip(p.x+(Math.random()-.5)*rad,p.y+(Math.random()-.3)*rad*.8);
  handActive=.4;kick();
}
cv.addEventListener('pointerdown',function(e){
  if(!hand){go();return;}
  pointerDown=true;lastP=null;try{cv.setPointerCapture(e.pointerId);}catch(_){}
  if(done||front>=0){if(!done){}}
  rinseAt(pt(e));e.preventDefault();
});
cv.addEventListener('pointermove',function(e){if(hand&&pointerDown){rinseAt(pt(e));}});
function up(){if(pointerDown){pointerDown=false;lastP=null;measure();}}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('pointerleave',up);
btnGo.addEventListener('click',go);
btnReset.addEventListener('click',reset);
btnHand.addEventListener('click',function(){hand=!hand;btnHand.setAttribute('aria-pressed',hand?'true':'false');cv.classList.toggle('is-hand',hand);
  if(hand&&(done||front>=0)&&!sweep){resetState();draw();}});
tabs.forEach(function(b){b.addEventListener('click',function(){if(b.dataset.mode!==cur)pick(b.dataset.mode);});});
if('ResizeObserver' in window)new ResizeObserver(size).observe(cv);else window.addEventListener('resize',size);
size();pick('auto');
window.__jet={go:go,reset:reset,pick:pick,state:function(){return{front:front,W:W,done:done,sweep:!!sweep,cur:cur,ready:!!(imgPre&&imgPost)}}};

/* ---------- booking form ---------- */
var form=document.getElementById('bookForm');if(!form)return;
var dateIn=form.elements.datum,timeSel=form.elements.vreme,err=document.getElementById('formErr'),ok=document.getElementById('bookOk'),sum=document.getElementById('bookSum');
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
var today=new Date();dateIn.min=iso(today);var tm=new Date(today);tm.setDate(tm.getDate()+1);dateIn.value=iso(tm);
function fillTimes(){var d=dateIn.value?new Date(dateIn.value+'T12:00:00'):tm,end=d.getDay()===0?16:18,keep=timeSel.value;timeSel.innerHTML='';
  for(var h=8;h<=end;h++){['00','30'].forEach(function(m){if(h===end&&m==='30')return;var v=String(h).padStart(2,'0')+':'+m,o=new Option(v,v);timeSel.add(o);});}
  if(keep&&[].some.call(timeSel.options,function(o){return o.value===keep}))timeSel.value=keep;else timeSel.value='10:00';}
dateIn.addEventListener('change',fillTimes);fillTimes();
function svc(){return form.querySelector('input[name=usluga]:checked').value;}
function toggle(){var s=svc();form.querySelectorAll('.f--auto').forEach(function(el){el.hidden=(s==='tepih');});form.querySelectorAll('.f--tepih').forEach(function(el){el.hidden=(s==='auto');});}
form.querySelectorAll('input[name=usluga]').forEach(function(r){r.addEventListener('change',toggle);});toggle();
form.addEventListener('submit',function(e){e.preventDefault();
  var need=[dateIn,form.elements.ime,form.elements.tel],bad=need.filter(function(i){return !i.value.trim();});
  if(svc()!=='auto'&&!form.elements.adresa.value.trim())bad.push(form.elements.adresa);
  err.hidden=!bad.length;if(bad.length){err.textContent=svc()!=='auto'&&!form.elements.adresa.value.trim()?'Popunite datum, ime, telefon i adresu za preuzimanje tepiha.':'Popunite datum, ime i telefon.';bad[0].focus();return;}
  var s=svc(),d=new Date(dateIn.value+'T12:00:00'),dn=['nedelja','ponedeljak','utorak','sreda','četvrtak','petak','subota'][d.getDay()];
  var what=s==='auto'?form.elements.paket.value+' ('+form.elements.vozilo.value+')':s==='tepih'?'pranje tepiha, oko '+form.elements.m2.value+' m²':form.elements.paket.value+' i pranje tepiha, oko '+form.elements.m2.value+' m²';
  sum.textContent=form.elements.ime.value.trim()+', termin: '+dn+', '+d.getDate()+'.'+(d.getMonth()+1)+'. u '+timeSel.value+'. Usluga: '+what+'.'+(s!=='auto'?' Preuzimanje: '+form.elements.adresa.value.trim()+'.':'')+' Potvrdu šaljemo na '+form.elements.tel.value.trim()+'.';
  form.hidden=true;ok.hidden=false;ok.focus();
});
document.getElementById('bookAgain').addEventListener('click',function(){ok.hidden=true;form.hidden=false;form.reset();dateIn.value=iso(tm);fillTimes();toggle();});
})();
