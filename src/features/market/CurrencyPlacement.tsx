import { useEffect, useState } from 'react';
import { AmountInput } from '../../components/AmountInput';
import { InlineOpening } from '../../components/InlineOpening';
import { exactAmount, formatMoney, formatUnits, parseAmount, SCALE } from '../../core/money';
import { bankOperationDollars } from '../../receiz/bank-operations';
import type { OpenIdentity } from '../../receiz/native-identity';
import { formatPlacementDuration, placementPreview, placementRequestMaximumHold, placementSchedule, preparePlacementOffer, type FundedPlacementRequest, type PlacementAction, type PlacementSchedule, type PlacementSlot } from '../../receiz/native-service-placement';
import { walletPointTime } from '../../receiz/wallet-series';
import { NativeOperation } from '../account/NativeOperation';

const status = {reserved:'Reserved',started:'Live',delivered:'Delivered',cancelled:'Cancelled',expired:'Expired'} as const;
const formatter = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const moment = (pulse:string) => formatter.format(new Date(walletPointTime(pulse)));
const venueName = (id:string) => id==='bankeiz-discover'?'Discover':id;

const secondFormatter = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'medium'});
const preciseMoment = (pulse:string) => secondFormatter.format(new Date(walletPointTime(pulse)));

export function CurrencyPlacement({identity,assetId,symbol,onRefresh}:{identity:OpenIdentity;assetId:string;symbol:string;onRefresh():void}) {
  const [revision,reload]=useState(0);
  const [availability,setAvailability]=useState<{
    identity:OpenIdentity;assetId:string;schedule?:PlacementSchedule;failed?:boolean;
  }>();
  const [original,setOriginal]=useState('');
  const [slotIndex,setSlot]=useState('');
  const [amount,setAmount]=useState('');
  const [cancel,setCancel]=useState<string>();
  const [fundedRequestId,setFundedRequest]=useState('');
  const [closedRequests,setClosedRequests]=useState<ReadonlySet<string>>(()=>new Set());
  const [message,setMessage]=useState('');
  useEffect(()=>{
    setOriginal('');setSlot('');setAmount('');setCancel(undefined);setFundedRequest('');setClosedRequests(new Set());setMessage('');
  },[identity,assetId]);
  useEffect(()=>{
    let open=true;
    void placementSchedule(identity,assetId).then(schedule=>{
      if(open)setAvailability({identity,assetId,schedule});
    }).catch(()=>{
      if(open)setAvailability(previous=>({
        identity,assetId,failed:true,
        schedule:previous?.identity===identity&&previous.assetId===assetId?previous.schedule:undefined,
      }));
    });
    return ()=>{open=false;};
  },[identity,assetId,revision]);
  const current=availability?.identity===identity&&availability.assetId===assetId?availability:undefined;
  const schedule=current?.schedule, failed=current?.failed;
  if(failed&&!schedule)return <p role="status">Placement availability is unavailable. <button type="button" className="text-button"
    onClick={()=>{setAvailability(undefined);reload(value=>value+1);}}>Try again</button></p>;
  if(!schedule)return <InlineOpening label="Checking available placements"/>;
  const selected=slotIndex===''?undefined:schedule.slots[Number(slotIndex)];
  const selectedOriginal=schedule.originals.find(item=>item.id===original);
  const rate=selected?.pulsesPerUnit;
  const demandVenue=schedule.demandVenues?.find(venue=>venue.venueId===selected?.venueId);
  const fundedRequests=schedule.fundedRequests?.filter(request=>!closedRequests.has(request.id))??[];
  const matchingRequests=selectedOriginal&&selected&&selected.quantityIncrementMicro&&demandVenue
    ? fundedRequests.filter(request=>request.venueId===selected.venueId&&request.originalId===selectedOriginal.id
      &&BigInt(request.maximumPriceUsdCents)>=BigInt(demandVenue.priceUsdCentsPerUnit)
      &&BigInt(request.quantityMicro)<=BigInt(selected.quantityMicro)
      &&BigInt(request.quantityMicro)%BigInt(demandVenue.quantityIncrementMicro)===0n)
    : [];
  const fundedRequest=matchingRequests.find(request=>request.id===fundedRequestId);
  const spendAmount=fundedRequest?formatUnits(fundedRequest.quantityMicro):amount;
  let terms:PlacementSlot|undefined;
  let amountError='';
  if(selected&&(!fundedRequestId||fundedRequest)&&(rate===undefined||spendAmount.trim())) {
    try {terms=placementPreview(selected,spendAmount);}
    catch(cause){amountError=cause instanceof Error?cause.message:'Enter a valid spend amount.';}
  }
  const displayMoment=rate===undefined?moment:preciseMoment;
  const duration=terms&&rate!==undefined
    ? formatPlacementDuration(BigInt(terms.endKaiUPulse)-BigInt(terms.startKaiUPulse)) : undefined;
  const cancellation=schedule.bookings.find(booking=>booking.id===cancel&&booking.status==='reserved');
  const resetPlacement=()=>{
    setSlot('');setAmount('');setCancel(undefined);setFundedRequest('');
  };
  const complete=(result:Readonly<{status:string}>,notice:string)=>{
    if(result.status!=='committed')return;
    setMessage(notice);resetPlacement();reload(value=>value+1);
  };
  const reloadAfterRequest=()=>{
    reload(value=>value+1);
    onRefresh();
  };
  const closeRequest=(id:string,notice:string)=>{
    // The committed command closes this exact request even if the schedule read fails.
    setClosedRequests(previous=>new Set(previous).add(id));
    setMessage(notice);reloadAfterRequest();
  };
  const refreshAvailability=()=>{setSlot('');setFundedRequest('');reload(value=>value+1);};
  return <section aria-label="Placement booking">
    {message&&<p role="status">{message}</p>}
    {failed&&<p role="status">Could not refresh placement availability.</p>}
    {schedule.originals.length>0&&(schedule.slots.length>0||Boolean(schedule.demandVenues?.length))&&
      <label className="form-field"><span>Original</span><select aria-label="Original" value={original} onChange={event=>{setOriginal(event.currentTarget.value);setFundedRequest('');}}>
        <option value="">Choose an Original</option>{schedule.originals.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>}
    {schedule.slots.length>0&&schedule.originals.length>0?<>
      <label className="form-field"><span>Available placement</span><select aria-label="Available placement" value={slotIndex} onChange={event=>{setSlot(event.currentTarget.value);setFundedRequest('');}}>
        <option value="">Choose a placement</option>{schedule.slots.map((slot,index)=><option key={`${slot.venueId}:${slot.startKaiUPulse}`} value={index}>
          {venueName(slot.venueId)} · {moment(slot.startKaiUPulse)} · {slot.pulsesPerUnit===undefined?'':'Up to '}{formatUnits(slot.quantityMicro)} {symbol}
        </option>)}
      </select></label>
      {selected&&rate!==undefined&&<>
        {(matchingRequests.length>0||fundedRequestId)&&<label className="form-field"><span>Use a funded wait request</span>
          <select aria-label="Use a funded wait request" value={fundedRequestId} onChange={event=>setFundedRequest(event.currentTarget.value)}>
            <option value="">Use existing credits</option>
            {fundedRequestId&&!fundedRequest&&<option value={fundedRequestId}>Wait request no longer matches</option>}
            {matchingRequests.map(request=><option key={request.id} value={request.id}>
              {formatUnits(request.quantityMicro)} {symbol} · up to {formatMoney(request.maximumPriceUsdCents)} per {symbol} · expires {preciseMoment(request.expiresAtKaiUPulse)}
            </option>)}
          </select></label>}
        <div className="detail-list">
          <div><span>Time per {symbol}</span><strong>{formatPlacementDuration(BigInt(rate)*SCALE)}</strong></div>
          <div><span>Maximum spend for this placement</span><strong>{formatUnits(selected.quantityMicro)} {symbol}</strong></div>
        </div>
        {fundedRequest
          ? <p className="small-copy">Use {formatUnits(fundedRequest.quantityMicro)} {symbol} from your wait request. Any unused held balance will be returned.</p>
          : <AmountInput label="Credits to spend" value={amount} onChange={setAmount} suffix={symbol} />}
        {amountError&&<p className="small-copy" role="status">{amountError}</p>}
        {duration&&<p className="small-copy" aria-live="polite">Placement duration · {duration}</p>}
      </>}
      {terms&&selectedOriginal&&<NativeOperation identity={identity}
        inputKey={JSON.stringify([schedule.assetDigest,selectedOriginal.id,terms,fundedRequest?.id,revision])}
        title="Placement booking" confirmLabel="Reserve placement" committedTitle="Placement reserved."
        reviewDetails={<div className="detail-list"><div><span>Original</span><strong>{selectedOriginal.title}</strong></div>
          <div><span>Placement</span><strong>{venueName(terms.venueId)} · {displayMoment(terms.startKaiUPulse)} to {displayMoment(terms.endKaiUPulse)}</strong></div>
          {duration&&<div><span>Placement duration</span><strong>{duration}</strong></div>}
          <div><span>Credits reserved</span><strong>{formatUnits(terms.quantityMicro)} {symbol}</strong></div>
          {fundedRequest&&<div><span>Funded request ceiling</span><strong>{formatMoney(fundedRequest.maximumPriceUsdCents)} per {symbol}</strong></div>}
        </div>}
        input={()=>preparePlacementOffer(identity,assetId,selectedOriginal.id,terms,schedule.assetDigest,fundedRequest?.id)}
        onRefresh={fundedRequest?()=>{
          resetPlacement();closeRequest(fundedRequest.id,'Your placement is reserved.');
        }:onRefresh}
        onResult={result=>{if(!fundedRequest)complete(result,'Your placement is reserved.');}}>
        <p className="body-copy">{selectedOriginal.title} · {venueName(terms.venueId)} · {displayMoment(terms.startKaiUPulse)} to {displayMoment(terms.endKaiUPulse)}</p>
        {!fundedRequest&&<p className="small-copy">{formatUnits(terms.quantityMicro)} {symbol} will be held until the placement starts.</p>}
      </NativeOperation>}
    </>:<p className="body-copy">{schedule.slots.length?'Add a public Original to your Showcase to book a placement.':'There are no available placements right now.'}</p>}
    {(failed||schedule.slots.some(slot=>slot.pulsesPerUnit!==undefined)||Boolean(schedule.demandVenues?.length))&&
      <button type="button" className="text-button" onClick={refreshAvailability}>Refresh availability</button>}
    {(Boolean(schedule.demandVenues?.length)||fundedRequests.length>0)&&<PlacementWaitRequests
      identity={identity} schedule={schedule} original={selectedOriginal} symbol={symbol} fundedRequests={fundedRequests}
      onRefresh={reloadAfterRequest} onNotice={setMessage} onCloseRequest={closeRequest}/>}
    {schedule.bookings.length>0&&<><h2>Your placements</h2><ul className="detail-list">
      {schedule.bookings.map(booking=><li key={booking.id}>
        <strong>{venueName(booking.venueId)} · {status[booking.status]}</strong> <span>{moment(booking.startKaiUPulse)}</span>
        {booking.status==='reserved'&&<button type="button" className="text-button" onClick={()=>setCancel(booking.id)}>Cancel placement</button>}
      </li>)}
    </ul></>}
    {cancellation&&<NativeOperation identity={identity} inputKey={`${schedule.assetDigest}:${cancellation.id}`} title="Placement cancellation"
      confirmLabel="Cancel and return credits" committedTitle="Placement cancelled."
      reviewDetails={<p className="body-copy">{venueName(cancellation.venueId)} · {moment(cancellation.startKaiUPulse)} · {formatUnits(cancellation.quantityMicro)} {symbol} returned</p>}
      input={()=>({kind:'book-currency-service',assetDigest:schedule.assetDigest,placement:{kind:'cancel-service-placement',bookingId:cancellation.id}})}
      onRefresh={onRefresh} onResult={result=>complete(result,'The reserved credits were returned.')}>
      <p className="body-copy">Cancel the {moment(cancellation.startKaiUPulse)} placement and return {formatUnits(cancellation.quantityMicro)} {symbol}.</p>
    </NativeOperation>}
  </section>;
}

function PlacementWaitRequests({identity,schedule,original,symbol,fundedRequests,onRefresh,onNotice,onCloseRequest}:{
  identity:OpenIdentity;schedule:PlacementSchedule;original?:PlacementSchedule['originals'][number];symbol:string;
  fundedRequests:readonly FundedPlacementRequest[];
  onRefresh():void;onNotice(message:string):void;onCloseRequest(id:string,notice:string):void;
}) {
  const [venueId,setVenue]=useState('');
  const [amount,setAmount]=useState('');
  const [maximum,setMaximum]=useState('');
  const [cancelId,setCancel]=useState('');
  const venue=schedule.demandVenues?.find(item=>item.venueId===venueId)??schedule.demandVenues?.[0];
  const cancellation=fundedRequests.find(item=>item.id===cancelId);
  const originalTitle=(id:string)=>schedule.originals.find(item=>item.id===id)?.title??id;
  let placement:Extract<PlacementAction,{kind:'fund-service-request'}>|undefined;
  let maximumHold='',error='';
  if(venue&&original&&amount.trim()&&maximum.trim()){
    try{
      const quantity=exactAmount(parseAmount(amount.trim().replace(/^\./u,'0.')),true);
      const increment=BigInt(venue.quantityIncrementMicro);
      if(quantity%increment!==0n)throw Error('Enter an amount in increments of '+formatUnits(venue.quantityIncrementMicro)+'.');
      const candidate={kind:'fund-service-request' as const,venueId:venue.venueId,originalId:original.id,
        quantityMicro:quantity.toString(),maximumPriceUsdCents:bankOperationDollars(maximum.trim().replace(/^\./u,'0.'))};
      maximumHold=placementRequestMaximumHold(candidate);
      placement=candidate;
    }catch(cause){
      error=cause instanceof Error&&cause.message.startsWith('Enter ')?cause.message:'Enter a smaller credit quantity or maximum price.';
    }
  }
  return <>
    {venue&&schedule.originals.length>0&&<section aria-label="Fund a wait request">
      <h2>Fund a wait request</h2>
      <p className="body-copy">Set the most you’ll pay per {symbol}. Use the request to reserve a placement that fits your quantity and maximum price.</p>
      {(schedule.demandVenues?.length??0)>1&&<label className="form-field"><span>Request venue</span>
        <select aria-label="Request venue" value={venue.venueId} onChange={event=>setVenue(event.currentTarget.value)}>
          {schedule.demandVenues?.map(item=><option key={item.venueId} value={item.venueId}>{venueName(item.venueId)}</option>)}
        </select></label>}
      <div className="detail-list"><div><span>Current price · {venueName(venue.venueId)}</span><strong>{formatMoney(venue.priceUsdCentsPerUnit)} per {symbol}</strong></div></div>
      <AmountInput label="Requested credits" value={amount} onChange={setAmount} suffix={symbol}/>
      <AmountInput label={`Maximum price per ${symbol}`} value={maximum} onChange={setMaximum} suffix="USD"/>
      {error&&<p className="small-copy" role="status">{error}</p>}
      {placement&&original&&<NativeOperation identity={identity}
        inputKey={JSON.stringify([schedule.assetDigest,placement])} title="Wait request"
        confirmLabel="Fund wait request" committedTitle="Wait request funded."
        input={()=>({kind:'book-currency-service',assetDigest:schedule.assetDigest,placement})}
        onRefresh={()=>{
          setAmount('');setMaximum('');onNotice('Your wait request is funded.');onRefresh();
        }}
        reviewDetails={<><div className="detail-list">
          <div><span>Original</span><strong>{original.title}</strong></div>
          <div><span>Venue</span><strong>{venueName(venue.venueId)}</strong></div>
          <div><span>Maximum price per {symbol}</span><strong>{formatMoney(placement.maximumPriceUsdCents)}</strong></div>
        </div><p className="small-copy">Any unused balance returns when you reserve. If you cancel or the request expires after two pricing windows, the full hold returns.</p></>}>
        <p className="small-copy">Funding this request will hold {formatMoney(maximumHold)} in your Wallet.</p>
      </NativeOperation>}
    </section>}
    {fundedRequests.length>0&&<section aria-label="Your wait requests">
      <h2>Your wait requests</h2>
      <ul className="detail-list">{fundedRequests.map(request=><li key={request.id}>
        <strong>{originalTitle(request.originalId)} · {venueName(request.venueId)}</strong>{' '}
        <span>{formatUnits(request.quantityMicro)} {symbol} · up to {formatMoney(request.maximumPriceUsdCents)} per {symbol}</span>{' '}
        <span>Expires {preciseMoment(request.expiresAtKaiUPulse)}</span>{' '}
        <button type="button" className="text-button" onClick={()=>setCancel(request.id)}>Cancel wait request</button>
      </li>)}</ul>
      {cancellation&&<NativeOperation identity={identity} inputKey={`${schedule.assetDigest}:${cancellation.id}`}
        title="Wait request cancellation" confirmLabel="Cancel and release hold" committedTitle="Wait request cancelled."
        reviewDetails={<p className="body-copy">{originalTitle(cancellation.originalId)} · {venueName(cancellation.venueId)} · {formatUnits(cancellation.quantityMicro)} {symbol}</p>}
        input={()=>({kind:'book-currency-service',assetDigest:schedule.assetDigest,placement:{kind:'cancel-service-request',requestId:cancellation.id}})}
        onRefresh={()=>{onCloseRequest(cancellation.id,'The held balance was returned.');}}>
        <p className="body-copy">Cancel this request and return its held balance to your Wallet.</p>
      </NativeOperation>}
    </section>}
  </>;
}
