import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Periods, ValueChart, type ChartPeriod } from '../../components/ValueChart';
import { useKaiKlok } from '../../components/useKaiKlok';
import { epochMsFromPulse } from '../../../native/receiz/app/utils/kai_pulse';
import { chartDateLabel, chartPeriodBounds, chartPeriodPoints } from '../../core/chart-history';
import { formatMoney, formatUnits } from '../../core/money';
import { PublicDocumentFormatContext } from '../../core/public-document-format';
import { currencyPricesAlreadySelected, unitDollars,emptyCurrencyPriceHistory, emptyCurrencyTrades, heldCurrencyPriceHistory, heldCurrencyTrades, subscribeCurrencyPriceHistory } from '../../receiz/currency-ledger-view';
import type { PublicCurrencyActivity } from '../../receiz/currency-ledger-view';
import { formatPlacementDuration } from '../../receiz/native-service-placement';
import { spotlightTrafficHistory } from './spotlight-traffic-history';

function CurrencyPriceTimeline({points, period, setPeriod, symbol}: {
  points: readonly {at:string;usdCents:string;unitMicros?:string}[];
  period: ChartPeriod;
  setPeriod(period: ChartPeriod): void;
  symbol: string;
}) {
  const format = useContext(PublicDocumentFormatContext);
  const { pulse } = useKaiKlok(true, 0);
  const last = points.at(-1)!;
  const end = Number(epochMsFromPulse(pulse));
  // The last signed quote remains in effect while time advances. This point
  // belongs to the display only and never enters the Ledger or trade tape.
  const carried = end > Date.parse(last.at) ? {...last, at:new Date(end).toISOString()} : null;
  const timeline = carried ? [...points, carried] : points;
  const visible = chartPeriodPoints(timeline, period), range = chartPeriodBounds(timeline, period);
  const previous = range && visible[0] && timeline[timeline.indexOf(visible[0])-1];
  const graph = previous && range ? [{...previous, at:new Date(range.start).toISOString()}, ...visible] : visible;
  const date = (at:string) => chartDateLabel(Date.parse(at), period, range, format ?? undefined);
  const liveTime = carried && new Date(end).toLocaleString(format?.locale, {
    month:'short', day:'numeric', hour:'numeric', minute:'2-digit', second:'2-digit',
    ...(format && {timeZone:format.timeZone}),
  });
  return <>
    <ValueChart key="price" values={graph.map(point=>point.unitMicros?Number(point.unitMicros)/1e6:Number(point.usdCents)/100)}
      times={graph.map(point=>Date.parse(point.at))} timeRange={range} interpolation="step"
      label={`${symbol} purchase price in US dollars`}
      tooltip={index=>({value:graph[index].unitMicros?unitDollars(graph[index].unitMicros!):formatMoney(graph[index].usdCents),label:graph[index]===carried?`Last verified price · ${date(graph[index].at)}`:date(graph[index].at)})}/>
    <Periods value={period} onChange={setPeriod}/>
    {range&&<div className="chart-date-range"><span>{date(new Date(range.start).toISOString())}</span>
      <time dateTime={new Date(range.end).toISOString()}>{liveTime ?? date(new Date(range.end).toISOString())}</time></div>}
  </>;
}

