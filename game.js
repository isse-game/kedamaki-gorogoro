(()=>{
"use strict";
const THRESHOLDS = [1, 12, 40, 100];
const GROUPS = [1, 3, 6, 10];
const STAGE_ZOOM = [1, .72, .48, .32];
const TIME_LIMIT = 80;
const STAGE_SPEED = [1, 1.2, 1.45, 1.7];
// Compensate for camera zoom so each stage is visibly faster on screen.
const speedForStage = stage => 225 * STAGE_SPEED[stage] / STAGE_ZOOM[stage];
const PHRASES = ['ぎゅん！', '止めろー！', 'みんなで止めるぞー！', 'ここは絶対に通さないぞー！'];
const radiusFor = n => 19 + (Math.sqrt(Math.max(1,n))-1)*13;
const ground = x => 330 + x*.16 + Math.sin(x/410)*26 + Math.sin(x/137)*6;
class Game {
  constructor(random=Math.random) { this.random=random; this.reset(); }
  reset() {
    this.time=0; this.remaining=TIME_LIMIT; this.x=0; this.count=1; this.peak=1; this.stage=0; this.radius=radiusFor(1);
    this.y=ground(0)-this.radius; this.vy=0; this.rotation=0; this.onGround=true;
    this.dead=false; this.reason=''; this.invincible=0; this.jumpBuffer=0; this.coyote=.1;
    this.holes=[]; this.rocks=[]; this.groups=[]; this.events=[]; this.nextChunk=700;
    this.stageFlash=0; this.collected=0; this.distance=0;
    this.intro=true;
    this.approach=null; this.ending=null;
    // The first stretch teaches collecting before hazards appear.
    for(let x=390;x<=1250;x+=145) this.addGroup(x,1);
  }
  addGroup(x,n=GROUPS[this.stage]) { this.groups.push({x,n,stage:this.stage,taken:false,phase:this.random()*6.28}); }
  emit(type,extra={}) { this.events.push({type,x:this.x,y:this.y,...extra}); }
  drain() { return this.events.splice(0); }
  jump() { if(!this.dead&&!this.ending&&!(this.approach&&this.remaining<1)) this.jumpBuffer=.16; }
  ground(x) {
    const a=this.approach;
    if(!a||x<=a.flatStart)return ground(x);
    if(x>=a.flatEnd)return a.flatY;
    const t=(x-a.flatStart)/(a.flatEnd-a.flatStart),l=a.flatEnd-a.flatStart;
    return (2*t*t*t-3*t*t+1)*a.startY+(t*t*t-2*t*t+t)*l*a.slope+(-2*t*t*t+3*t*t)*a.flatY;
  }
  beginApproach() {
    if(this.approach)return;
    const speed=speedForStage(this.stage),flatStart=this.x+speed*.6,flatEnd=flatStart+speed*1.8;
    const startY=ground(flatStart),slope=(ground(flatStart+.1)-ground(flatStart-.1))/.2;
    this.approach={speed,flatStart,flatEnd,startY,slope,flatY:startY+slope*(flatEnd-flatStart)*.45,goalX:this.x+speed*this.remaining};
    // The finale has a safe, level approach; hazards behind the player keep
    // their ordinary collision rules, including a fall already in progress.
    this.holes=this.holes.filter(h=>h.x+h.width<flatStart-20);
    this.rocks=this.rocks.filter(r=>r.x<flatStart-20);
    this.groups=this.groups.filter(g=>g.x<flatEnd);
    this.emit('approach');
  }
  get houseLeft() {return this.approach?this.approach.goalX+this.radius+42/STAGE_ZOOM[this.stage]:null;}
  beginEnding() {
    if(this.ending||this.dead)return;
    if(!this.approach)this.beginApproach();
    this.remaining=0;this.x=this.approach.goalX;this.y=this.ground(this.x)-this.radius;
    this.vy=0;this.onGround=true;this.distance=this.x/10;
    this.ending=Object.freeze({stage:this.stage,count:this.count,peak:this.peak,distance:this.distance,houseLeft:this.houseLeft});
    this.emit('ending',{result:this.ending});
  }
  inHole(x) { return this.holes.some(h=>x>h.x && x<h.x+h.width); }
  // Ground contact is directly below the center; a large cluster must not
  // automatically bridge a gap by sampling its distant outer edges.
  supported(x=this.x) { return !this.inHole(x); }
  collect(n) {
    const previousRadius=this.radius;
    this.count+=n; this.collected+=n; this.peak=Math.max(this.peak,this.count);
    this.radius=radiusFor(this.count);
    // Grow upward around the existing foot position. Growing around the center
    // can put an airborne body below the road just before it lands; the next
    // frame must then reject that landing as a body approaching from below.
    // Preserving the bottom also preserves the depth of a real fall into a gap.
    this.y-=this.radius-previousRadius;
    this.emit('collect',{n});
    let next=this.stage;
    while(next<3 && this.count>=THRESHOLDS[next+1]) next++;
    if(next!==this.stage) {
      this.stage=next; this.stageFlash=2.8; this.emit('stage',{stage:next});
      // Place a guaranteed welcoming formation in the visible road ahead.
      const x=this.x+620+next*150;
      this.addGroup(x,GROUPS[next]);
      this.rocks=this.rocks.filter(r=>Math.abs(r.x-x)>170);
      this.holes=this.holes.filter(h=>!(h.x<x+150&&h.x+h.width>x-150));
    }
  }
  hit() {
    if(this.invincible>0||this.dead) return;
    if(this.count===1) { this.die('障害物にぶつかっちゃった！'); return; }
    const lost=Math.min(this.count-1, Math.max(1,Math.ceil(this.count*.24)));
    this.count-=lost; this.radius=radiusFor(this.count); this.invincible=1.5;
    this.vy=-230; this.onGround=false; this.emit('hit',{lost});
  }
  die(reason) { if(!this.dead){this.dead=true;this.reason=reason;this.emit('dead');} }
  spawn(ahead) {
    if(this.approach||this.ending)return;
    while(this.nextChunk<ahead) {
      const x=this.nextChunk, s=this.stage, r=this.random();
      this.addGroup(x,GROUPS[s]);
      if(x>1250) {
        const offset=180/STAGE_ZOOM[s];
        if(r<.30) this.holes.push({x:x+offset,width:(110+s*20)/STAGE_ZOOM[s]});
        else this.rocks.push({x:x+offset,w:(38+s*6)/STAGE_ZOOM[s],h:(36+s*5)/STAGE_ZOOM[s],kind:r<.65?'rock':'stump',hit:false});
      }
      // More hazards, with enough time between them to land and jump again.
      const jumpFlight=2*Math.sqrt(2*(115+this.radius*.9)/1500);
      const interval=Math.max([1.9,1.7,1.55,1.4][s],jumpFlight+.22)+this.random()*.3;
      this.nextChunk+=speedForStage(s)*interval;
    }
  }
  update(dt,ahead=2200,elapsed=dt) {
    if(this.dead||this.ending) return;
    if(this.remaining<=8)this.beginApproach();
    const beforeRemaining=this.remaining,activeElapsed=Math.min(beforeRemaining,Math.max(0,elapsed));
    this.remaining=Math.max(0,this.remaining-activeElapsed);
    if(this.remaining<=1e-8) {this.beginEnding();return;}
    dt=Math.min(dt,.0334); this.time+=dt; this.intro=this.time<1.65;
    const previousX=this.x,previousBottom=this.y+this.radius;
    this.invincible=Math.max(0,this.invincible-dt); this.stageFlash=Math.max(0,this.stageFlash-dt);
    this.jumpBuffer=Math.max(0,this.jumpBuffer-dt);
    const speed=this.approach?this.approach.speed:speedForStage(this.stage);
    this.x+=this.approach?(this.approach.goalX-this.x)*activeElapsed/beforeRemaining:speed*dt*(this.intro?.45:1); this.distance=this.x/10;
    this.spawn(this.x+ahead);
    this.coyote=this.onGround?.10:Math.max(0,this.coyote-dt);
    if(this.jumpBuffer>0 && this.coyote>0 && !this.intro) {
      this.vy=-Math.sqrt(2*1500*(115+this.radius*.9));
      this.onGround=false; this.coyote=0; this.jumpBuffer=0; this.emit('jump');
    }
    this.vy+=1500*dt; this.y+=this.vy*dt;
    const floor=this.ground(this.x)-this.radius;
    // Airborne bodies may land only when crossing the surface from above.
    // Being near the far bank after falling below it must not snap us back up.
    const landingFromAbove=previousBottom<=this.ground(previousX)+.01 && this.y>=floor;
    if(this.supported() && (this.onGround || landingFromAbove) && this.vy>=0) {
      this.y=floor;this.vy=0;this.onGround=true;
    } else this.onGround=false;
    this.rotation+=speed*dt/Math.max(19,this.radius);
    for(const g of this.groups) {
      if(g.taken||Math.abs(g.x-this.x)>this.radius+90) continue;
      const gy=this.ground(g.x)-18;
      if(Math.hypot(g.x-this.x,gy-this.y)<this.radius+30+Math.sqrt(g.n)*10) {
        g.taken=true; this.collect(g.n);
        if(this.onGround) this.y=this.ground(this.x)-this.radius;
      }
    }
    for(const r of this.rocks) {
      if(r.hit||Math.abs(r.x-this.x)>this.radius+r.w) continue;
      const gy=this.ground(r.x), nx=Math.max(r.x-r.w/2,Math.min(this.x,r.x+r.w/2));
      const ny=Math.max(gy-r.h,Math.min(this.y,gy));
      if(Math.hypot(this.x-nx,this.y-ny)<this.radius*.88) {r.hit=true;this.hit();}
    }
    if(this.y-this.ground(this.x)>340+this.radius) this.die('穴に落ちちゃった！');
    this.groups=this.groups.filter(g=>g.x>this.x-1300);
    this.rocks=this.rocks.filter(r=>r.x>this.x-1300);
    this.holes=this.holes.filter(h=>h.x+h.width>this.x-1600);
  }
}





const ENDING_PHASES=Object.freeze([
  {name:'notice',duration:2.4}, {name:'reveal',duration:1.9},
  {name:'pickup',duration:1.25}, {name:'aim',duration:1.4},
  {name:'charge',duration:7,media:true}, {name:'shot',duration:112/30,media:true},
  {name:'flash',duration:.55},
  {name:'result',duration:Infinity}
]);
const endingBranch=stage=>stage>=3?'collapse':'zanshin';
const noticeFlash=t=>(t>=.65&&t<.92)||(t>=1.20&&t<1.47);
const clamp01=x=>Math.max(0,Math.min(1,x));
const easeOut=x=>1-Math.pow(1-clamp01(x),3);
const whiteFlashOpacity=(phase,t)=>phase==='flash'?easeOut(t/.22):phase==='result'?1-clamp01(t/1.2):0;
function beamLayout(b,t){
  const progress=clamp01(t/(112/30));
  return {size:b.h*(1.38+progress*.22),x:b.x+b.w*.5,y:b.y+b.h*.42,
    beamY:b.y+b.h*.28,impactY:b.y+b.h*.56};
}

class EndingDirector {
  constructor({assets,videos,onPhase,onBlocked,onResult,sound=()=>true}) {
    Object.assign(this,{assets,videos,onPhase,onBlocked,onResult,sound});this.stop();
  }
  stop(){this.active=false;this.paused=false;this.blocked=false;this.index=0;this.t=0;
    for(const v of Object.values(this.videos||{})){v.pause();try{v.currentTime=0;}catch{}}
  }
  start(result,snapshot){this.stop();this.active=true;this.result=Object.freeze({...result});this.snapshot=snapshot;this.enter(0);}
  get phase(){return ENDING_PHASES[this.index];}
  enter(index){
    for(const v of Object.values(this.videos))v.pause();
    this.index=index;this.t=0;this.blocked=false;this.onBlocked(false);
    this.onPhase(this.phase.name);
    if(this.phase.media){const video=this.videos[this.phase.name];video.currentTime=0;this.playMedia();}
    if(this.phase.name==='result')this.onResult(this.result,endingBranch(this.result.stage));
  }
  playMedia(){
    const v=this.videos[this.phase.name];if(!v)return;
    const index=this.index;v.muted=!this.sound();
    const attempt=v.play();
    if(attempt?.then)attempt.then(()=>{if(this.index===index){this.blocked=false;this.onBlocked(false);}}).catch(()=>{
      if(this.active&&this.index===index){this.blocked=true;this.onBlocked(true);}
    });
  }
  retryMedia(){const v=this.videos[this.phase.name];if(v?.error)v.load();this.playMedia();}
  pause(){this.paused=true;for(const v of Object.values(this.videos))v.pause();}
  resume(){this.paused=false;if(this.phase.media&&!this.blocked)this.playMedia();}
  tick(elapsed){
    if(!this.active||this.paused||this.blocked)return;
    if(this.phase.media){
      const v=this.videos[this.phase.name];
      if(v.error){this.blocked=true;this.onBlocked(true);return;}
      this.t=Math.min(v.currentTime,this.phase.duration);
      // The media's clock owns the transition, including under slow decoding.
      if(v.ended||this.t>=this.phase.duration-1e-4)this.enter(this.index+1);
      return;
    }
    this.t+=Math.max(0,elapsed);
    if(this.t>=this.phase.duration)this.enter(this.index+1);
  }
  skip(){if(this.active)this.enter(ENDING_PHASES.length-1);}
  bounds(w,h){const cw=Math.min(w,h*16/9),ch=cw*9/16;return{x:(w-cw)/2,y:(h-ch)/2,w:cw,h:ch};}
  image(c,img,box,zoom=1,focusX=.5,focusY=.5){
    const s=Math.max(box.w/img.width,box.h/img.height)*zoom,iw=img.width*s,ih=img.height*s;
    c.drawImage(img,box.x+(box.w-iw)*focusX,box.y+(box.h-ih)*focusY,iw,ih);
  }
  revealKey(){return this.result.stage>=3?'reveal-large':'reveal-small';}
  draw(c,w,h){
    const b=this.bounds(w,h),p=this.phase.name,t=this.t;
    c.save();c.fillStyle='#050a08';c.fillRect(0,0,w,h);c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip();
    if(p==='notice'){
      if(this.snapshot)c.drawImage(this.snapshot,0,0,w,h);
      c.globalAlpha=clamp01(t/.5);this.image(c,this.assets.notice,b,1.015);c.globalAlpha=1;
      if(noticeFlash(t)){
        const x=b.x+b.w*.572,y=b.y+b.h*.175,s=b.h*.04;
        c.save();c.translate(x,y);c.strokeStyle='#fff5a5';c.shadowColor='#ffab22';c.shadowBlur=s*.5;c.lineWidth=Math.max(4,s*.22);c.lineCap='round';
        for(const [a,z] of [[-.9,1.35],[0,1.7],[.85,1.35]]){c.save();c.rotate(a);c.beginPath();c.moveTo(0,-s*.5);c.lineTo(0,-s*z);c.stroke();c.restore();}c.restore();
      }
    }else if(p==='reveal'){
      this.image(c,this.assets[this.revealKey()],b,1+Math.min(t,2)*.015);
    }else if(p==='pickup'||p==='aim'){
      this.image(c,this.assets[this.revealKey()],b);c.fillStyle='#000a';c.fillRect(b.x,b.y,b.w,b.h);
      const slide=easeOut(t/.26);
      if(p==='pickup'){
        const x=b.x+b.w*(.09-(1-slide)*.6),pw=b.w*.42;
        c.save();c.beginPath();c.moveTo(x+b.w*.045,b.y);c.lineTo(x+pw,b.y);c.lineTo(x+pw-b.w*.045,b.y+b.h);c.lineTo(x,b.y+b.h);c.closePath();c.clip();
        this.image(c,this.assets.pickup,{x,y:b.y,w:pw,h:b.h},1,.61,.5);c.restore();
        c.strokeStyle='#e7fff2';c.lineWidth=4;c.beginPath();c.moveTo(x+pw,b.y);c.lineTo(x+pw-b.w*.045,b.y+b.h);c.stroke();
      }else{
        const y=b.y+b.h*.24,ph=b.h*.54,x=b.x+(1-slide)*b.w;
        c.save();c.beginPath();c.moveTo(x,y+b.h*.035);c.lineTo(x+b.w,y);c.lineTo(x+b.w,y+ph-b.h*.035);c.lineTo(x,y+ph);c.closePath();c.clip();
        this.image(c,this.assets.aim,{x,y,w:b.w,h:ph},1,.5,.45);c.restore();
        c.strokeStyle='#e7fff2';c.lineWidth=4;c.beginPath();c.moveTo(x,y+b.h*.035);c.lineTo(x+b.w,y);c.moveTo(x,y+ph);c.lineTo(x+b.w,y+ph-b.h*.035);c.stroke();
      }
    }else if(p==='charge'){
      const v=this.videos.charge;
      if(v.readyState>=2)c.drawImage(v,b.x,b.y,b.w,b.h);
    }else if(p==='shot'||p==='flash'){
      const hitT=p==='flash'?112/30:t,v=this.videos.shot,layout=beamLayout(b,hitT);
      const {size}=layout,sx=Math.sin(hitT*205)*b.w*.0048,sy=Math.cos(hitT*179)*b.h*.009;
      c.fillStyle='#06120c';c.fillRect(b.x,b.y,b.w,b.h);
      c.save();c.translate(layout.x+sx,layout.y+sy);c.rotate(Math.sin(hitT*123)*.007);
      c.shadowColor='#48ffab';c.shadowBlur=b.h*.035;
      c.drawImage(this.assets['hit-cluster'],-size/2,-size/2,size,size);c.restore();
      if(v.readyState>=2){c.save();c.globalCompositeOperation='screen';c.drawImage(v,b.x,layout.beamY,b.w,b.h);c.restore();}
      if(hitT>.18&&hitT<2.9){c.fillStyle=`rgba(184,255,218,${.035+.06*Math.max(0,Math.sin(hitT*49))})`;c.fillRect(b.x,b.y,b.w,b.h);}
    }else if(p==='result'){
      const img=this.assets[endingBranch(this.result.stage)];this.image(c,img,b);
    }
    c.restore();
  }
}


// One music channel with independent effect tails. The beam is synchronized inside
// shot.mp4, so pausing/seeking the effect also pauses/seeks its sound.
class Soundtrack {
  constructor({title,play,battle,explosion,clear,gameover,onNeedsGesture=()=>{}}) {
    this.tracks=Object.fromEntries(Object.entries({title,play,battle}).filter(([,media])=>media));
    this.effects=Object.fromEntries(Object.entries({explosion,clear,gameover}).filter(([,media])=>media));this.onNeedsGesture=onNeedsGesture;
    this.enabled=true;this.paused=false;this.track=null;this.activeEffects=new Set();this.pendingResult=null;this.needsGesture=false;
    for(const media of Object.values(this.tracks))media.loop=true;
    title.volume=.5;play.volume=.30;if(battle)battle.volume=.4;
    for(const [key,media] of Object.entries(this.effects)){
      media.loop=false;media.volume=key==='explosion'?1:.8;
      media.addEventListener('ended',()=>{this.activeEffects.delete(key);});
    }
    this.pending=new Map();
  }
  wanted(media){return !this.paused&&(this.tracks[this.track]===media||[...this.activeEffects].some(key=>this.effects[key]===media));}
  tryPlay(media){
    if(!this.wanted(media)||!media.paused||this.pending.has(media))return;
    const attempt=Promise.resolve(media.play());this.pending.set(media,attempt);
    attempt.then(()=>{
      if(!this.wanted(media)){media.pause();return;}
      this.needsGesture=false;this.onNeedsGesture(false);
    }).catch(()=>{
      if(this.wanted(media)){this.needsGesture=true;this.onNeedsGesture(true);}
    }).finally(()=>{if(this.pending.get(media)===attempt)this.pending.delete(media);});
  }
  apply(){
    for(const media of [...Object.values(this.tracks),...Object.values(this.effects)]){
      media.muted=!this.enabled;
      if(this.wanted(media))this.tryPlay(media);else media.pause();
    }
  }
  music(track,restart=false){
    const changed=this.track!==track;this.track=track;this.paused=false;
    for(const [key,media] of Object.entries(this.tracks)){
      if(key!==track||changed||restart){media.pause();media.currentTime=0;}
    }
    this.needsGesture=false;this.onNeedsGesture(false);this.apply();
  }
  explode(){this.stopEffect();this.activeEffects.add('explosion');this.effects.explosion.currentTime=0;this.apply();}
  queueResult(kind){this.pendingResult=kind;}
  revealResult(time){if(this.pendingResult&&time>=1.2&&!this.paused){const kind=this.pendingResult;this.pendingResult=null;this.playResult(kind);}}
  playResult(kind){
    this.pendingResult=null;
    for(const key of ['clear','gameover']){const media=this.effects[key];if(media){media.pause();media.currentTime=0;}this.activeEffects.delete(key);}
    if(this.effects[kind]){this.activeEffects.add(kind);this.apply();}
  }
  stopEffect(){this.pendingResult=null;this.activeEffects.clear();for(const media of Object.values(this.effects)){media.pause();media.currentTime=0;}}
  pause(){this.paused=true;this.apply();}
  resume(){this.paused=false;this.apply();}
  setEnabled(enabled){this.enabled=enabled;this.apply();}
  retryFromGesture(){this.apply();}
}


const $=s=>document.querySelector(s), canvas=$('#game'),ctx=canvas.getContext('2d');
const names=['草原さんぽ','仲間と大行進','丘をこえて','どこまでも、ごろごろ'];
const assets={}, bgTiles={}, keys=['front','right','trip','roll','walk1','walk2','walk3','walk4','stage1','stage2','stage3','stage4','house','notice','reveal-small','reveal-large','pickup','aim','hit-cluster','collapse','zanshin'];
const game=new Game(); let mode='title',loaded=false,W=innerWidth,H=innerHeight,dpr=1,last=0,clock=0;
let scale=1,camX=0,camY=0,bgCurrent=0,bgPrevious=0,bgMix=1,shake=0,score=0;
let mass=null,massCount=-1,particles=[],labels=[],bannerUntil=0,best=0,sound=true,audio=null;

const previewStage=Number(new URLSearchParams(location.search).get('endingPreview'));
const isEndingPreview=previewStage>=1&&previewStage<=4;
let resumeMode='play';
const effectVideos={charge:$('#chargeVideo'),shot:$('#shotVideo')};
const soundtrack=new Soundtrack({title:$('#titleMusic'),play:$('#playMusic'),battle:$('#battleMusic'),explosion:$('#explosionSound'),clear:$('#clearSound'),gameover:$('#gameoverSound'),
 onNeedsGesture:blocked=>{$('#musicStart').hidden=!(blocked&&sound&&mode==='title');}
});
const director=new EndingDirector({assets,videos:effectVideos,sound:()=>sound,
 onPhase:name=>{
   document.body.dataset.endingPhase=name;
   $('#cinematicStatus').textContent=({notice:'ずん子が気づいた',reveal:'迫るケダマキマキ',pickup:'弓矢を拾う',aim:'狙いを定める',charge:'力を溜める',shot:'命中',flash:'爆発',result:'結果'})[name];
   $('#skipEnding').hidden=name==='result'||name==='flash';
   if(name==='charge')soundtrack.music(null);
   if(name==='flash')soundtrack.explode();
 },
 onBlocked:blocked=>{$('#mediaGate').hidden=!blocked;},
 onResult:showFinalResult
});
function stopCinema(){director.stop();soundtrack.stopEffect();$('#whiteFlash').hidden=true;document.body.classList.remove('cinematic');delete document.body.dataset.endingPhase;$('#endingResults').hidden=true;$('#skipEnding').hidden=true;$('#mediaGate').hidden=true;}
function beginCinema(result){
 const snapshot=document.createElement('canvas');snapshot.width=canvas.width;snapshot.height=canvas.height;snapshot.getContext('2d').drawImage(canvas,0,0);
 mode='cinematic';overlay(null);document.body.classList.add('cinematic');$('#banner').classList.remove('show');
 director.start(result,snapshot);
}
function showFinalResult(result,branch){
 const large=branch==='collapse',record=result.peak>best;
 soundtrack.queueResult(large?'clear':'gameover');
 if(record&&!isEndingPreview){best=result.peak;try{localStorage.setItem('kedamaki-best',best);}catch{}}
 $('#endingResults').hidden=false;$('#endingResults').className='endingResults '+branch;
 $('#finalEyebrow').textContent=large?'東北家、倒壊。':'東北家は守られた。';
 $('#finalHeadline').textContent=large?'SCORE':'全滅';
 $('#finalScore').textContent=result.peak.toLocaleString();
 $('#finalUnits').textContent='匹';
 $('#finalDetail').textContent=`到達ステージ ${result.stage+1} / 4　・　終了時 ${result.count}匹　・　${Math.floor(result.distance)} m`;
 $('#finalRecord').textContent=isEndingPreview?'演出プレビュー':record?'最高記録、更新！':`自己最高 ${best.toLocaleString()}匹`;
}
function previewEnding(){
 if(!isEndingPreview)return;
 const n=[1,12,40,100][previewStage-1];if(n>1)game.collect(n-1);game.drain();
 game.groups=[];game.rocks=[];game.holes=[];game.nextChunk=1e10;game.time=TIME_LIMIT;game.intro=false;
 game.beginEnding();bgCurrent=game.stage;bgPrevious=game.stage;events();
}

try{best=Number(localStorage.getItem('kedamaki-best'))||0;sound=localStorage.getItem('kedamaki-sound')!=='off';}catch{}
$('#bestStart').textContent=best; $('#sound').setAttribute('aria-pressed',String(sound));
$('#sound').setAttribute('aria-label',sound?'サウンドオン':'サウンドオフ');soundtrack.setEnabled(sound);
function resize(){W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);canvas.style.width=W+'px';canvas.style.height=H+'px';ctx.setTransform(dpr,0,0,dpr,0,0);}
addEventListener('resize',resize);resize();
function audioReady(){soundtrack.retryFromGesture();if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(AC)audio=new AC();}if(audio?.state==='suspended')audio.resume().catch(()=>{});}
function tone(kind){if(!sound||!audio)return;const t=audio.currentTime;
 const patterns={collect:[[740,0,.06],[1050,.05,.10]],jump:[[330,0,.08],[510,.04,.12]],hit:[[170,0,.12],[105,.08,.18]],stage:[[523,0,.12],[659,.12,.12],[784,.24,.12],[1047,.36,.24]],dead:[[370,0,.12],[294,.13,.12],[196,.27,.3]]};
 for(const [f,delay,len] of patterns[kind]||[]){const o=audio.createOscillator(),g=audio.createGain();o.type=kind==='hit'?'triangle':'sine';o.frequency.setValueAtTime(f,t+delay);g.gain.setValueAtTime(0,t+delay);g.gain.linearRampToValueAtTime(.09,t+delay+.008);g.gain.exponentialRampToValueAtTime(.001,t+delay+len);o.connect(g);g.connect(audio.destination);o.start(t+delay);o.stop(t+delay+len+.02);}}
