const {M,K}=require('./probe.js');
// generic search: gens = array of arrays of candidate parts; tries cartesian product
module.exports=function search(L,gens,steps=900,limit=20){let sols=[],tried=0;
 function rec(i,acc){if(sols.length>=limit)return;if(i==gens.length){tried++;
   const all=K.allParts(L,acc);for(const p of acc){if(K.overlaps(M,p,all))return;}
   const s=run(L,acc,steps);if(s.won)sols.push({acc:JSON.parse(JSON.stringify(acc)),t:s.wonAt});return;}
  for(const c of gens[i]){rec(i+1,acc.concat([c]));}}
 rec(0,[]);return {sols,tried};}
