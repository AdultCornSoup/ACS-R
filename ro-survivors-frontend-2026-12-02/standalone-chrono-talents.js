export const CHRONO_JOB = "chrono_walker_1";
export const CHRONO_PAW = "chrono_paw";
export const CHRONO_MOON = "chrono_moon";
export const CHRONO_SWEEP = "chrono_sweep";
export const CHRONO_GUARD = "chrono_guard";
export const CHRONO_FIELD = "chrono_field";
export const CHRONO_WHEEL = "chrono_wheel";
export const CHRONO_CHIME = "chrono_chime";
export const isChronoSword = type => type === "검" || type === "양손검";

const n = (key, name, cap, desc, req = [], options = {}) => ({ key, name, cap, desc, req, ...options });
const I = (value, digits = 2) => Number(value.toFixed(digits));
export const CHRONO_TREES = [
  { name: "刻痕", desc: "留刻引怪，定刻圈內強化出爪。", icon: CHRONO_FIELD, rows: [
    [n("mark","留刻",5,r=>`裝備定刻時，出爪在腳下放置刻度，0.4 秒後成形，保留 ${I(1.8+.25*(r-1))} 秒；未消耗不覆蓋。`),
     n("tip","爪尖",3,r=>`踏步出爪傷害 +${4*r}%。`)],
    [n("field","定刻",1,()=>"成形刻度被敵人碰到時，形成 52 px 緩速圈，移速 −20%、持續 1.5 秒，冷卻 4 秒。頭目可觸發，但不被緩速。",["mark"],{skill:CHRONO_FIELD}),
     n("field_area","展刻",4,r=>`定刻圈半徑 +${8*r}%，不改印記觸發距離。`,["field"])],
    [n("edge","刻鋒",5,r=>`出爪命中自己圈內的目標時，傷害 +${5*r}%，包括頭目。`,["field"]),
     n("field_cd","整錶",3,r=>`定刻基礎冷卻 −${I(.25*r)} 秒。`,["field"])],
    [n("heavy","重刻",5,r=>`每圈首次出爪命中額外 +${6*r}% 傷害，不追加命中。`,["edge","field"]),
     n("field_life","延拍",3,r=>`定刻圈存續 +${I(.2*r)} 秒。`,["field_cd","field"])],
    [n("hunt","追印",1,()=>"每圈首次出爪命中的菁英或頭目額外受 +20% 傷害，與重刻各自計次。",["heavy","field"],{side:"attack"}),
     n("linger","逗留",1,()=>"定刻圈展開後前 0.5 秒，圈內普通怪的減速改為 35%。",["field_life","field"],{side:"utility"})],
  ]},
  { name: "飛輪", desc: "讓飛刃回到你身邊，用走位調整回程。", icon: CHRONO_WHEEL, rows: [
    [n("reach","量程",5,r=>`擺針去程距離 +${5*r}%。`),
     n("stride","抽身",3,r=>`移動速度 +${r}%。`)],
    [n("wheel","擺針",1,()=>"向最近的敵人投出飛刃，去程 50%、回程 100% 近戰物理；同一敵人每段各最多一次，場上最多一道。基礎冷卻 3.2 秒。",["reach"],{skill:CHRONO_WHEEL}),
     n("wheel_width","回弧",4,r=>`回程基礎命中帶寬度 +${10*r}%。`,["wheel"])],
    [n("wheel_damage","回鋒",5,r=>`回程傷害倍率增加 ${6*r} 個百分點。`,["wheel"]),
     n("wheel_cd","擺頻",3,r=>`擺針基礎冷卻 −${I(.15*r)} 秒；場上仍只一道。`,["wheel"])],
    [n("wheel_turn","引線",5,r=>`回程最大轉向速度 +${8*r}%，不加飛行速度。`,["wheel_damage","wheel"]),
     n("wheel_pierce","穿弧",3,r=>`回程最多可再命中 ${r} 名不同敵人。`,["wheel_cd","wheel"])],
    [n("wheel_first","逆斬",1,()=>"每道擺針的回程第一次命中額外 +25% 傷害。",["wheel_turn","wheel"],{side:"attack"}),
     n("wheel_crescent","弦月",1,()=>"整段回程的實際命中帶再加寬 20%。",["wheel_pierce","wheel"],{side:"utility"})],
  ]},
  { name: "共鳴", desc: "敵人靠近就蓄拍，第三拍在當下位置爆發。", icon: CHRONO_CHIME, rows: [
    [n("pace","調律",5,r=>`鳴刻每拍間隔 −${I(.05*r)} 秒。`),
     n("focus","凝神",3,r=>`魔法威力 +${2*r}%。`)],
    [n("chime","鳴刻",1,()=>"120 px 內有敵人時蓄三拍。滿拍且 90 px 音波範圍有敵人時，各打一次 110% 魔法傷害。離開感應範圍後逐拍消退。",["pace"],{skill:CHRONO_CHIME}),
     n("chime_area","擴鳴",4,r=>`音波半徑 +${6*r}%，不改感應半徑。`,["chime"])],
    [n("chime_damage","重音",5,r=>`音波倍率增加 ${7*r} 個百分點。`,["chime"]),
     n("undertone","餘韻",3,r=>`普通怪被音波擊中後，造成的傷害 −${3*r}%，持續 1.5 秒，不疊加。`,["chime"])],
    [n("chime_grace","延息",5,r=>`離開感應至第一拍消退的寬限 +${I(.2*r)} 秒。`,["chime_damage","chime"]),
     n("chime_debuff","回音壁",3,r=>`餘韻持續 +${I(.2*r)} 秒。`,["undertone","chime"])],
    [n("chime_single","正拍",1,()=>"音波只命中一名敵人時，該擊傷害 +25%。",["chime_grace","chime"],{side:"attack"}),
     n("chime_guard","定音",1,()=>"音波命中後自身減傷 10%，持續 1 秒，與護時步取較強者。",["chime_debuff","chime"],{side:"utility"})],
  ]},
  { name: "共用底座", desc: "不綁主枝；底座點數不計入其他主枝解鎖門檻。", icon: CHRONO_PAW, rows: [
    [n("paw_might","爪勁",5,r=>`近戰物理威力 +${2*r}%。`),
     n("light","輕步",5,r=>`移動速度 +${r}%。`),
     n("moon","月半月半斬",1,()=>"持近戰劍才可裝配。240°、半徑五個力力身寬；0.4 秒後合弧，只結算一次傷害。",[],{skill:CHRONO_MOON,weapons:["검","양손검"]})],
    [n("sweep","橫掃爪",1,()=>"前方 180°、68 px 單次橫掃，造成 85% 近戰物理傷害；冷卻 4 秒。",["paw_might"],{skill:CHRONO_SWEEP}),
     n("guard","護時步",1,()=>"70 px 內至少有三名敵人時，自身減傷 20%、持續 1 秒；冷卻 8 秒，不位移、不無敵。",["light"],{skill:CHRONO_GUARD})],
    [n("sweep_arc","開弧",4,r=>`橫掃爪角度 +${5*r}°，左右均分。`,["sweep"]),
     n("guard_time","穩息",4,r=>`護時步時間 +${I(.1*r)} 秒，不改減傷值。`,["guard"])],
  ]},
];

