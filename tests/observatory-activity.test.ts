import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {mergePublicRecords,parsePublicNetworkPage} from '../src/receiz/public-network';
import {parsePublicNetworkCache} from '../src/receiz/public-network-cache';
import {restorePublicNetworkRows} from '../src/receiz/public-network-bootstrap';
import {ledgerRecordedTime} from '../src/receiz/ledger-inspection';
import type {PublicRecord} from '../src/receiz/public-network';
import {marketPulseTime} from '../src/receiz/market-projection/coordinates';
import {activityWindow,carriedActivityHistory,indexActivity,ledgerLink,recentActivityRecord} from '../src/observatory/activity';
const anchor=Date.parse('2026-11-18T16:10:00Z');
function row(id:string, at:number|null):PublicRecord {
  return {id:'actions:'+id,source:'actions',sourceId:id,authority:'public-source-projection',kind:'record',title:id,detail:'',actor:null,time:at===null?null:new Date(at).toISOString(),amountUsdCents:null,kaiUpulse:null,pulse:null,sourceUrl:null,evidence:{}};
}
describe('Observatory public activity',()=>{
  it('separates sources, undated records and private account history',()=>{
    const indexed=indexActivity([row('public',anchor),row('undated',null),{...row('private',anchor),authority:'account-source-projection'},{...row('held',anchor),origin:'identity-carried'}]);
    expect(indexed.counts.actions).toBe(2);
    expect(indexed.streams.actions.map(item=>item.record.sourceId)).toEqual(['public']);
    expect(indexed.counts.wallet).toBe(0);
  });
  it('dates a graph claim by its carried event pulse and leaves sort-only records undated',()=>{
    const claim={...row('claim',null),source:'graph' as const,kind:'market-asset',pulse:'10786103'};
    const score={...row('score',null),source:'graph' as const,kind:'sports-event',details:{sortKaiPulse:'10786103'}};
    const data=indexActivity([claim,score]);
    expect(data.counts.graph).toBe(2);
    expect(data.streams.graph.map(p=>p.time)).toEqual([marketPulseTime(10786103)]);
  });
  it('carries public sports display dates through thin refresh and cold reopen without inventing Kai',()=>{
    const wire=JSON.parse(gunzipSync(readFileSync('public/receiz-public-ledger.json.gz.bin')).toString());
    wire.records=wire.records.filter((r:PublicRecord)=>r.source==='graph');
    const graph=parsePublicNetworkCache(wire);
    const index=indexActivity(graph.records);
    expect(index.streams.graph).toHaveLength(index.counts.graph);
    const sports=graph.records.filter(r=>r.kind==='sports-event'||r.kind==='card-pack');
    expect(sports.length).toBeGreaterThanOrEqual(3924);
    const packs=new Map<string,number>();
    for(const row of sports){
      if(row.kind!=='card-pack'||row.details?.packRecordedAt===undefined)continue;
      const at=Number(row.details.packRecordedAt);
      expect(row.details.cardIssuedAt).toBeUndefined();
      expect(row.pulse).toBeNull();expect(row.kaiUpulse).toBeNull();
      expect(ledgerRecordedTime(row)).toBeNull();
      expect(packs.get(row.detail)??at).toBe(at);
      packs.set(row.detail,at);
    }
    expect(packs.size).toBeGreaterThanOrEqual(746);
    const pack=sports.find(r=>r.details?.packRecordedAt)!;
    const oldDetails={...pack.details,cardIssuedAt:Number(pack.details!.packRecordedAt)+3};
    delete (oldDetails as Record<string,unknown>).packRecordedAt;
    const old={...pack,details:oldDetails};
    expect(mergePublicRecords([pack],[old])).toEqual([pack]);
    expect(mergePublicRecords([old],[pack])).toEqual([pack]);
    const thin=sports.map(row=>{
      const details={...row.details};delete details.cardIssuedAt;delete details.packRecordedAt;delete details.scoreObservedAt;
      return {...row,details};
    });
    expect(mergePublicRecords(sports,thin)).toBe(sports);
    const restored=restorePublicNetworkRows({...graph,records:thin},null,sports);
    expect(restored).toEqual(sports);
    expect(restorePublicNetworkRows({...graph,records:restored},null,sports)).toBe(restored);
    for(const kind of ['sports-event','card-pack']){
      const held=sports.find(r=>r.kind===kind)!;
      expect(ledgerRecordedTime(held)).toBeNull();
      expect(held.kaiUpulse).toBeNull();expect(held.pulse).toBeNull();
      const incoming=thin[sports.indexOf(held)];
      const stronger={...incoming,pulse:'10786103'};
      expect(mergePublicRecords([stronger],[held])[0].pulse).toBe(stronger.pulse);
      const different=mergePublicRecords([{...held,evidence:{proofHead:'a'}}],[{...incoming,evidence:{proofHead:'b'}}]);
      expect(indexActivity(different).streams.graph).toHaveLength(0);
      const changed=kind==='sports-event'?{...incoming,details:{fundingOrigin:{source:'/game/sports/economy · 000000000000'}}}
        :{...incoming,valueOperands:{...incoming.valueOperands,claimHash:'0'.repeat(64)}};
      expect(indexActivity(mergePublicRecords([held],[changed])).streams.graph).toHaveLength(0);
      const [actual]=parsePublicNetworkPage('graph',{ok:true,ledgerRows:[{id:held.sourceId,ledgerKind:kind,eventKaiPulse:10786103}]}).records;
      expect(indexActivity(mergePublicRecords([held],[actual])).streams.graph[0].time).toBe(marketPulseTime(10786103));
      expect(ledgerRecordedTime(actual)).toBe(new Date(marketPulseTime(10786103)).toISOString());
    }
  },15000);
  it('preserves exact UTC interval boundaries, density counts and the paused cutoff as observations arrive',()=>{
    const halfHour=1_800_000,start=anchor-48*halfHour;
    const index=indexActivity([row('first',start),row('prior',start-1),row('second',start+halfHour),row('latest',anchor),row('future',anchor+1)]);
    const plotted=activityWindow(index.streams.actions,'24H',anchor);
    expect(plotted.buckets[0].map(r=>r.sourceId)).toEqual(['first']);
    expect(plotted.buckets[1].map(r=>r.sourceId)).toEqual(['second']);
    expect(plotted.buckets.at(-1)?.map(r=>r.sourceId)).toEqual(['latest']);
    expect(plotted.total).toBe(3);
    expect(plotted.density.reduce((a,b)=>a+b,0)).toBe(plotted.total);
    const shifted=activityWindow(index.streams.actions,'24H',anchor+1);
    expect(shifted.total).toBe(3);
    expect(shifted.buckets.flat().map(r=>r.sourceId)).toEqual(['second','future','latest']);
  });
  it('spans every range through the observation and keeps a future calendar entry outside all time',()=>{
    const first=anchor-420*86400000;
    const records=indexActivity([row('first',first),row('latest',anchor),row('calendar',anchor+14*86400000)]).streams.actions;
    for(const period of ['1H','24H','7D','30D','90D','1Y','All'] as const){
      const frame=activityWindow(records,period,anchor);
      expect(frame.end).toBe(anchor);
      expect(frame.buckets.at(-1)?.[0].sourceId).toBe('latest');
      expect(frame.total).toBe(period==='All'?2:1);
      if(period==='All'){expect(frame.start).toBe(first);expect(frame.buckets[0][0].sourceId).toBe('first');}
    }
  });
  it('selects history within the visible range and interval, preserving earlier carried steps',()=>{
    const hour=3_600_000,hash='a'.repeat(64);
    const candidate=(id:string,time:number,source:PublicRecord['source']='graph'):PublicRecord=>({
      ...row(id,time),source,kind:'card-transfer',details:{causalLineage:{
        sourceSchema:'receiz.sports_arena.card_causal_ownership_proof.v1',collectibleId:'card',claimHash:hash,proofHash:hash,
        steps:[{id:'origin',kind:'free_claim',label:'Claimed',occurredAt:new Date(anchor-2*hour).toISOString()},{id:'transfer',kind:'transfer',label:'Transferred'}],
      }},
    });
    const index=indexActivity([candidate('older',anchor-hour),candidate('visible',anchor-30_000),row('ordinary',anchor-45_000),candidate('later',anchor+1),candidate('other-source',anchor,'actions')]);
    const graph=activityWindow(index.streams.graph,'1H',anchor);
    expect(recentActivityRecord(graph.buckets,0)?.sourceId).toBe('visible');
    expect(recentActivityRecord(graph.buckets,1)?.sourceId).toBe('older');
    expect(recentActivityRecord(graph.buckets,2)).toBeUndefined();
    expect(recentActivityRecord([graph.buckets[0]],0)?.sourceId).toBe('older');
    expect(carriedActivityHistory(recentActivityRecord(graph.buckets,0)!).steps.map(step=>step.id)).toEqual(['origin','transfer']);
    const actions=activityWindow(index.streams.actions,'1H',anchor);
    expect(recentActivityRecord(actions.buckets,0)?.sourceId).toBe('other-source');
    expect(recentActivityRecord(actions.buckets,1)?.sourceId).toBe('ordinary');
  });
  it('opens the exact public Ledger identity through its supported fragment',()=>{
    expect(ledgerLink(row('a/b:c',anchor))).toBe('/ledger/#record=actions%3Aa%2Fb%3Ac');
  });
});
