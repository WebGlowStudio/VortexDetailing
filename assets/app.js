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
var raf=0,lastPct=-1;

function load(src){return cache[src]||(cache[src]=new Promise(function(res,rej){var i=new Image();i.decoding='async';i.onload=function(){res(i)};i.onerror=rej;i.src=src;}));}
function seedRows(){rows=[];var n=Math.ceil(H/(4*dpr))+1,a=Math.random()*10,b=Math.random()*10;for(var i=0;i<n;i++){rows.push((Math.sin(i*.09+a)*.6+Math.sin(i*.23+b)*.4)*22*dpr);}}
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
    var band=4*dpr,soft=70*dpr;
    for(var i=0;i<rows.length;i++){
      var y=i*band,x=front+rows[i]-soft*.2;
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
function drawWater(){
  // wet sheen trailing the jet: cool, very subtle specular band
  if(wet>0.01){
    var fx=front>=0?front:W;
    var wx0=Math.max(0,fx-W*.42);
    ctx.save();ctx.globalCompositeOperation='screen';
    var g=ctx.createLinearGradient(wx0,0,fx,0);
    g.addColorStop(0,'rgba(180,215,230,0)');g.addColorStop(.7,'rgba(190,225,240,'+(0.08*wet)+')');g.addColorStop(.88,'rgba(215,238,250,'+(0.09*wet)+')');g.addColorStop(1,'rgba(220,240,250,0)');
    ctx.fillStyle=g;ctx.fillRect(wx0,0,fx-wx0,H);
    // fine glossy rivulets
    ctx.lineCap='round';
    for(var i=0;i<drips.length;i++){var d=drips[i];if(d.x>fx)continue;var a=Math.min(1,d.life)*0.11*wet;
      var lg=ctx.createLinearGradient(0,d.y0,0,d.y);lg.addColorStop(0,'rgba(230,245,252,0)');lg.addColorStop(1,'rgba(235,248,255,'+a+')');
      ctx.strokeStyle=lg;ctx.lineWidth=d.w;ctx.beginPath();ctx.moveTo(d.x,d.y0);ctx.lineTo(d.x+d.dx,d.y);ctx.stroke();}
    ctx.restore();
  }
  // pressurized flat-fan sheet: soft luminous band with mist ahead of it
  if(sweep&&front>=0&&front<=W+40*dpr){
    ctx.save();ctx.globalCompositeOperation='screen';
    var sw=50*dpr,g2=ctx.createLinearGradient(front-sw,0,front+sw,0);
    g2.addColorStop(0,'rgba(200,230,245,0)');g2.addColorStop(.35,'rgba(220,242,252,.09)');g2.addColorStop(.52,'rgba(240,250,255,.19)');g2.addColorStop(.7,'rgba(225,244,252,.08)');g2.addColorStop(1,'rgba(220,240,250,0)');
    ctx.fillStyle=g2;ctx.fillRect(front-sw,0,sw*2,H);
    var g3=ctx.createLinearGradient(front-30*dpr,0,front+130*dpr,0);
    g3.addColorStop(0,'rgba(205,232,245,0)');g3.addColorStop(.2,'rgba(205,232,245,.09)');g3.addColorStop(1,'rgba(205,232,245,0)');
    ctx.fillStyle=g3;ctx.fillRect(front-30*dpr,0,160*dpr,H);
    ctx.restore();
  }
  // droplets & mist particles
  if(parts.length){
    ctx.save();ctx.globalCompositeOperation='screen';ctx.lineCap='round';
    for(var k=0;k<parts.length;k++){var p=parts[k],al=p.a*Math.max(0,p.life);
      if(p.m){var rg=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,p.r);rg.addColorStop(0,'rgba(220,240,250,'+al+')');rg.addColorStop(1,'rgba(220,240,250,0)');ctx.fillStyle=rg;ctx.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2);}
      else{ctx.strokeStyle='rgba(235,248,255,'+al+')';ctx.lineWidth=p.r;ctx.beginPath();ctx.moveTo(p.x-p.vx*.007,p.y-p.vy*.007);ctx.lineTo(p.x,p.y);ctx.stroke();}
    }
    ctx.restore();
  }
}
function emit(x,y0,y1,n,dir){
  for(var i=0;i<n;i++){
    var y=y0+Math.random()*(y1-y0),mist=Math.random()<.4;
    parts.push({x:x+(Math.random()-.5)*8*dpr,y:y,vx:(dir*(160+Math.random()*520)+(Math.random()-.5)*120)*dpr,vy:((Math.random()-.5)*260-40)*dpr,
      r:mist?(10+Math.random()*22)*dpr:(0.4+Math.random()*0.8)*dpr,a:mist?.04+Math.random()*.05:.18+Math.random()*.3,life:1,decay:mist?.7+Math.random()*.6:1.6+Math.random()*2.2,m:mist});
  }
  if(parts.length>1400)parts.splice(0,parts.length-1400);
}
function addDrip(x){drips.push({x:x,y0:Math.random()*H*.85,y:0,len:(30+Math.random()*120)*dpr,dx:(Math.random()-.5)*4*dpr,w:(0.6+Math.random()*1.1)*dpr,v:(60+Math.random()*140)*dpr,life:1.6+Math.random()});var d=drips[drips.length-1];d.y=d.y0;if(drips.length>160)drips.shift();}
function ease(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;}
var lastT=0;
function loop(t){
  raf=0;var dt=Math.min(.05,(t-(lastT||t))/1000);lastT=t;
  if(sweep){
    var k=Math.min(1,(t-sweep.t0)/sweep.dur),prev=front;
    front=-40*dpr+ease(k)*(W+80*dpr);
    var step=Math.max(1,Math.round((front-prev)/(3*dpr)));
    emit(front,0,H,Math.min(36,8+step*2),1);
    if(Math.random()<.9)addDrip(front-Math.random()*60*dpr);
    wet=Math.min(1,wet+dt*3);
    if(k>=1){sweep=null;done=true;front=W;wetT=t;btnGo.disabled=false;setPct(100);}
    else setPct(Math.max(0,Math.min(99,Math.round(front/W*100))));
  } else if(wet>0&&!hand&&!pointerDown&&t-wetT>300){wet=Math.max(0,wet-dt*.6);}
  if(handActive>0){handActive-=dt;wet=Math.min(1,wet+dt*2);}
  for(var i=parts.length-1;i>=0;i--){var p=parts[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=260*dpr*dt;p.vx*=(1-dt*1.4);p.life-=p.decay*dt;if(p.life<=0||p.x>W+60*dpr||p.y>H+40*dpr)parts.splice(i,1);}
  for(var j=drips.length-1;j>=0;j--){var d=drips[j];d.y=Math.min(d.y0+d.len,d.y+d.v*dt);d.life-=dt*.55;if(d.life<=0)drips.splice(j,1);}
  draw();
  if(sweep||parts.length||drips.length||wet>0.01||handActive>0)raf=requestAnimationFrame(loop);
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
function resetState(){sweep=null;front=-1;done=false;wet=0;parts=[];drips=[];sctx.clearRect(0,0,W,H);setPct(0);btnGo.disabled=false;}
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
    var g=sctx.createRadialGradient(x,y,rad*.25,x,y,rad);g.addColorStop(0,'rgba(0,0,0,.85)');g.addColorStop(1,'rgba(0,0,0,0)');sctx.fillStyle=g;sctx.beginPath();sctx.arc(x,y,rad,0,7);sctx.fill();}
  sctx.restore();
  lastP=p;emit(p.x,p.y-rad*.6,p.y+rad*.6,16,Math.random()<.5?1:-1);
  if(Math.random()<.5)addDrip(p.x+(Math.random()-.5)*rad);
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
