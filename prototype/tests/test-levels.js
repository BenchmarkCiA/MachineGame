const M=require('matter-js'),K=require('../src/core.js'),LV=require('../src/levels.js');
let ok=true;
LV.forEach((L,i)=>{if(L.sandbox)return;
 const run=(pl)=>{const s=K.createSim(M,L,pl);for(let t=0;t<1200&&!s.won;t++)s.step();return s};
 const e=run([]),w=run(L.sol);
 const all=K.allParts(L,L.sol);const ov=L.sol.filter(p=>p.type!='rope'&&K.overlaps(M,p,all)).map(p=>p.id);
 // inventory check
 const cnt={};L.sol.forEach(p=>cnt[p.type]=(cnt[p.type]||0)+1);const invOk=Object.keys(cnt).every(k=>(L.inv[k]||0)>=cnt[k]);
 const good=!e.won&&w.won&&!ov.length&&invOk;ok=ok&&good;
 console.log(i+1,L.name.padEnd(16),'empty:',e.won,'solution:',w.won,w.wonAt,'overlap:',ov,'inv:',invOk,good?'OK':'FAIL')});
process.exit(ok?0:1)