function overlay(card){$('#overlay').classList.toggle('hidden',!card);for(const id of ['startCard','endCard','pauseCard'])$('#'+id).hidden=card!==id;}
function reset(){stopCinema();game.reset();massCount=-1;particles=[];labels=[];scale=Math.min(1,W/750);camX=game.x-W*.28/scale;camY=game.ground(game.x)-H*.72/scale;bgCurrent=0;bgPrevious=0;bgMix=1;score=0;shake=0;$('#banner').classList.remove('show');document.body.classList.remove('title');mode='play';soundtrack.music('play',true);$('#musicStart').hidden=true;last=performance.now();overlay(null);$('#pause').textContent='Ⅱ';$('#endTitle').textContent='ころりん、おしまい。';updateHud();audioReady();previewEnding();}
function title(){stopCinema();mode='title';soundtrack.music('title',true);document.body.classList.add('title');overlay('startCard');$('#bestStart').textContent=best;$('#banner').classList.remove('show');}
function pause(){
 if(mode==='play'||mode==='cinematic'){resumeMode=mode;if(mode==='cinematic')director.pause();soundtrack.pause();mode='paused';overlay('pauseCard');$('#pause').textContent='▶';}
 else if(mode==='paused'){mode=resumeMode;overlay(null);$('#pause').textContent='Ⅱ';last=performance.now();if(mode==='cinematic')director.resume();soundtrack.resume();}
}
function jump(){if(mode==='play'){audioReady();game.jump();}}
$('#start').onclick=reset;$('#retry').onclick=reset;$('#restart').onclick=reset;$('#back').onclick=title;$('#pause').onclick=pause;$('#resume').onclick=pause;
$('#sound').onclick=()=>{sound=!sound;audioReady();$('#sound').setAttribute('aria-pressed',String(sound));$('#sound').setAttribute('aria-label',sound?'サウンドオン':'サウンドオフ');soundtrack.setEnabled(sound);try{localStorage.setItem('kedamaki-sound',sound?'on':'off');}catch{}for(const v of Object.values(effectVideos))v.muted=!sound;$('#musicStart').hidden=!(soundtrack.needsGesture&&sound&&mode==='title');if(sound)tone('collect');};
$('#jump').addEventListener('pointerdown',e=>{e.preventDefault();jump();});
canvas.addEventListener('pointerdown',e=>{e.preventDefault();jump();});
addEventListener('keydown',e=>{if(['Space','ArrowUp','KeyW'].includes(e.code)){if(mode!=='play')return;e.preventDefault();if(!e.repeat)jump();}else if(['Escape','KeyP'].includes(e.code)){e.preventDefault();pause();}});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&(mode==='play'||mode==='cinematic'))pause();
 else if(mode==='title'){if(document.hidden)soundtrack.pause();else soundtrack.resume();}
});
$('#musicStart').onclick=()=>{audioReady();};
// A gesture also unlocks title music when autoplay was blocked.
addEventListener('pointerdown',()=>{if(mode==='title')soundtrack.retryFromGesture();},{capture:true});
addEventListener('keydown',()=>{if(mode==='title')soundtrack.retryFromGesture();},{capture:true});
function updateHud(){
 const seconds=Math.max(0,Math.ceil(game.remaining));
 $('#remaining').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 $('#timerBox').classList.toggle('urgent',seconds<=10);
 $('#speedLabel').textContent='速度 '+STAGE_SPEED[game.stage]+'倍';
 $('#count').textContent=game.count.toLocaleString();$('#stageLabel').textContent=names[game.stage];$('#stageNumber').textContent=`STAGE ${game.stage+1} / 4`;
 const next=THRESHOLDS[game.stage+1],base=THRESHOLDS[game.stage];
 $('#progress').style.width=(next?Math.max(0,Math.min(100,(game.count-base)/(next-base)*100)):100)+'%';
 $('#nextLabel').textContent=next?`${next}匹で視野が広がる！`:`まだまだ巻き込もう！ 最高 ${Math.max(best,game.peak).toLocaleString()}匹`;
}
function announce(stage){$('#banner').innerHTML=`STAGE ${stage+1}　${names[stage]}<small>スピード ${STAGE_SPEED[stage]}倍！ ${GROUPS[stage]}匹の仲間が待っている</small>`;$('#banner').classList.add('show');bannerUntil=clock+3.3;}
function end(){mode='end';soundtrack.music(null);soundtrack.playResult('gameover');const timedOut=game.reason==='タイムアップ！';$('#endTitle').textContent=timedOut?'タイムアップ！':'ころりん、おしまい。';const record=game.peak>best;if(record){best=game.peak;try{localStorage.setItem('kedamaki-best',best);}catch{}}
 $('#endEyebrow').textContent=record?'最高記録、更新！':'おつかれさま！';$('#reason').textContent=timedOut?'80秒間で、どこまで大きくなれたかな？':game.reason;$('#resultCount').textContent=game.peak.toLocaleString();$('#resultDetail').textContent=`ステージ ${game.stage+1} / 4　・　${Math.floor(game.distance)} m ころがったよ`;
 overlay('endCard');$('#banner').classList.remove('show');}