const paths = {
  "chrono.final.attack": {name:"進攻終端", desc:"此分支終端二選一。"},
  "chrono.final.utility": {name:"戰術終端", desc:"此分支終端二選一。"},
};
export const CHRONO_KEYS = CHRONO_TREES.flatMap((tree, branch) => tree.rows.flatMap((row, index) =>
  row.map((node, col) => ({ ...node, branch, row: index, col, id:`${CHRONO_JOB}.${branch}.${node.key}`, icon: node.skill ?? `chrono_${node.key}` }))));
const activeNodes = CHRONO_KEYS.filter(node=>node.skill);
export const CHRONO_SKILLS = [CHRONO_PAW, ...activeNodes.map(node=>node.skill)];
export function chronoRanks(raw) {
  return Object.fromEntries(CHRONO_KEYS.map(node=>[node.key,Math.max(0,Math.min(node.cap,Math.floor(Number(raw?.[node.id])||0)))]));
}
export function chronoLoadout(slots, talents, weapon) {
  const available = new Set(chronoAvailable(talents,weapon).map(node=>node.skill));
  return [CHRONO_PAW,...new Set((Array.isArray(slots)?slots:[]).filter(id=>available.has(id)))].slice(0,4);
}
export function chronoAvailable(talents, weapon) {
  const ranks=chronoRanks(talents);
  return activeNodes.filter(node=>ranks[node.key]>0 && (!node.weapons || isChronoSword(weapon)));
}
export function registerChronoTalents(registerTree) {
  registerTree(CHRONO_JOB,CHRONO_TREES.map((tree,branch)=>({
    name:tree.name, desc:tree.desc, icon:tree.icon, ...(branch<3?{paths}:{}),
    talents: CHRONO_KEYS.filter(node=>node.branch===branch).map(node=>({
      row:node.row,col:node.col,key:node.key,req:node.req[0],req2:node.req[1],
      spec:{name:node.name,icon:node.icon,maxRank:node.cap,desc:r=>node.desc(Math.max(1,r)),
        ...(node.weapons?{weapons:node.weapons}:{}),...(node.skill?{learn:node.skill}:{}),
        ...(node.side?{path:`chrono.final.${node.side}`}:{})},
    })),
  })));
}

