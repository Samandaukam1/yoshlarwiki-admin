const fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),assert=require('assert');
const root=path.resolve(__dirname,'../src/lib'),cache={};
function load(name){const filename=path.resolve(root,name+'.ts');if(cache[filename])return cache[filename];const box={exports:{},require:specifier=>specifier==='server-only'?{}:specifier.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(filename),specifier))):require(specifier)};vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,box);return cache[filename]=box.exports;}
(async()=>{const {cleanText,isAbsentInfo}=load('ai/text'),{emptyAnswers}=load('anketa'),{postSentences}=load('post-text'),{polishAnketa}=load('anketa-polish');
assert.equal(cleanText('shoira').toLowerCase(),'shoira');assert.equal(cleanText('2011-yil 24-yanvar'),'2011-yil 24-yanvar');
assert(!cleanText('Salom. Haqiqiy fakt.',{removeGreetings:true}).toLowerCase().startsWith('salom'));
assert(isAbsentInfo('Hozircha yoq (kiritish shartmas)'));
assert.equal(cleanText('Maʼlumot yoʻq'),'Maʼlumot yoʻq');
const a=emptyAnswers('Muallif');a.activity='Shoira';a.study_place='17-maktab';a.study_status='studying';a.projects=[{title:'Hozircha yoq (kiritish shartmas)',url:'',description:''}];const out=postSentences(a).join(' ');assert(!out.includes('loyihasi muallifi'));assert(!out.includes('Hozircha'));assert(out.includes('olmoqda'));assert(!out.includes('…'));assert(!out.includes('...'));
const fixed=await polishAnketa({...a,extra:'Maʼlumot yoʻq'});assert.equal(fixed.engine,'rules');assert.equal(fixed.answers.extra,'Maʼlumot yoʻq');assert.equal(fixed.answers.study_status,'studying');
console.log('Passed: correct shoira, factual dates, missing-info preservation, no invented project authorship, education status and complete post text.');})().catch(e=>{console.error(e);process.exit(1)});