function events(){for(const e of game.drain()){if(e.type!=='dead')tone(e.type);
 if(e.type==='collect'){labels.push({x:e.x,y:e.y-game.radius,text:'+'+e.n,life:1,color:'#fff9b9'});for(let i=0;i<Math.min(e.n,8);i++)particles.push({x:e.x,y:e.y,vx:(Math.random()-.5)*190,vy:-110-Math.random()*150,life:.55,max:.55,kind:'spark'});}
 if(e.type==='hit'){shake=.27;labels.push({x:e.x,y:e.y-game.radius,text:'−'+e.lost,life:1.4,color:'#ffefe3'});for(let i=0;i<Math.min(e.lost,18);i++)particles.push({x:e.x,y:e.y,vx:-120-Math.random()*230,vy:-140-Math.random()*220,life:1.2,max:1.2,kind:'kedama',angle:Math.random()*6.28});}
 if(e.type==='stage'){bgPrevious=bgCurrent;bgCurrent=e.stage;bgMix=0;announce(e.stage);}
 if(e.type==='approach'){soundtrack.music('battle',true);$('#banner').innerHTML='この先、東北家。';$('#banner').classList.add('show');bannerUntil=clock+2;}
 if(e.type==='ending')beginCinema(e.result);
 if(e.type==='dead')end();
 }updateHud();}
