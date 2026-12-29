// Celé bitvy počítačů se základnami: kdo vyhrává a jak dlouho trvají.
//   node tempo.mjs unie,duna 1,2 0 stredni 8 [obtížnost Impéria] [posun náhody] [peníze]   (frakce, týmy, s Impériem 0/1, obtížnost, počet bitev)
import { createBattle } from '../js/sim/setup.js';
const [f,t,e,d='stredni',n='8',ed=d,off='0',peníze='3500']=process.argv.slice(2);const F=f.split(','),T=t.split(',').map(Number);const win={},len=[];let none=0;
for(let s=1;s<=+n;s++){const slots=[0,1,2].map(i=>F[i]?{type:'ai',faction:F[i],team:T[i],difficulty:d,name:F[i]}:{type:'empty'});
const b=createBattle({map:'jezero',money:+peníze,slots,empire:{on:e==='1',difficulty:ed}},{seed:(s+ +off)*37}),w=b.world;for(let i=0;i<20*60*40&&!w.over;i++){for(const x of b.bots.values())x.update(w);w.step();w.events.length=0}
if(w.over){{const key=w.over.team===4?'Impérium':'tým '+w.over.team;win[key]=(win[key]||0)+1}len.push(w.over.time/60)}else none++}
len.sort((a,b)=>a-b);console.log(`${f} tymy ${t} imp ${e} ${d}/${ed}: výhry ${JSON.stringify(win)}, bez konce ${none}, délka ${len[0]?.toFixed(0)}–${len[len.length>>1]?.toFixed(0)}–${len.at(-1)?.toFixed(0)} min`);
