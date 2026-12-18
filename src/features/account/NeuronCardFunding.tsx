import { preparePaymentConnection } from '../../receiz/payment-connection';
import {useEffect,useRef,useState} from 'react';
import {formatMoney,formatUnits} from '../../core/money';
import {loadReceiz} from '../../receiz/client';
import type {CardCheckout} from '../../receiz/card-deposit';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {NeuronFundingGap} from '../../receiz/neuron-funding';
import {creditFundingDollars} from '../../receiz/twin-credit-funding';
import {ReceizCardCheckout} from '../deposit/ReceizCardCheckout';

export function NeuronCardFunding({identity,gap,edit,refresh}:{
  identity:OpenIdentity;gap:NeuronFundingGap;edit():void;refresh(credited?:string):void;
}) {
  const f=gap.funding,short=BigInt(f.shortfallCents);
  const amount=short<50n?'50':f.shortfallCents;
  const [checkout,setCheckout]=useState<CardCheckout|null>(null);
  const [pending,setPending]=useState<CardCheckout|null>(null);
  const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const running=useRef(false),active=useRef(true);
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  async function run(action:()=>Promise<void>) {
    if (running.current||!active.current) return;
    running.current=true;setBusy(true);setNotice('');
    try {await action();}
    catch {if(active.current)setNotice('Check your deposit in Wallet before trying again. No NEU purchase has been submitted.');}
    finally {running.current=false;if(active.current)setBusy(false);}
  }
  if (!busy && !checkout && !pending && short > 0n && short <= 10_000_000n) preparePaymentConnection();
  const begin=()=>run(async()=>{
    const [previous,sdk]=await Promise.all([identity.pendingCardDeposit(),loadReceiz()]);
    if (!active.current) return;
    if (previous) {setPending(previous);return;}
    if (sdk.receizKaiNow().uPulse>=f.expiresAtKaiUPulse) {refresh();return;}
    const result=await identity.beginCardDeposit(creditFundingDollars(amount),true);
    if(result.amountUsdCents!==amount) throw Error('CARD_AMOUNT_CONFLICT');
    if(active.current)setCheckout(result);
  });
  const check=(session:CardCheckout,cancel=false)=>run(async()=>{
    const result=cancel&&identity.cancelCardDeposit?await identity.cancelCardDeposit(session):await identity.checkCardDeposit(session);
    if(!active.current)return;
    if(result.status==='credited'){refresh(session.amountUsdCents);return;}
    if(result.status==='expired'||result.status==='unpaid'){refresh();return;}
    setNotice(result.status==='settling'?'Your deposit is settling. Check again before buying NEU.':'Your deposit is still open.');
  });
  return <section className="native-operation-review">
    <h1 className="sheet-hero">{formatUnits(f.quantityMicro)} NEU</h1>
    <div className="detail-list">
      <div><span>Order · Pulse {f.quote.pulse.toLocaleString()}</span><strong>{formatMoney(f.quote.baseCents)}</strong></div>
      <div><span>To pool · 0.5%</span><strong>{formatMoney(f.quote.spreadCents)}</strong></div>
      <div><span>Total</span><strong>{formatMoney(f.quote.totalCents)}</strong></div>
      <div><span>Reserve</span><strong>{formatMoney(f.reserveCents)}</strong></div>
      <div><span>Settlement</span><strong>{formatMoney(f.settlementCents)}</strong></div>
      <div><span>Remaining</span><strong>{formatMoney(f.shortfallCents)}</strong></div>
    </div>
    {pending?<><p className="body-copy">An earlier {formatMoney(pending.amountUsdCents)} deposit is on file. Check its status before starting a new deposit.</p>
      <button className="primary-button" disabled={busy} onClick={()=>void check(pending)}>Check existing deposit</button>
      <button className="secondary-button" disabled={busy} onClick={()=>{setCheckout(pending);setPending(null);setNotice('');}}>Resume {formatMoney(pending.amountUsdCents)} deposit</button></>:
     checkout?<><p className="body-copy">Card deposit to Reserve · {formatMoney(checkout.amountUsdCents)}</p></>:
     short>10_000_000n?<p className="body-copy">This gap exceeds the card deposit limit. Reduce the order or fund your Wallet first.</p>:
     <>{short<50n&&<p className="body-copy">The card minimum is $0.50. At this price, {formatMoney(String(50n-short))} stays in Reserve.</p>}
       <p className="body-copy">Your card adds funds to Reserve. You’ll review the latest price and approve the purchase separately.</p>
       <button className="primary-button" disabled={busy} onClick={()=>void begin()}>{busy?'Checking…':'Add '+formatMoney(amount)+' by card'}</button></>}
    {(checkout || (busy && !pending)) && <ReceizCardCheckout checkout={checkout} onCheck={()=>checkout ? check(checkout) : Promise.resolve()}/>}
    {checkout && identity.cancelCardDeposit && <button className="secondary-button" disabled={busy} onClick={()=>void check(checkout,true)}>Cancel deposit</button>}
    {notice&&<p className="body-copy" role="status">{notice}</p>}
    {!checkout&&<button className="secondary-button" disabled={busy} onClick={edit}>Edit order</button>}
  </section>;
}