function sprite(c,img,x,y,size,angle=0,sx=1,sy=1){if(!img)return;c.save();c.translate(x,y);c.rotate(angle);c.scale(sx,sy);const ratio=img.width/img.height;let w=size,h=size;if(ratio>1)h=size/ratio;else w=size*ratio;c.drawImage(img,-w/2,-h/2,w,h);c.restore();}
function rebuildMass(){
 if(massCount===game.count)return;massCount=game.count;const r=game.radius,side=Math.min(2048,Math.ceil((r+27)*2)),factor=side/((r+27)*2);
 mass=document.createElement('canvas');mass.width=side;mass.height=side;const c=mass.getContext('2d');c.scale(factor,factor);c.translate(r+27,r+27);
 const visible=Math.min(game.count,1800),spread=game.count>1800?Math.sqrt(game.count/1800):1;
 if(game.count>7){c.fillStyle='#efb647';c.beginPath();c.arc(0,0,Math.max(0,r-18),0,Math.PI*2);c.fill();}
 for(let i=visible-1;i>=0;i--){const a=i*2.3999632297,rad=i?13*Math.sqrt(i)*spread:0;
 sprite(c,assets.roll,Math.cos(a)*rad,Math.sin(a)*rad,39*spread,a*.7-Math.PI/2);}
}
function backgroundLayer(stage,alpha){if(alpha<=0)return;const img=bgTiles['stage'+(stage+1)];if(!img)return;
 ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle='#9ddff3';ctx.fillRect(0,0,W,H);
 // Small overlap and crossfade conceal the repeating panorama's edge.
 const bh=H,bw=bh*img.width/img.height,overlap=bw*.09,step=bw-overlap;
 const offset=((mode==='title'?clock*7:game.x*scale*.085)%step+step)%step;
 for(let x=-offset-step;x<W+step;x+=step){ctx.drawImage(img,x,0,bw,bh);}
 ctx.restore();}
