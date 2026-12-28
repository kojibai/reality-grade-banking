import { CHART_PERIODS, type ChartPeriod } from '../../core/chart-history';
import { marketPeriodPulses, marketPulseTime } from './project';
import { losesOriginalCoverage, marketCapSummary, marketHistoryBasis,marketHistoryMembership,retainMarketInterval,MARKET_HISTORY_POLICY,SHARE_MARKET_HISTORY_POLICY, type CapitalizationPoint, type MarketHistorySnapshot } from './history';
import type { MarketCapSource } from './source';
import type{PublicMarketPricingCatalog}from'./pricing-inputs';
import{currentMarketDisplayModel}from'./catalog-source';
import {marketPulseAtOrAfterTime}from'./sealed-copies';
import {mergeMarketCopyObservations}from'./copy-observations';
import {sameSportsPricingOperands}from'./sports-observations';
import {marketCapChartUsdAtPulse,prepareMarketChartProjection} from './interpolated-history';
import {prepareGlobalShareCapitalization,globalMarketCapitalizationInputs} from './global-share-capitalization';
import type {GlobalMarketCalculation} from './calculation';
import {marketHistoryOriginalAdditions,marketHistoryOriginalUnitAdditions,priorOriginalAuthorshipPricing,priorSelectionPricing} from './history-additions';
import {marketRowsUsdAtPulse} from './project';
function significantEventPulses(source:MarketCapSource):{ranked:number[];observed:number[]}{
 const events=new Map<number,number>(),observed=new Set<number>(),add=(pulse:number,value:number)=>events.set(pulse,(events.get(pulse)??0)+Math.abs(value));
 for(const birth of source.unpricedSealedBirths??[])add(marketPulseAtOrAfterTime(birth.sealedAt),birth.birthUsdValue);
 for(const row of source.valueRows){
  if(row.historyObservation){const captured=marketPulseAtOrAfterTime(row.historyObservation.at);add(captured,row.historyObservation.usdValue);observed.add(captured);}
  if(row.historyObservation?.model&&row.historyEvaluationPulse!==undefined&&!sameSportsPricingOperands(row,row.historyObservation.model)){add(row.historyEvaluationPulse,row.proofTotalValueUsd);observed.add(row.historyEvaluationPulse);}
  const seed=row.marketItem?.livePulseSeed;if(seed)add(seed.claimPulse,row.birthUsdValue);
  if(!row.sealedCopies)for(const birth of row.sealedBirths??[])add(marketPulseAtOrAfterTime(birth.sealedAt),birth.birthUsdValue);
  for(const copy of row.sealedCopies??[]){
   add(marketPulseAtOrAfterTime(copy.sealedAt),copy.birthUsdValue);let previous=copy.birthUsdValue;
   for(const observation of copy.valueHistory??[]){const pulse=observation.pulse??(observation.basis==='source-observation'&&copy.valuationPulse!==undefined&&observation===copy.valueHistory?.at(-1)?copy.valuationPulse:marketPulseAtOrAfterTime(observation.at));add(pulse,observation.usdValue-previous);if(observation.basis==='source-observation')observed.add(pulse);previous=observation.usdValue;}
  }
 }
 // A dated pricing capture also declares its coverage. Preserve that boundary
 // without presenting a model evaluation as a new performance observation.
 if(source.sportsHistorySnapshot&&source.sportsHistoryEvaluationPulse!==undefined){
  const captured=Date.parse(source.sportsHistorySnapshot.at),copies=[...(source.unpricedSealedBirths??[]),...source.valueRows.flatMap(row=>row.historyObservation?(row.sealedBirths??[]):[])];
  add(source.sportsHistoryEvaluationPulse,copies.reduce((value,copy)=>value+(Date.parse(copy.sealedAt)>captured?copy.birthUsdValue:0),0));
 }
 if(source.undatedHistory){add(source.undatedHistory.observationPulse,source.undatedHistory.observationUsd);observed.add(source.undatedHistory.observationPulse);add(source.undatedHistory.modelPulse,source.undatedHistory.observationUsd);observed.add(source.undatedHistory.modelPulse);}
 return {ranked:[...events].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([pulse])=>pulse),observed:[...observed].sort((a,b)=>a-b)};
}
/** Run at build time or in the worker; never calculate these curves on the UI thread. */
export async function buildMarketHistory(source: MarketCapSource, previous: MarketHistorySnapshot | null = null, continuing: () => boolean = () => true, yieldSample: () => Promise<void> = async () => {},current?:{catalog:PublicMarketPricingCatalog|null;pulse:number;capitalization?:boolean;requireRetained?:boolean;onCalculation?:(value:GlobalMarketCalculation)=>void;priorInput?:{source:MarketCapSource;catalog:PublicMarketPricingCatalog}}): Promise<MarketHistorySnapshot | null> {
  // A restarted worker can still hold the completed history before the
  // separate Sports rows arrive. A proof-only observation cannot erase it.
  const priorSummary=previous?.historyPolicy===SHARE_MARKET_HISTORY_POLICY?previous.summary:undefined;
  const catalog=current?.catalog;
  if(current?.capitalization&&catalog&&priorSummary?.shareCapitalization&&priorSummary.cardsInCirculation>0&&
    catalog.items.length<priorSummary.shareCapitalization.listed&&catalog.sportsCoverage!=='complete'&&
    !catalog.items.some(item=>item.category==='sports'))return null;
  if(current?.capitalization&&current.catalog){const scoped=globalMarketCapitalizationInputs(source,current.catalog);source=scoped.source;current={...current,catalog:scoped.catalog};}
  const sourceInput=source;
  if(current)source=currentMarketDisplayModel(source,current.catalog,current.pulse,previous?.copyObservations);
  const mergedCopies=mergeMarketCopyObservations(source,previous?.copyObservations);source=mergedCopies.source;
  const shares=current?.capitalization&&current.catalog?prepareGlobalShareCapitalization(source,current.catalog,!!current.onCalculation):null;
  if(shares&&(!shares.coverage.covered&&!(shares.coverage.complete&&shares.coverage.listed===0)||previous?.historyPolicy===SHARE_MARKET_HISTORY_POLICY&&previous?.summary.shareCapitalization&&shares.coverage.listed>=previous.summary.shareCapitalization.listed&&shares.coverage.covered<previous.summary.shareCapitalization.covered))return null;
  if(shares&&priorSummary&&losesOriginalCoverage(priorSummary,{...source,shareCapitalization:shares.coverage},shares.basis.length))return null;
  const policy=shares?SHARE_MARKET_HISTORY_POLICY:MARKET_HISTORY_POLICY;
  if(shares)source={...source,currentUsd:Number(shares.coverage.usdCents)/100};
  const summary=()=>({...marketCapSummary(source),...(shares?{shareCapitalization:shares.coverage}:{})});
  const publish=(value:MarketHistorySnapshot)=>{if(shares?.calculation)current?.onCalculation?.({...shares.calculation,basisSha256:value.basisSha256,sourceHash:source.proofObjectHash,generatedAt:source.generatedAt});return value;};
  const [basisSha256,membershipSha256] = await Promise.all([marketHistoryBasis(source,shares?.basis),marketHistoryMembership(source)]);
  if (!continuing()) return null;
  const closingQuoteChange=!!shares&&previous?.historyPolicy===policy&&previous.membershipSha256===membershipSha256&&previous.summary.serverPulse===source.serverPulse&&previous.basisSha256!==basisSha256;
  let addedAt:((pulse:number)=>string)|null=null,sameClosingUpdate=false,retainedTransition=false;
  if(previous?.historyPolicy===policy&&(previous.membershipSha256!==membershipSha256||!!shares&&shares.coverage.covered>(previous.summary.shareCapitalization?.covered??0)||closingQuoteChange)&&current?.catalog&&current.priorInput&&previous.summary.serverPulse<=source.serverPulse){
    const prior=current.priorInput,scoped=shares?globalMarketCapitalizationInputs(prior.source,prior.catalog):prior;
    const model=currentMarketDisplayModel(scoped.source,scoped.catalog,previous.summary.serverPulse,previous.copyObservations);
    const priorSource=mergeMarketCopyObservations(model,previous.copyObservations).source,priorShares=shares?prepareGlobalShareCapitalization(priorSource,prior.catalog):null;
    // Reuse only inputs that reproduce the exact completed publication basis.
    if(await marketHistoryBasis(priorSource,priorShares?.basis)===previous.basisSha256){
      const unsigned=(current.requireRetained&&source.serverPulse>previous.summary.serverPulse
        ? priorSelectionPricing(prior.catalog,current.catalog) : null)
        ??priorOriginalAuthorshipPricing(prior.catalog,current.catalog);
      if(unsigned){
        const model=currentMarketDisplayModel(sourceInput,unsigned,source.serverPulse,previous.copyObservations);
        const prefix=mergeMarketCopyObservations(model,previous.copyObservations).source;
        // Prove membership, other pricing models and quantities through the
        // held closing pulse with the existing continuation operators.
        retainedTransition=shares
          ? marketHistoryOriginalAdditions(priorSource,prefix,prior.catalog,unsigned,previous.summary.serverPulse)?.items.length===0
          : marketHistoryOriginalUnitAdditions(priorSource,prefix,prior.catalog,unsigned)?.length===0;
      }
      if(!retainedTransition&&shares){
        const added=marketHistoryOriginalAdditions(priorSource,source,prior.catalog,current.catalog,previous.summary.serverPulse);
        // A quote can update the current whole-pulse closing observation after
        // that pulse already entered the append. Prove all earlier quantities
        // and models unchanged; only that closing point is evaluated again.
        if(!added&&closingQuoteChange)
          sameClosingUpdate=!!marketHistoryOriginalAdditions(priorSource,source,prior.catalog,current.catalog,source.serverPulse-1);
        if(added)addedAt=prepareGlobalShareCapitalization({...source,valueRows:source.valueRows.filter(row=>row.source!=='sports-economy-card'),unpricedSealedBirths:undefined,sportsHistorySnapshot:undefined,sportsHistoryEvaluationPulse:undefined,sourceEvaluation:undefined,undatedHistory:undefined},added).at;
      }else if(!retainedTransition){
        const rows=marketHistoryOriginalUnitAdditions(priorSource,source,prior.catalog,current.catalog);
        if(rows)addedAt=pulse=>String(Math.round(marketRowsUsdAtPulse(rows,pulse,true)*100));
      }
    }
  }
  const sameBasis = previous?.historyPolicy===policy && previous?.basisSha256 === basisSha256 && previous.summary.serverPulse <= source.serverPulse;
  const matchingMembership=previous?.historyPolicy===policy&&previous?.membershipSha256===membershipSha256&&previous.summary.serverPulse<=source.serverPulse;
  // A saved newer collection must survive while its matching operands load.
  // Identical operands can still advance locally without replacing that capture.
  if(previous&&previous.historyPolicy===policy&&Date.parse(source.generatedAt)<Date.parse(previous.summary.generatedAt)){
    if(!sameBasis)return null;
    source={...source,...previous.summary,serverPulse:source.serverPulse,currentUsd:source.currentUsd};
  }
  if (sameBasis && previous.summary.serverPulse === source.serverPulse && previous.summary.currentUsd === source.currentUsd) return publish({ ...previous, summary: summary() });
  const context=prepareMarketChartProjection(source),memo = new Map<number, CapitalizationPoint>(), series = {} as Record<ChartPeriod, CapitalizationPoint[]>;
  const discovered=significantEventPulses(source);
  const events={ranked:[...new Set([...discovered.ranked,...(retainedTransition?previous?.eventPulses??[]:[]),...(shares?.events??[])])].filter(pulse=>pulse>=source.firstIssuancePulse&&pulse<=source.serverPulse),observed:[...new Set([...discovered.observed,...(shares?.events??[])])].filter(pulse=>pulse>=source.firstIssuancePulse&&pulse<=source.serverPulse).sort((a,b)=>a-b)};
  const eventPulses=[...events.ranked].sort((a,b)=>a-b),protectedPulses=new Set(eventPulses);
  if(eventPulses.length>100000)throw Error('Public market event coverage exceeds capacity.');
  const knownEvents=new Set(previous?.eventPulses??[]),knownObservations=new Set(previous?.observationPulses??[]),newObservations=new Set(events.observed.filter(pulse=>!knownObservations.has(pulse)));
  const sameMembership=!!previous&&(retainedTransition||matchingMembership&&(previous.summary.serverPulse<source.serverPulse||newObservations.size>0||sameClosingUpdate));
  if(current?.requireRetained&&(!previous||!(sameBasis||sameMembership||addedAt)))throw Error('PUBLIC_MARKET_HISTORY_PREFIX_REQUIRED');
  // A dated feed can arrive behind the locally projected head. Keep earlier
  // records, then replay projections from the newly supplied observation.
  // An accepted selection or authorship change updates current valuation. Earlier
  // completed observations keep their actual historical model.
  const replaceFrom=retainedTransition?Math.min(source.serverPulse,previous!.summary.serverPulse+1)
    :sameMembership&&!sameBasis&&newObservations.size?Math.min(...newObservations):sameClosingUpdate?source.serverPulse:Infinity;
  // One index for all ranges; avoid repeated flattening and sorting per point.
  const heldPoints=previous&&(sameMembership&&!sameBasis||!!addedAt)?[...new Map(Object.values(previous.series).flat().map(point=>[point.pulse,point])).values()].sort((a,b)=>a.pulse-b.pulse):[];
  const heldByPulse=new Map(heldPoints.map(point=>[point.pulse,point]));
  const heldAt=(pulse:number)=>{let lo=0,hi=heldPoints.length;while(lo<hi){const mid=(lo+hi)>>>1;if(heldPoints[mid].pulse<=pulse)lo=mid+1;else hi=mid;}return heldPoints[lo-1];};
  const point = async (pulse: number) => {
    if (!memo.has(pulse)) {
      const held=!addedAt&&sameMembership&&!sameBasis&&pulse<replaceFrom&&pulse<=previous.summary.serverPulse?heldAt(pulse):undefined;
      const added=addedAt&&pulse<=previous!.summary.serverPulse?heldByPulse.get(pulse):undefined;
      const delta=added?BigInt(addedAt!(pulse)):0n;
      memo.set(pulse,added&&delta===0n?added:{ at: new Date(marketPulseTime(pulse)).toISOString(), pulse, usdCents:added?(BigInt(added.usdCents)+delta).toString():held?.usdCents??shares?.at(pulse)??String(Math.round(marketCapChartUsdAtPulse(source, pulse,context) * 100)) });
      if(!added)await yieldSample();
    }
    return memo.get(pulse)!;
  };
  for (const period of CHART_PERIODS) {
    const pulses = marketPeriodPulses(source, period);
    if (previous&&(sameBasis||sameMembership||addedAt)) {
      const additions=events.ranked.filter(pulse=>(pulse>previous.summary.serverPulse||newObservations.has(pulse)||(!!addedAt||retainedTransition)&&!knownEvents.has(pulse))&&pulse>pulses[0]&&pulse<source.serverPulse);
      const retained=new Map<number,CapitalizationPoint>();
      for(const prior of previous.series[period]){if(!continuing())return null;retained.set(prior.pulse,addedAt||prior.pulse>=replaceFrom?await point(prior.pulse):prior);}
      for(const pulse of new Set([...additions,...pulses.filter(pulse=>pulse>previous.summary.serverPulse)])){if(!continuing())return null;retained.set(pulse,await point(pulse));}
      series[period] = retainMarketInterval([...retained.values()].sort((a,b)=>a.pulse-b.pulse), await point(pulses[0]), await point(source.serverPulse),protectedPulses);
    }
    else {
      series[period] = [];
      const sampled=[...new Set([...pulses,...events.ranked.filter(pulse=>pulse>=pulses[0]&&pulse<=source.serverPulse)])].sort((a,b)=>a-b);
      for (const pulse of sampled) { if (!continuing()) return null; series[period].push(await point(pulse)); }
    }
    if (!continuing()) return null;
  }
  return publish({ schema: 'bank.public-market-history.v1',historyPolicy:policy,eventPulses,basisSha256,membershipSha256,observationPulses:events.observed,copyObservations:mergedCopies.tape,summary: summary(), series });
}