/** Shared town/character talent view: the native controls still own point
 * allocation and persistence; this adds only the four fixed loadout slots. */
export function mountChronoLoadout(host,hero,weapon,commit,icon){
  const panel=document.createElement("div");
  panel.className="chrono-loadout";
  panel.style.cssText="display:grid;gap:6px;padding:8px;margin-bottom:8px;border:1px solid #6880a3;border-radius:6px";
  const title=document.createElement("strong");
  title.textContent="遠征出戰技能｜固定 1 欄＋任選 3 欄";
  panel.append(title);
  const line=document.createElement("div");
  line.style.cssText="display:flex;gap:4px;flex-wrap:wrap";
  const selected=chronoLoadout(hero.chronoSlots,hero.talents,weapon);
  const info=document.createElement("small");
  info.textContent=Array.from({length:4},(_,i)=>i===0?"踏步出爪":activeNodes.find(x=>x.skill===selected[i])?.name??"空欄").join("　／　");
  info.setAttribute("aria-live","polite");panel.append(info,line);
  const known=chronoRanks(hero.talents);
  for(const node of activeNodes){
    const button=document.createElement("button");button.type="button";
    button.className="ro-btn small";button.dataset.chronoSkill=node.skill;
    const chosen=selected.includes(node.skill);
    const usable=!node.weapons||isChronoSword(weapon);
    const lock=known[node.key]<=0;
    button.disabled=lock||!usable||(!chosen&&selected.length===4);
    button.classList.toggle("active",chosen);
    button.setAttribute("aria-pressed",String(chosen));
    button.title=lock?"先在天賦樹學會這招":!usable?"需裝備單手劍或雙手劍":chosen?"點一下卸下":"點一下裝配";
    const art=icon(node.icon);
    if(art){
      const img=document.createElement("img");img.src=art;img.alt="";
      img.width=18;img.height=18;img.style.cssText="image-rendering:pixelated;vertical-align:middle;margin-right:4px";button.append(img);
    }
    button.append(node.name+(lock?"（未學）":!usable?"（需劍）":""));
    button.onclick=()=>{
      if(button.disabled)return;
      const others=selected.slice(1);
      hero.chronoSlots=chosen?others.filter(id=>id!==node.skill):[...others,node.skill];
      commit();
    };
    line.append(button);
  }
  host.prepend(panel);
}

// The playable slice placed Paw Might on the temporary first tab.
export function chronoTalentEntries(raw) {
  const talents={...raw};
  const legacy=CHRONO_JOB+".0.paw_might", now=CHRONO_JOB+".3.paw_might";
  if(talents[legacy]) {
    talents[now]=Math.max(talents[now]??0,talents[legacy]);
    delete talents[legacy];
  }
  return Object.entries(talents);
}