function rounded(c,x,y,w,h,r=10){c.beginPath();c.roundRect(x,y,w,h,r);}
function drawTerrain(){const left=camX-80/scale,right=camX+(W+80)/scale,holes=game.holes.filter(h=>h.x+h.width>left&&h.x<right).sort((a,b)=>a.x-b.x);
 let segments=[],start=left;for(const h of holes){segments.push([start,Math.max(start,h.x)]);start=Math.max(start,h.x+h.width);}segments.push([start,right]);
 const bottom=camY+(H+200)/scale;
 for(const [a,b] of segments){if(b<=a)continue;ctx.beginPath();ctx.moveTo(a,game.ground(a));for(let x=a+15;x<b;x+=15)ctx.lineTo(x,game.ground(x));ctx.lineTo(b,game.ground(b));ctx.lineTo(b,bottom);ctx.lineTo(a,bottom);ctx.closePath();ctx.fillStyle='#a97545';ctx.fill();
 ctx.save();ctx.clip();ctx.globalAlpha=.24;ctx.fillStyle='#684529';for(let x=Math.floor(a/63)*63;x<b;x+=63){const y=game.ground(x)+46+(Math.sin(x*17)*.5+.5)*100;ctx.beginPath();ctx.ellipse(x,y,5+3*Math.sin(x),3,0,0,6.28);ctx.fill();}ctx.restore();
 ctx.beginPath();ctx.moveTo(a,game.ground(a));for(let x=a+12;x<b;x+=12)ctx.lineTo(x,game.ground(x));ctx.lineTo(b,game.ground(b));ctx.strokeStyle='#6c9d3b';ctx.lineWidth=15;ctx.stroke();ctx.strokeStyle='#9dcc4f';ctx.lineWidth=5;ctx.stroke();
 }
}
function speech(x,y,text){ctx.save();ctx.font='bold 15px "Yu Gothic",sans-serif';const w=ctx.measureText(text).width+28;rounded(ctx,x-w/2,y-31,w,32,12);ctx.fillStyle='#fffef2';ctx.fill();ctx.strokeStyle='#5c7551';ctx.lineWidth=1.3;ctx.stroke();ctx.beginPath();ctx.moveTo(x-5,y+1);ctx.lineTo(x,y+8);ctx.lineTo(x+6,y);ctx.fill();ctx.fillStyle='#365531';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y-15);ctx.restore();}
function drawGroup(g){const size=36,rows=Math.round((Math.sqrt(8*g.n+1)-1)/2),base=game.ground(g.x)-18;
 let index=0;for(let row=0;row<rows;row++)for(let col=0;col<=row&&index<g.n;col++,index++){
 const xx=g.x+(col-row/2)*28,yy=base-(rows-1-row)*26,bob=Math.sin(clock*4+g.phase)*.04;
 sprite(ctx,assets.front,xx,yy,size,0,1-bob*.3,1+bob);}
 if(g.n>1&&Math.abs(g.x-game.x)<game.radius+750+game.stage*150){
   const sx=(g.x-camX)*scale,sy=(base-rows*26-camY)*scale;
   ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);speech(sx,sy,PHRASES[g.stage]);ctx.restore();}
}
function drawRock(r){const y=game.ground(r.x),w=r.w,h=r.h;ctx.save();ctx.translate(r.x,y);
 if(r.hit)ctx.globalAlpha=.45;
 if(r.kind==='stump'){ctx.fillStyle='#855331';rounded(ctx,-w/2,-h,w,h,4);ctx.fill();ctx.fillStyle='#d9b879';ctx.beginPath();ctx.ellipse(0,-h,w/2,7,0,0,6.28);ctx.fill();ctx.strokeStyle='#ac8857';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,-h,w*.27,3.5,0,0,6.28);ctx.stroke();ctx.strokeStyle='#613c26';ctx.beginPath();ctx.moveTo(-w*.2,-h+14);ctx.lineTo(-w*.18,-5);ctx.moveTo(w*.22,-h+10);ctx.lineTo(w*.16,-9);ctx.stroke();}
 else{ctx.beginPath();ctx.moveTo(-w*.55,0);ctx.lineTo(-w*.43,-h*.6);ctx.lineTo(-w*.1,-h);ctx.lineTo(w*.3,-h*.85);ctx.lineTo(w*.54,-h*.3);ctx.lineTo(w*.48,0);ctx.closePath();ctx.fillStyle='#7c8c8c';ctx.fill();ctx.strokeStyle='#5e7172';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.moveTo(-w*.1,-h+3);ctx.lineTo(w*.02,-h*.48);ctx.lineTo(w*.45,-h*.3);ctx.strokeStyle='#a9bab2';ctx.lineWidth=3;ctx.stroke();}
 ctx.restore();}
