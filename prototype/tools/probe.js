const M=require('matter-js'),K=require('../src/core.js');
global.run=function(level,placed,steps=900,trace=false){const s=K.createSim(M,level,placed);for(let i=0;i<steps&&!s.won;i++){s.step();if(trace&&i%30==0){console.log(i,s.bodies().filter(b=>!b.isStatic).map(b=>b.label+':'+b.position.x.toFixed(0)+','+b.position.y.toFixed(0)).join(' '))}}return s;}
module.exports={M,K};