export function useCurrencyLedger(assetId:string,symbol:string,openLedger:boolean|'held'){
  useEffect(() => {
    if (!openLedger || heldCurrencyPriceHistory(assetId,symbol).length) return;
    let active = true;
    void import('../../receiz/public-ledger-continuity').then(async ledger => {
      if (!active) return;
      const held = await ledger.readHeldPublicLedger();
      if (held && active && !currencyPricesAlreadySelected(held.artifactSha256)) await ledger.publicLedgerDisplayRows(held,[]);
      if (active && openLedger === true && navigator.onLine !== false && !heldCurrencyPriceHistory(assetId,symbol).length) {
        const current = await ledger.synchronizePublicLedger();
        if (current && active && !heldCurrencyPriceHistory(assetId,symbol).length)
          await ledger.publicLedgerDisplayRows(current,[]);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [assetId,openLedger,symbol]);
}

export function CurrencyPriceHistory({assetId, symbol, opening, openLedger = false, discoverTraffic = false, hideHeadline = false, chartOnly = false}: {
  assetId: string;
  symbol: string;
  opening?: {priceUsdCentsPerUnit:string; at:string|null};
  openLedger?: boolean | 'held';
  hideHeadline?: boolean;
  chartOnly?: boolean;
  discoverTraffic?: boolean;
}) {
  const format = useContext(PublicDocumentFormatContext);
  const [period, setPeriod] = useState<ChartPeriod>('ALL');
  const [metric, setMetric] = useState<'price'|'volume'|'traffic'>(discoverTraffic&&!chartOnly?'traffic':'price');
  const recorded = useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>heldCurrencyPriceHistory(assetId,symbol),emptyCurrencyPriceHistory);
  const trades = useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>heldCurrencyTrades(assetId,symbol),emptyCurrencyTrades);
  const volume = useMemo(() => {
    const chronological = [...trades].reverse();
    const visible = chartPeriodPoints(chronological,period);
    let bought = 0n, sold = 0n, tradedValue = 0n, completeValue = true;
    const points = visible.map(trade => {
      if (trade.side === 'buy') bought += BigInt(trade.quantityMicro);
      else sold += BigInt(trade.quantityMicro);
      if (trade.tradeUsdCents === undefined) completeValue = false;
      else tradedValue += BigInt(trade.tradeUsdCents);
      return {at:trade.at,unitsMicro:(bought+sold).toString()};
    });
    return {points, range:chartPeriodBounds(chronological,period), bought, sold, tradedValue, completeValue};
  },[trades,period]);
  useCurrencyLedger(assetId,symbol,openLedger);
  const [side,setSide] = useState<'all'|'buy'|'sell'>('all');
  const [shown,setShown] = useState(8);
  const activity = side==='all' ? trades : trades.filter(trade=>trade.side===side);
  const time = new Intl.DateTimeFormat(format?.locale,{dateStyle:'medium',timeStyle:'medium',timeZone:format?.timeZone});
  const points: readonly {at:string;usdCents:string;unitMicros?:string}[] = recorded.length ? recorded : opening?.at && Number.isFinite(Date.parse(opening.at))
    ? [{at:opening.at,usdCents:opening.priceUsdCentsPerUnit}] : [];
  const executed=points.at(-1)?.unitMicros;
  const latest = points.at(-1)?.usdCents ?? opening?.priceUsdCentsPerUnit;
  const pulsesPerUnit = recorded.at(-1)?.pulsesPerUnit;
  if (!latest && !discoverTraffic) return null;
  const showVolume = metric === 'volume' && volume.points.length > 0;
  const showTraffic = !showVolume && discoverTraffic && (metric === 'traffic'||chartOnly&&!points.length);
  const showPrice = !showVolume && !showTraffic && points.length > 0;
  const traffic = showTraffic ? chartPeriodPoints(spotlightTrafficHistory,period) : [];
  const displayedRange = showTraffic ? chartPeriodBounds(spotlightTrafficHistory,period) : showVolume ? volume.range : undefined;
  const count = (value:number) => value.toLocaleString(format?.locale);
  const pointDate = (at:string) => chartDateLabel(Date.parse(at),period,displayedRange,showTraffic?{locale:format?.locale??'en-US',timeZone:'UTC'}:format??undefined);
  return <section aria-label={`${symbol} purchase price`}>
    {latest&&!hideHeadline&&<div className="asset-price public-asset-price">
      <strong className="asset-price-amount">{executed?unitDollars(executed):formatMoney(latest)}</strong>
      <span>{executed?'Last trade':'Purchase price'} per {symbol}</span>
    </div>}
    {pulsesPerUnit&&<div className="detail-list"><div><span>Latest verified placement rate</span>
      <strong>{formatPlacementDuration(BigInt(pulsesPerUnit)*1_000_000n)} per {symbol}</strong></div></div>}
    {(points.length>0||discoverTraffic)&&<div className="asset-chart">
      {(trades.length>0||discoverTraffic)&&<div className="segmented currency-chart-metrics" role="group" aria-label="Currency chart">
        <button type="button" className={!showVolume&&!showTraffic?'active':''} aria-pressed={!showVolume&&!showTraffic} onClick={()=>setMetric('price')}>Price</button>
        {trades.length>0&&<button type="button" className={showVolume?'active':''} aria-pressed={showVolume} onClick={()=>setMetric('volume')}>Volume</button>}
        {discoverTraffic&&<button type="button" className={showTraffic?'active':''} aria-pressed={showTraffic} onClick={()=>setMetric('traffic')}>Traffic</button>}
      </div>}
      {showTraffic?<><p className="small-copy">{count(traffic.reduce((sum,point)=>sum+point.impressions,0))} recorded Discover card impressions</p>
        <ValueChart key="traffic" values={traffic.map(point=>point.impressions)} times={traffic.map(point=>Date.parse(point.at))}
          timeRange={displayedRange} interpolation="step" label="Historical Discover card impressions by UTC day"
          tooltip={index=>({value:`${count(traffic[index].impressions)} impressions`,label:pointDate(traffic[index].at)})}/></>
      :showVolume?<ValueChart key="volume" values={volume.points.map(point=>Number(point.unitsMicro)/1_000_000)}
        times={volume.points.map(point=>Date.parse(point.at))} timeRange={displayedRange} interpolation="step" color="green"
        label={`${symbol} cumulative volume`}
        tooltip={index=>({value:`${formatUnits(volume.points[index].unitsMicro)} ${symbol} traded`,label:pointDate(volume.points[index].at)})}/>
      :showPrice?<CurrencyPriceTimeline points={points} symbol={symbol} period={period} setPeriod={setPeriod}/>:null}
      {!showPrice&&<Periods value={period} onChange={setPeriod}/>}
      {displayedRange&&<div className="chart-date-range"><span>{pointDate(new Date(displayedRange.start).toISOString())}</span>
        <span>{pointDate(new Date(displayedRange.end).toISOString())}</span></div>}
    </div>}
    {!chartOnly&&volume.points.length>0&&<dl className="currency-market-stats" aria-label={`${symbol} market activity`}>
      <div><dt>Bought</dt><dd>{formatUnits(volume.bought.toString())} {symbol}</dd></div>
      <div><dt>Sold</dt><dd>{formatUnits(volume.sold.toString())} {symbol}</dd></div>
      {volume.completeValue&&<div><dt>Traded value</dt><dd>{formatMoney(volume.tradedValue.toString())}</dd></div>}
    </dl>}
    {!chartOnly&&trades.length>0&&<section className="currency-trade-tape" aria-label={`${symbol} recent trades`}>
      <div className="section-heading"><h2>Recent trades</h2></div>
      <div className="segmented currency-trade-filters" role="group" aria-label="Trade direction">
        {(['all','buy','sell'] as const).map(value=><button type="button" key={value} data-side={value} aria-pressed={side===value}
          className={side===value?'active':''} onClick={()=>{setSide(value);setShown(8);}}>
          {value==='all'?'All':value==='buy'?'Buy':'Sell'}</button>)}
      </div>
      <table>
        <thead><tr><th scope="col">Trade</th><th scope="col">Unit quote</th><th scope="col">Total</th></tr></thead>
        <tbody>{activity.slice(0,shown).map(trade=><tr key={trade.id}>
          <td><strong><span className="currency-trade-side" data-side={trade.side}>{trade.side==='buy'?'Buy':'Sell'}</span> · {formatUnits(trade.quantityMicro)} {symbol}</strong>
            <time dateTime={trade.at} title={`Kai ${trade.kaiUPulse}`}>{time.format(new Date(trade.at))}</time></td>
          <td>{trade.unitMicros?unitDollars(trade.unitMicros):formatMoney(trade.priceUsdCentsPerUnit)}</td>
          <td>{trade.tradeUsdCents===undefined?'—':formatMoney(trade.tradeUsdCents)}</td>
        </tr>)}</tbody>
      </table>
      {!activity.length&&<p className="body-copy small-copy">{side==='buy'?'No buys in the held history.':'No sells in the held history.'}</p>}
      {activity.length>shown&&<button type="button" className="text-button" onClick={()=>setShown(count=>count+8)}>Show older trades</button>}
    </section>}
  </section>;
}

export function currencyActivitySummary(currency: PublicCurrencyActivity) {
  return currency.quantityMicro === undefined ? currency.symbol
    : `${formatUnits(currency.quantityMicro)} ${currency.symbol}`;
}
