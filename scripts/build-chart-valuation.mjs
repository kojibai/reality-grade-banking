import sdkPackage from '../node_modules/@receiz/sdk/package.json' with {type:'json'};
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {transform} from 'esbuild';
import ts from 'typescript';
const path=new URL('../node_modules/@receiz/sdk/dist/sigilValuationCore.js',import.meta.url),source=await readFile(path,'utf8');
const start=source.indexOf('    const stampPayload = stableStringify({',source.indexOf('export function computeIntrinsicUnsigned('));
if(start<0||!source.endsWith('}\n')||!source.includes('    const unsignedRaw = {'))throw Error('SDK valuation source changed; review the chart evaluator generator.');
// The installed SDK remains the arithmetic source. Leave its trace and stamps
// available to the inspector. Chart sampling needs the unsigned result alone.
const unsigned=source.slice(0,start)+'    return unsignedRaw;\n}\n';
const sdkMemoLimit='const VALUATION_MEMO_LIMIT = 256;';
if(!unsigned.includes(sdkMemoLimit))throw Error('SDK chart memo bounds changed.');
const chartSource=unsigned.replace(sdkMemoLimit,'const VALUATION_MEMO_LIMIT = 8192;');
const tree=ts.createSourceFile('sigilValuationCore.js',chartSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const edits=[],pulseFunctions=new Set(['momentRarityLiftFromPulse','momentRarityScore01FromPulse','motifFeatureSet']);
let removedTraces=0;
function findChartEdits(node){
 if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='recordCalculation'){
  if(!ts.isExpressionStatement(node.parent)||node.parent.expression!==node)throw Error('SDK trace is no longer a standalone expression.');
  edits.push([node.parent.getStart(tree),node.parent.end,';']);
  removedTraces++;
 }
 if(ts.isFunctionDeclaration(node)&&node.name&&pulseFunctions.has(node.name.text)){
  if(!node.parameters[0]||node.parameters[0].name.getText(tree)!=='pulse'||node.modifiers?.length)throw Error('SDK chart pulse function changed.');
  edits.push([node.name.getStart(tree),node.name.end,'evaluate_'+node.name.text]);
 }
 ts.forEachChild(node,findChartEdits);
}
findChartEdits(tree);
if(!removedTraces||edits.length!==removedTraces+pulseFunctions.size)throw Error('SDK chart trace or pulse functions are missing.');
// A pure-call annotation leaves argument evaluation behind, including metadata
// serialization. Remove whole trace statements before the syntax pass.
let arithmetic=chartSource;
for(const [from,to,replacement] of edits.sort(([a],[b])=>b-a))arithmetic=arithmetic.slice(0,from)+replacement+arithmetic.slice(to);
// Many assets share the same evaluation and issuance pulses. These helpers
// depend only on that coordinate and their results never enter a saved chart.
arithmetic+=`\nfunction memoizeChartPulse(evaluate){
 const cache=new Map();
 return pulse=>{
  if(!Number.isSafeInteger(pulse)||pulse<0||Object.is(pulse,-0))return evaluate(pulse);
  if(cache.has(pulse))return cache.get(pulse);
  const value=evaluate(pulse);
  setBoundedMemo(cache,pulse,value);
  return value;
 };
}\n${[...pulseFunctions].map(name=>`const ${name}=memoizeChartPulse(evaluate_${name});`).join('\n')}\n`;
const result=await transform(arithmetic,{loader:'js',format:'esm',target:'es2022',minifySyntax:true,treeShaking:true});
if(/(?<!function )recordCalculation\(/.test(result.code))throw Error('Chart tracing was not removed.');
const hash=createHash('sha256').update(source).digest('hex');
const output='// Generated from @receiz/sdk '+sdkPackage.version+' sigilValuationCore.js; do not edit.\n// SDK source SHA-256: '+hash+'\n// Unsigned arithmetic with chart-only pulse memoization. Calculation traces omitted.\n'+result.code;
const target=new URL('../src/receiz/generated/chart-valuation.mjs',import.meta.url);await mkdir(new URL('.',target),{recursive:true});
if(process.argv.includes('--check')){if(await readFile(target,'utf8')!==output)throw Error('Chart evaluator differs from the installed SDK. Run node scripts/build-chart-valuation.mjs and review parity tests.');}else await writeFile(target,output);