function drawHouse(){
 if(!game.approach||!assets.house)return;
 // Keep the house legible even after a large camera pullback.
 const image=assets.house,left=game.houseLeft,width=.88*Math.min(620,Math.max(390,W*.52))/Math.max(scale,.12),height=width*image.height/image.width;
 const baseline=game.ground(left);
 ctx.drawImage(image,left,baseline-height,width,height);
}
function drawPlayer(){ctx.save();ctx.translate(game.x,game.y);if(game.invincible>0&&Math.floor(clock*14)%2===0)ctx.globalAlpha=.5;
 if(game.intro){const t=game.time;if(t<1.1){const frame=1+Math.floor(t*8)%4;sprite(ctx,assets['walk'+frame],0,-3,52);}else if(t<1.38){sprite(ctx,assets.trip,0,0,52);}else sprite(ctx,assets.roll,0,0,52);}
 else{rebuildMass();ctx.rotate(game.rotation);const ext=game.radius+27;ctx.drawImage(mass,-ext,-ext,ext*2,ext*2);}ctx.restore();}
function drawTitle(){const x=W<760?W*.78:W*.76,y=H*(W<760?.18:.53),sz=W<760?W*.27:Math.min(W*.30,H*.59);ctx.save();ctx.globalAlpha=W<760?.88:1;
 sprite(ctx,assets.front,x,y+Math.sin(clock*2)*8,sz,Math.sin(clock)*.04);ctx.restore();
 if(W>760){for(let i=0;i<3;i++)sprite(ctx,assets.front,W*(.6+i*.12),H*.82+Math.sin(clock*3+i)*4,34+i*8,0);}}
