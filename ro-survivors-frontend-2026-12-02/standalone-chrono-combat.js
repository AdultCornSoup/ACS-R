import { CHRONO_JOB, CHRONO_FIELD, CHRONO_WHEEL, CHRONO_CHIME, CHRONO_GUARD } from "./standalone-chrono-talents.js";
const state = new WeakMap();
const withoutRanks = Object.freeze({});
export const chronoRank = (g,key) => (g.loadout?.chronoRanks ?? withoutRanks)[key] ?? 0;
const alive = g=>!g.player.dead && g.state!=="over" && g.state!=="cutscene";
export const chronoRun = g=>g.classDef?.id===CHRONO_JOB && !g.coop && !g.pvp && !g.guildWar;
const pt = o=>({x:o.x,y:o.y});
const dist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const unique = list=>[...new Set(list)];
const valid = (g,from,e)=>!e.dead && !e.removed && !(e.hiddenUntil>g.time) &&
  (!g.walk || g.walk.lineClear(from.x,from.y,e.x,e.y));
const ordinary = e=>!e.def?.boss && !e.elite;
const around = (g,p,r)=>unique(g.enemiesInRadius(p.x,p.y,r)).filter(e=>dist(p,e)<=r+1e-8 && valid(g,p,e));
const get = game=>{let s=state.get(game);if(!s){s={};state.set(game,s)}return s;};
const wearing = (game,id)=>game.weapons?.some(w=>w.id===id)&&!game.disabledSkills?.has(id);
const markOwners = new WeakMap();
const weakened = new WeakMap();
export const chronoOutgoing = (enemy,time)=>{
  const stamp=enemy && weakened.get(enemy);
  return stamp?.until>time ? stamp.value : 0;
};
export function chronoFieldSlow(enemy,time) {
  const zone=markOwners.get(enemy);
  if(!zone||get(zone.game).zone!==zone||zone.until<=time||enemy.def?.boss||dist(zone,enemy)>zone.radius||
     !valid(zone.game,zone,enemy)) return 1;
  return ordinary(enemy)&&zone.linger&&time<zone.start+.5 ? .65 : .8;
}
export function chronoLeaveMark(game,point,fx) {
  if(!chronoRun(game)||!wearing(game,CHRONO_FIELD))return;
  const s=get(game);
  if(s.mark?.until>game.time)return;
  const arm=game.time+.4;
  const life=1.8+.25*Math.max(0,chronoRank(game,"mark")-1);
  s.mark={...point,arm,until:arm+life};
  fx?.mark(game,s.mark);
}
export function chronoPawBonus(game,enemy,consume=true) {
  let bonus=.04*chronoRank(game,"tip");
  const zone=get(game).zone;
  if(!zone||zone.until<=game.time||dist(zone,enemy)>zone.radius||(!consume&&!valid(game,zone,enemy)))return bonus;
  bonus+=.05*chronoRank(game,"edge");
  if(!zone.first){if(consume)zone.first=true;bonus+=.06*chronoRank(game,"heavy");}
  if(!zone.firstElite&&(enemy.elite||enemy.def?.boss)){
    if(consume)zone.firstElite=true;
    bonus+=.2*chronoRank(game,"hunt");
  }
  return bonus;
}
export function chronoCombatFx({ Graphics, Sprite, atlas }) {
  const cache=new WeakMap();
  const sheetFrame=(id,i,w,h,cols)=>{
    const base=atlas?.(id);
    if(!base?.source||!base.frame||!Sprite)return null;
    let map=cache.get(base);
    if(!map){map=new Map();cache.set(base,map);}
    if(!map.has(i)){
      map.set(i,new base.constructor({source:base.source,frame:new base.frame.constructor(
        base.frame.x+(i%cols)*w,base.frame.y+Math.floor(i/cols)*h,w,h)}));
    }
    return map.get(i);
  };
  const draw=(game,ms,update)=>{
    if(!Graphics||!game.fxRoom())return;
    const view=new Graphics(); let t=0;
    const redraw=()=>{view.clear();update(view,t);};
    redraw();
    game.addFx({view,update(dt){t+=dt;if(t>=ms||!alive(game))return true;redraw();return false;}});
  };
  const animate=(game,id,center,w,h,cols,count,ms,stretch=1,start=0,visible=()=>true)=>{
    if(!game.fxRoom())return;
    const frame=sheetFrame(id,start,w,h,cols);
    if(!frame)return;
    const view=new Sprite(frame);view.anchor.set(.5);view.scale.set(stretch);
    let t=0;
    const place=()=>{const pos=typeof center==="function"?center():center;view.position.set(pos.x,pos.y);};
    place();
    game.addFx({view,update(dt){
      if(!visible()||!alive(game)||(t+=dt)>=ms)return true;
      place();view.texture=sheetFrame(id,start+Math.min(count-1,Math.floor(t*count/ms)),w,h,cols);return false;
    }});
  };
  return {
    claw(game,enemy){animate(game,"chrono_hit_fx",{x:enemy.x,y:enemy.y-15},24,24,2,2,100);},
    mark(game,mark){
      draw(game,(mark.until-game.time)*1000,(v,t)=>{
        if(get(game).mark!==mark)return;
        const alpha=t<400?.35+t/1000:.72;
        v.ellipse(mark.x,mark.y,9,5).stroke({color:0xf2c269,width:2,alpha});
        v.moveTo(mark.x-2,mark.y+1).lineTo(mark.x+2,mark.y-1).stroke({color:0xffebad,width:2,alpha});
      });
    },
    field(game,zone){
      draw(game,(zone.until-game.time)*1000,(v,t)=>{
        const a=.45+.16*Math.sin(t/150);
        v.circle(zone.x,zone.y,zone.radius).fill({color:0x397790,alpha:.10}).stroke({color:0x6cddd7,width:2,alpha:a});
      });
      // The atlas's first 18 cells are the amber mark cue before the activated field.
      animate(game,"chrono_field_fx",zone,128,80,8,30,(zone.until-game.time)*1000,zone.radius/52,18);
    },
    guard(game,seconds){
      draw(game,1000*seconds,(v,t)=>{
        const {x,y}=game.player;
        v.circle(x,y,24).stroke({color:0x649df6,width:2,alpha:.62*(1-t/(1000*seconds))});
      });
      animate(game,"chrono_guard_fx",()=>game.player,64,56,5,20,seconds*1000);
    },
    wheel(game,w){
      if(!game.fxRoom())return;
      const first=sheetFrame("chrono_wheel_fx",0,48,48,16);
      const view=first?new Sprite(first):Graphics?new Graphics():null;
      if(!view)return;
      if(first)view.anchor.set(.5);
      const redraw=()=>{
        view.position.set(w.x,w.y);
        if(first){
          const f=(Math.round(w.angle/(Math.PI/8))+16)%16+(w.back?16:0);
          view.texture=sheetFrame("chrono_wheel_fx",f,48,48,16);
        }else{
          view.clear();view.rotation=w.angle;
          view.moveTo(-9,0).lineTo(0,-4).lineTo(10,0).lineTo(0,4).closePath().fill(w.back?0xffedb0:0xc49039);
        }
      };
      redraw();
      game.addFx({view,update(){if(get(game).wheel!==w||!alive(game))return true;redraw();return false;}});
    },
    turn(game,point){
      animate(game,"chrono_turn_fx",point,32,32,7,7,350);
    },
    beats(game,beat){
      const base=sheetFrame("chrono_beats_fx",0,32,16,4);
      if(!base||!game.fxRoom())return;
      const view=new Sprite(base);view.anchor.set(.5);
      game.addFx({view,update(){
        if(!alive(game)||!wearing(game,CHRONO_CHIME)){beat.view=false;return true;}
        view.visible=beat.count>0;view.texture=sheetFrame("chrono_beats_fx",beat.count,32,16,4);
        view.position.set(game.player.x,game.player.y-76);return false;
      }});
      beat.view=true;
    },
    chime(game,p,r){
      draw(game,450,(v,t)=>v.circle(p.x,p.y,r*Math.min(1,.35+t/520)).stroke({color:0xbc94fb,width:3,alpha:.85*(1-t/450)}));
      animate(game,"chrono_wave_fx",p,208,100,5,15,750,r/90);
    },
  };
}
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function segmentDistance(point,from,to) {
  const dx=to.x-from.x,dy=to.y-from.y;
  const progress=Math.max(0,Math.min(1,((point.x-from.x)*dx+(point.y-from.y)*dy)/(dx*dx+dy*dy||1)));
  return {t:progress, distance:Math.hypot(point.x-from.x-progress*dx,point.y-from.y-progress*dy)};
}
export function tickChronoCombat(game,dt) {
  if(!chronoRun(game)||!alive(game))return;
  const s=get(game),zone=s.zone;
  if(zone?.until>game.time)
    for(const enemy of around(game,zone,zone.radius))markOwners.set(enemy,zone);
  if(s.mark&&s.mark.until<=game.time)s.mark=null;
  const w=s.wheel;
  if(!w)return;
  if(!wearing(game,CHRONO_WHEEL)){s.wheel=null;return;}
  const begin=pt(w);
  if(w.back){
    if(game.time>=w.until||dist(w,game.player)<=12){s.wheel=null;return;}
    const delta=angleDelta(Math.atan2(game.player.y-w.y,game.player.x-w.x),w.angle);
    const cap=3*Math.PI*(1+.08*chronoRank(game,"wheel_turn"))*dt;
    w.angle=angleDelta(w.angle+Math.max(-cap,Math.min(cap,delta)),0);
  }
  const step=w.back?460*dt:Math.min(360*dt,w.left);
  const end={x:w.x+Math.cos(w.angle)*step,y:w.y+Math.sin(w.angle)*step};
  const blocked=game.walk&&!game.walk.lineClear(begin.x,begin.y,end.x,end.y);
  if(!blocked){
    const width=w.back?22*(1+.10*chronoRank(game,"wheel_width"))*(chronoRank(game,"wheel_crescent")?1.20:1):16;
    const limit=w.back?4+chronoRank(game,"wheel_pierce"):3;
    const targets=unique(game.enemiesInRadius(begin.x,begin.y,step+width/2+1)).filter(e=>valid(game,begin,e))
      .map(e=>[e,segmentDistance(e,begin,end)]).filter(([,pos])=>pos.distance<=width/2)
      .sort((a,b)=>a[1].t-b[1].t||a[1].distance-b[1].distance);
    for(const [enemy] of targets){
      if(w.hits.size>=limit)break;
      if(w.hits.has(enemy))continue;
      const ratio=(w.back?1+.06*chronoRank(game,"wheel_damage"):.5)*(w.back&&w.hits.size===0&&chronoRank(game,"wheel_first")?1.25:1);
      w.hits.add(enemy);
      game.damageEnemy(enemy,w.damage*ratio,{src:CHRONO_WHEEL,power:w.power,fromX:begin.x,fromY:begin.y});
    }
    Object.assign(w,end);
  }
  if(w.back){
    if(blocked||segmentDistance(game.player,begin,w).distance<=12)s.wheel=null;
  }else if((w.left-=step)<=1e-6||blocked){
    w.back=true;w.hits=new Set();w.until=game.time+1.4;
    w.angle=Math.atan2(game.player.y-w.y,game.player.x-w.x);
    w.fx.turn(game,pt(w));
  }
}
export function clearChronoCombat(game) { state.delete(game); }

