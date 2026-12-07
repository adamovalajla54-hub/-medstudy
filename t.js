
const fs=require('fs');
const store={};global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v};
const el={innerHTML:'',value:'',checked:true};
global.document={getElementById:()=>el,querySelectorAll:()=>[],createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}};
global.window={scrollTo(){},addEventListener(){}};global.navigator={};global.alert=()=>{};global.confirm=()=>true;
global.window.scrollTo=()=>{};
let code=fs.readFileSync('output/data.js','utf8')+fs.readFileSync('output/app.js','utf8')+`
;globalThis.T={startSession,pick,next,examNext,mkQ,D:()=>D,ses:()=>ses,buildBulk,parseTable,stat,dataTab,mechs,ref,refList,setup,wrongPairs,bulkAdd:()=>{pending=buildBulk(TXT).ok;bulkAdd()},X:()=>X};`;
global.TXT='Тема;Группа;Препарат;Механизм\n3;Новая группа;Тестол;"мех, с запятой; и ""кавычкой"""\n99 тема;Г;Пустышка\n3;x\n';
eval(code);
const t=T;
let n=0;for(const d of t.D()){for(const ty of ['grp','mech','ind','ci','eff','warn','dose','rev','tree_topic','tree_drug']){const q=t.mkQ(d,ty);if(q){n++;if(!q.opts.includes(q.ans)||q.opts.length<2||new Set(q.opts).size!==q.opts.length)throw new Error('bad '+d.name+ty)}}}
console.log('questions ok',n,'drugs',t.D().length);
for(const m of ['std','cls','exam']){t.startSession(m);let g=0;while(!t.ses().finished&&g++<200){const c=t.ses().cur;if(m==='exam'){c.sel=g%2?c.q.opts.indexOf(c.q.ans):0;t.examNext()}else{t.pick(g%3?c.q.opts.indexOf(c.q.ans):(c.q.opts.indexOf(c.q.ans)+1)%c.q.opts.length);t.next()}}console.log(m,'finished',t.ses().finished,g)}
const b=t.buildBulk(TXT);console.log(JSON.stringify(b));
t.bulkAdd();console.log(t.X().length,t.X()[0]);
t.stat();t.dataTab();t.mechs();t.ref();t.refList();t.setup();console.log('wrong',t.wrongPairs().length);