function render(dt){
 if(mode==='cinematic'&&director.active&&director.phase.name==='result')soundtrack.revealResult(director.t);
 const white=director.active?whiteFlashOpacity(director.phase.name,director.t):0;
 $('#whiteFlash').hidden=white<=0;$('#whiteFlash').style.opacity=white;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
 if(!loaded){ctx.fillStyle='#a7dded';ctx.fillRect(0,0,W,H);return;}
 backgroundLayer(bgPrevious,1);if(bgCurrent!==bgPrevious)backgroundLayer(bgCurrent,bgMix);
 if(mode==='title'){drawTitle();return;}
 if(mode==='cinematic'){director.draw(ctx,W,H);return;}
 const viewport=Math.max(.6,Math.min(1,W/900)),target=Math.min(STAGE_ZOOM[game.stage],105/game.radius)*viewport;
 scale+=(target-scale)*(1-Math.exp(-dt*1.7));
 const tx=game.x-W*.28/scale,ty=game.ground(game.x)-H*.72/scale;
 camX+=(tx-camX)*(1-Math.exp(-dt*8));camY+=(ty-camY)*(1-Math.exp(-dt*5));
 ctx.save();if(shake>0)ctx.translate((Math.random()-.5)*9,(Math.random()-.5)*7);ctx.scale(scale,scale);ctx.translate(-camX,-camY);
 drawTerrain();for(const r of game.rocks)if(r.x>camX-100&&r.x<camX+W/scale+100)drawRock(r);
 for(const g of game.groups)if(!g.taken&&g.x>camX-100&&g.x<camX+W/scale+100)drawGroup(g);
 drawHouse();drawPlayer();
 for(const p of particles){ctx.save();ctx.globalAlpha=Math.max(0,p.life/p.max);if(p.kind==='kedama')sprite(ctx,assets.roll,p.x,p.y,38,p.angle+clock*8);else{ctx.fillStyle='#fff2a2';ctx.beginPath();ctx.arc(p.x,p.y,4,0,6.28);ctx.fill();}ctx.restore();}
 ctx.restore();
 for(const l of labels){ctx.save();ctx.globalAlpha=Math.min(1,l.life*2);ctx.font='900 28px "Yu Gothic",sans-serif';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#6c713b';const x=(l.x-camX)*scale,y=(l.y-camY)*scale;ctx.strokeText(l.text,x,y);ctx.fillStyle=l.color;ctx.fillText(l.text,x,y);ctx.restore();}
}
function frame(t){const elapsed=Math.max(0,(t-last)/1000)||.016,dt=Math.min(elapsed,.034);last=t;if(mode!=='paused'){clock+=dt;bgMix=Math.min(1,bgMix+dt*.8);shake=Math.max(0,shake-dt);
 if(mode==='play'){const ahead=(W+250)/Math.max(scale,.1);game.update(dt,ahead,elapsed);events();}
 else if(mode==='cinematic')director.tick(elapsed);
 for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=500*dt;}particles=particles.filter(p=>p.life>0);
 for(const l of labels){l.life-=dt;l.y-=38*dt;}labels=labels.filter(l=>l.life>0);
 if(clock>bannerUntil)$('#banner').classList.remove('show');render(dt);
 }requestAnimationFrame(frame);}