export function registerChronoOthers(registry,Weapon,fx) {
  const definitions = [
    [CHRONO_FIELD,"定刻","印記觸發時形成固定緩速圈。", "control",["area","ground"],4],
    [CHRONO_GUARD,"護時步","附近至少三敵時短暫減傷。","buff",[],8],
    [CHRONO_WHEEL,"擺針","去程較弱，回程追向你並打得更痛。","projectile",["physical","melee","projectile","pierce","return","neutral"],3.2],
    [CHRONO_CHIME,"鳴刻","集滿三拍後，在當前位置釋放一圈時波。","aoe",["magic","area","neutral"],0],
  ];
  for(const [id,name,desc,type,tags,cd] of definitions){
    class ChronoSkill extends Weapon {
      constructor(){
        super(id);this.type=type;this.tags=tags;this.noRepeat=true;
        if(id===CHRONO_WHEEL||id===CHRONO_CHIME)this.cfg={dmg:()=>id===CHRONO_WHEEL?36:39.6};
      }
      cooldown(){return cd;}
      usesTargetCharge(){return false;}
      fireBoosted(){}
      aspects(){return id===CHRONO_CHIME?["dmg"]:id===CHRONO_WHEEL?["dmg","cd"]:["cd"];}
      finalCooldown(g){
        // Reuse native haste, including its existing caps and card scaling,
        // but start from the talent-adjusted base interval.
        const previous=this.cdBase;
        this.cdBase=cd-(id===CHRONO_FIELD?.25*chronoRank(g,"field_cd"):id===CHRONO_WHEEL?.15*chronoRank(g,"wheel_cd"):0);
        try{return super.finalCooldown(g);}finally{this.cdBase=previous;}
      }
      aim(g){
        if(!chronoRun(g)||!alive(g))return null;
        const p=g.player,s=get(g);
        if(id===CHRONO_FIELD){
          const m=s.mark;
          if(!m||m.arm>g.time||m.until<=g.time||s.zone?.until>g.time||!around(g,m,22).length)return null;
        }else if(id===CHRONO_GUARD){
          if(around(g,p,70).length<3)return null;
        }else if(id===CHRONO_WHEEL){
          if(s.wheel)return null;
          const [target]=around(g,p,160).sort((a,b)=>dist(p,a)-dist(p,b)||Number(!!(b.def?.boss||b.elite))-Number(!!(a.def?.boss||a.elite)));
          if(!target)return null;
          return {kind:"enemy",e:target,all:[target]};
        }else return null;
        return {kind:"self",r:0};
      }
      fire(g){
        const aim=this.aim(g);
        if(!aim)return false;
        const s=get(g),p=g.player;
        if(id===CHRONO_FIELD){
          const radius=52*(1+.08*chronoRank(g,"field_area"));
          const zone={game:g,...pt(s.mark),radius,start:g.time,until:g.time+1.5+.2*chronoRank(g,"field_life"),linger:chronoRank(g,"linger")>0};
          s.mark=null;s.zone=zone;
          for(const enemy of around(g,zone,radius))markOwners.set(enemy,zone);
          fx.field(g,zone);
        }else if(id===CHRONO_GUARD){
          const duration=1+.1*chronoRank(g,"guard_time");
          g.addBuff("chronoGuard",.20,duration,id);fx.guard(g,duration);
        }else if(id===CHRONO_WHEEL){
          const power=this.power(g);
          const wheel={...pt(p),angle:Math.atan2(aim.e.y-p.y,aim.e.x-p.x),left:150*(1+.05*chronoRank(g,"reach")),
            hits:new Set(),back:false,damage:36*power*(1+this.mod(g).dmg),power,fx};
          s.wheel=wheel;fx.wheel(g,wheel);
        }else return false;
        return true;
      }
      step(dt,g){
        if(id!==CHRONO_CHIME)return super.step(dt,g);
        if(!chronoRun(g)||!alive(g)||g.disabledSkills?.has(id))return;
        const s=get(g),b=s.beat??(s.beat={count:0,progress:0});
        if(!b.view)fx.beats(g,b);
        const p=pt(g.player), interval=1-.05*chronoRank(g,"pace");
        if(around(g,p,120).length){
          b.dropAt=undefined;
          b.progress+=dt;
          if(b.progress+1e-8>=interval&&b.count<3){b.count++;b.progress-=interval;}
          if(b.count===3){
            const radius=90*(1+.06*chronoRank(g,"chime_area"));
            const hits=around(g,p,radius);
            if(!hits.length)return;
            b.count=0;b.progress=0;this.casts=(this.casts??0)+1;g.onSkillCast?.(this);
            const power=this.power(g);
            const ratio=1.1+.07*chronoRank(g,"chime_damage");
            const solo=hits.length===1&&chronoRank(g,"chime_single")?1.25:1;
            for(const enemy of hits){
              if(ordinary(enemy)&&chronoRank(g,"undertone")) weakened.set(enemy,{
                until:g.time+1.5+.2*chronoRank(g,"chime_debuff"),value:.03*chronoRank(g,"undertone"),
              });
              g.damageEnemy(enemy,36*ratio*solo*power*(1+this.mod(g).dmg),{src:id,power,fromX:p.x,fromY:p.y});
            }
            if(chronoRank(g,"chime_guard"))g.addBuff("chronoToneGuard",.1,1,id);
            fx.chime(g,p,radius);
          }
        }else{
          b.progress=0;
          b.dropAt??=g.time+1+.2*chronoRank(g,"chime_grace");
          if(b.count>0&&g.time+1e-8>=b.dropAt){b.count--;b.dropAt+=1;}
        }
      }
      cdFraction(){
        return id===CHRONO_CHIME?0:super.cdFraction();
      }
    }
    registry[id]={id,name,desc:()=>desc,icon:id,type,tags,kind:"weapon",maxLevel:8,create:()=>new ChronoSkill()};
  }
}
