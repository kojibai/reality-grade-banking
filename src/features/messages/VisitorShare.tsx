import {useRef,useState} from 'react';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {NeuronShare,TwinUpgradeInput} from '../../receiz/twin-upgrade';

type Move=Extract<TwinUpgradeInput,{action:'visitor-move'}>;

export function VisitorShare({identity,onBalance,share,unavailable,retryRead}:{identity:OpenIdentity;share?:NeuronShare;unavailable?:boolean;retryRead():void;onBalance(snapshot:NeuronShare):void}){
  const [amount,edit]=useState('');
  const [direction,choose]=useState(1);
  const [busy,setBusy]=useState(false);
  const [status,report]=useState('');
  const retry=useRef<Move|null>(null);
  const limit=Number(direction===1?share?.personal:share?.visitors);
  const valid=/^[1-9]\d{0,4}$/.test(amount)&&Number(amount)<=limit;

  async function check(move:Move){
    if(busy)return;
    setBusy(true);
    report('');
    try{
      const result=await identity.upgradeTwin?.(move);
      if(!result?.share)throw Error();
      onBalance(result.share);
      edit('');
      report('Neurons moved.');
      retry.current=null;
    }catch{
      report('Move unconfirmed. Check this same move before starting another.');
    }finally{setBusy(false);}
  }

  function submit(){
    if(retry.current)return void check(retry.current);
    if(!valid||!share?.period)return;
    retry.current={action:'visitor-move',operation:crypto.randomUUID(),period:share.period,delta:String(direction*Number(amount))};
    void check(retry.current);
  }

  return <details className="bank-visitor-share">
    <summary>Visitor share</summary>
    {share?.period?<>
      <p>{BigInt(share.totalRemaining).toLocaleString()} for you · {BigInt(share.visitors).toLocaleString()} for visitors</p>
      <small>Move unused monthly Neurons either way until {new Date(share.expiresAt!).toLocaleDateString()}. Top-ups stay personal.</small>
      <select aria-label="Move direction" value={direction} disabled={busy||!!retry.current} onChange={event=>choose(Number(event.target.value))}>
        <option value="1">From me to visitors</option>
        <option value="-1">From visitors to me</option>
      </select>
      <input aria-label="Neurons to move" inputMode="numeric" value={amount} disabled={busy||!!retry.current}
        placeholder={limit.toLocaleString()+' available'} onChange={event=>edit(event.target.value)}/>
      <button type="button" className="secondary-button" disabled={busy||!valid} onClick={submit}>
        {busy?'Checking…':retry.current?'Check this move':'Move Neurons'}
      </button>
    </>:share?<p>A monthly plan lets you share Neurons with visitors.</p>:<><p>Move unused monthly Neurons between you and your visitors. Top-ups stay personal.</p>
    {unavailable&&<button type="button" className="subtle-link" onClick={retryRead}>Refresh balances</button>}</>}
    {status&&<p role="status">{status}</p>}
  </details>;
}
