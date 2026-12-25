// Offline projection of legacy public graph rows. Run with the local Receiz
// checkout. No app-time catalog load, no changes to proof history or Kai.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createServer} from 'vite';
import assert from 'node:assert/strict';

const cwd=process.argv[2];
if(!cwd)throw Error('Pass the Receiz checkout containing the public sports proof.');
const model=JSON.parse(execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',`
 import * as source from './app/lib/game/sportsEconomyCommandModel.ts';
 const model=(source.default??source).buildSportsEconomyCommandModel();
 process.stdout.write(JSON.stringify(model));
`],{cwd,maxBuffer:64*1024*1024}));
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,ws:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
try{
 const load=name=>server.ssrLoadModule('/src/receiz/'+name+'.ts');
 const {publicSportsHistorySnapshot}=await load('market-projection/sports-observations');
 const {publicSportsSealedBirths}=await load('market-projection/sealed-copies');
 const {readLedgerCausalLineage}=await load('ledger-causal-source');
 const {marketUPulseTime}=await load('market-projection/coordinates');
 const {parsePublicNetworkCache}=await load('public-network-cache');
 const inventory=JSON.parse(await readFile('public/receiz-public-sports.json','utf8'));
 const snapshot=publicSportsHistorySnapshot(inventory.historySnapshot);
 assert.ok(snapshot&&snapshot.sourceHash===model.proofInspector.proofObjectHash&&snapshot.at===model.generatedAtLabel);
 const scores=new Map();
 for(const score of [...model.scoreLedger.offense,...model.scoreLedger.defense]){
   const key='/game/sports/economy · '+score.proofId;
   assert.ok(!scores.has(key));scores.set(key,score);
 }
 assert.equal(scores.size,snapshot.groups);
 // Collectible identity survives claim revisions. Reuse the exact issuance
 // projection used by circulation. Conflicting seal times fail closed.
 const {projectCollectibleSealCoordinates}=await server.ssrLoadModule('/src/observatory/circulation-history.ts');
 const items=inventory.cards.map(card=>({category:'sports',sealedBirths:publicSportsSealedBirths(card.sealedBirths)}));
 const seals=new Map(projectCollectibleSealCoordinates({items}));
 const archive=JSON.parse(await readFile('src/observatory/archived-issuance-claims.json','utf8'));
 for(const [key,at] of archive)seals.set(key.split(':')[0],at);
 const steps=new Map();
 for(const card of model.cardRows){
   const lineage=readLedgerCausalLineage(card);
   assert.ok(lineage);
   for(const step of lineage.steps)if(step.kind==='pack_purchase'){
     const id='sports-card-pack-'+lineage.collectibleId+'-'+step.id;
     assert.ok(!steps.has(id));steps.set(id,step);
   }
 }
 const target='public/receiz-public-ledger.json.gz.bin';
 const original=JSON.parse(gunzipSync(await readFile(target)));
 const counts={};let changed=0;
 for(const row of original.records){
   if(row.source!=='graph'||row.origin||row.authority!=='public-source-projection'||row.time||row.kaiUpulse||row.pulse)continue;
   let key,at;
   if(row.kind==='sports-event'){
     const score=scores.get(row.details?.fundingOrigin?.source);
     if(!score||score.event!==row.title||score.channel+' / '+score.basis!==row.detail)continue;
     key='scoreObservedAt';at=Date.parse(snapshot.at);
   }else if(row.kind==='card-pack'){
     const step=steps.get(row.sourceId);
     if(!step||row.detail!==step.detail||row.details?.claimHash!==step.claimHash||row.details?.collectibleId!==step.collectibleId)continue;
     // Use only the matching pack step, never a funding, claim or sort pulse.
     // Thin replays retain the opening already resolved from the original
     // receipt and action. Only the display date belongs in this projection.
     const recorded=step.kaiPulse!==undefined?marketUPulseTime(step.kaiPulse+'000000'):
       step.occurredAt?Date.parse(step.occurredAt):row.details.packRecordedAt;
     if(recorded!==undefined){
       key='packRecordedAt';at=recorded;
       if(row.details.cardIssuedAt!==undefined){
         delete row.details.cardIssuedAt;
         if(row.details[key]===at)changed++;
       }
     }else{
       key='cardIssuedAt';at=seals.get(step.collectibleId);
     }
     assert.ok(Number.isSafeInteger(at)&&at>0&&at<=Date.parse(snapshot.at));
   }else continue;
   counts[key]=(counts[key]??0)+1;
   if(row.details[key]===at)continue;
   assert.equal(row.details[key],undefined);
   row.details[key]=at;changed++;
 }
 const raw=Buffer.from(JSON.stringify(original));assert.ok(raw.length<=64*1024*1024);
 const bytes=gzipSync(raw,{level:9});assert.ok(bytes.length<=8*1024*1024);
 const {indexActivity}=await server.ssrLoadModule('/src/observatory/activity.ts');
 const {counts:total,streams}=indexActivity(parsePublicNetworkCache(original).records);
 assert.equal(streams.graph.length,total.graph);
 if(changed){await writeFile(target+'.new',bytes);await rename(target+'.new',target);}
 console.log({counts,changed,bytes:bytes.length});
}finally{await server.close();}