Promise.all(keys.map(key=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{assets[key]=img;resolve();};img.onerror=reject;img.src='assets/'+key+'.webp';}))).then(async()=>{
 await Promise.all(Object.values(effectVideos).map(v=>v.readyState>=2?Promise.resolve():new Promise((resolve,reject)=>{v.addEventListener('loadeddata',resolve,{once:true});v.addEventListener('error',reject,{once:true});v.load();})));
 for(let i=1;i<=4;i++){const key='stage'+i,img=assets[key],tile=document.createElement('canvas');tile.width=img.width;tile.height=img.height;const c=tile.getContext('2d');c.drawImage(img,0,0);c.globalCompositeOperation='destination-in';const fade=c.createLinearGradient(0,0,tile.width*.09,0);fade.addColorStop(0,'transparent');fade.addColorStop(1,'black');c.fillStyle=fade;c.fillRect(0,0,tile.width,tile.height);bgTiles[key]=tile;}
 loaded=true;$('#start').disabled=false;$('#start').textContent=isEndingPreview?'演出を確認する':'ころがりはじめる';
}).catch(()=>{$('#loadError').hidden=false;});
title();requestAnimationFrame(frame);
// Read-only state is useful for checking a run without changing gameplay.
window.kedamakiState=()=>({mode,count:game.count,peak:game.peak,stage:game.stage+1,distance:game.distance,remaining:game.remaining,speedMultiplier:STAGE_SPEED[game.stage],onGround:game.onGround,reason:game.reason,cinematicPhase:director.active?director.phase.name:null,cinematicTime:director.t,endingBranch:game.ending?endingBranch(game.ending.stage):null,mediaBlocked:director.blocked});


$('#finalRetry').onclick=reset;$('#finalBack').onclick=title;
$('#skipEnding').onclick=()=>{soundtrack.stopEffect();director.skip();};
$('#mediaContinue').onclick=()=>director.retryMedia();

$('#cinematicPause').onclick=pause;

})();
