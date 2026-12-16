import { lazy, Suspense, useEffect, useState } from 'react';
import { Check, ChevronDown, ScrollText } from 'lucide-react';
import {NeuronTerms} from './NeuronTerms';
import {isFoundingSigner} from '../voting/founding/charters';
import { AmountInput } from '../../components/AmountInput';
import { InlineOpening } from '../../components/InlineOpening';
import { formatMoney } from '../../core/money';
import { bankOperationDollars } from '../../receiz/bank-operations';
import { verifyNativeAssetSource } from '../../receiz/native-asset';
import type { OpenIdentity } from '../../receiz/native-identity';
import { nativeCurrencyPrice } from '../../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import { NativeOperation } from '../account/NativeOperation';
import { CurrencyCharterLink, type CurrencySettingsHead } from './CurrencyCharterLink';
import './currency-settings.css';

const VotingBoard = lazy(() => import('../voting/VotingBoard').then(module => ({ default: module.VotingBoard })));


export function CurrencySettings({ identity, accountUid, assetId, onRefresh, communityInitiallyOpen = false, charterArtwork }: {
  identity: OpenIdentity; accountUid: string; assetId: string; onRefresh(): void; communityInitiallyOpen?: boolean; charterArtwork?: HTMLImageElement | null;
}) {
  const [head, setHead] = useState<CurrencySettingsHead | null>(null);
  const [price, setPrice] = useState('');
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [communityOpen, setCommunityOpen] = useState(communityInitiallyOpen);
  useEffect(() => {
    let active = true;
    void (async () => {
      const publication = await identity.backedAssetPublication();
      const { asset } = await publication.readPublicAsset(assetId);
      if (!active) return;
      if (!asset.currency?.policy.issuerControls) {
        setError('This currency has fixed terms.');
        return;
      }
      setHead({ digest: asset.headSourceSha256, currency: asset.currency });
      setPaused(asset.currency.salesPaused === true);
    })().catch(() => { if (active) setError('Could not open the current signed currency terms.'); });
    return () => { active = false; };
  }, [identity, accountUid, assetId]);
  if (error) return <p role="status">{error}</p>;
  if (!head) return <InlineOpening label="Opening currency settings" />;
  const issuer = head.currency.issuerAccountId === accountUid;
  const pooled = head.currency.policy.kind === 'constant-product-pool';
  const measured=head.currency.policy.kind==='fixed-reserve-pool'&&head.currency.policy.neuronSpreadBps===50;
  const marketPriced=pooled||measured;
  const currentPrice = nativeCurrencyPrice(head.currency);
  const charter = head.currency.governanceCharterSha256;
  return <>
  {measured&&issuer&&<NeuronTerms key={assetId} assetId={assetId}/>}
  {saved&&<p role="status">Currency settings saved.</p>}
  {issuer&&!charter&&<NativeOperation identity={identity} title="Currency settings" confirmLabel="Save currency settings"
    inputKey={JSON.stringify([head.digest, price, paused])} onRefresh={onRefresh}
    input={() => {
      const newPrice = !marketPriced && price.trim() ? bankOperationDollars(price) : undefined;
      const changes = {
        ...(newPrice && newPrice !== currentPrice ? { priceUsdCentsPerUnit: newPrice } : {}),
        ...(paused !== (head.currency.salesPaused===true) ? { salesPaused: paused } : {}),
      };
      if (!Object.keys(changes).length) throw Error(marketPriced ? 'Change the sales setting before reviewing.' : 'Change the price or sales setting before reviewing.');
      return { kind: 'manage-currency', assetDigest: head.digest, changes };
    }}
    onResult={async result => {
      if (result.status !== 'committed' || !('nativeAssetSource' in result)) return;
      const { receipt } = await verifyNativeAssetSource(result.nativeAssetSource);
      if (receipt.schema === 'receiz.bank.native-asset-receipt.v1' && receipt.assetAfter.id === assetId && receipt.assetAfter.currency) {
        setPrice(''); setSaved(true);
        setHead({ digest: receipt.assetAfter.sourceSha256, currency: receipt.assetAfter.currency });
      }
    }}>
    {!measured&&<p className="body-copy">{pooled ? 'Current pool quote' : 'Current purchase price'} {formatMoney(currentPrice)} per unit.</p>}
    {measured ? null : pooled ? <p className="small-copy">Buys and sells set the price through the pool.</p>
      : <AmountInput label="New purchase price per unit" value={price} onChange={value=>{setPrice(value);setSaved(false);}} dollars />}
    <label className="consent-option"><input type="checkbox" checked={paused} onChange={event => {setPaused(event.target.checked);setSaved(false);}} />
      <span>Pause new sales</span>
    </label>
  </NativeOperation>}
  {(issuer||charter)&&<details className="currency-governance" open={communityOpen} onToggle={event=>setCommunityOpen(event.currentTarget.open)}>
    <summary>
      <span className="currency-governance-icon"><ScrollText size={21} aria-hidden="true"/></span>
      <span className="currency-governance-heading">
        <strong>{measured?'Neuron governance':'Community governance'}</strong>
        {charter&&<small className="currency-governance-status"><Check size={13} aria-hidden="true" />Charter linked</small>}
      </span>
      <ChevronDown className="currency-governance-chevron" size={18} aria-hidden="true"/>
    </summary>
    {communityOpen&&<div className="currency-governance-body">
      {charter&&<p className="currency-governance-note">{marketPriced ? 'Voting members can pause or resume sales under the charter.' : 'Voting members can change price and sales under the charter.'}</p>}
      {issuer&&!charter&&<CurrencyCharterLink identity={identity} assetId={assetId} digest={head.digest}
        onRefresh={onRefresh} onLinked={setHead} />}
      <Suspense fallback={<InlineOpening label="Opening community governance" />}>
        <VotingBoard accountIdentity={identity} accountUid={accountUid} currency={{
          assetId, charterArtwork, charterDigest:charter, settingsHead:head.currency.governanceSettingsHead,
          ...(head.currency.policy.kind==='fixed-reserve-pool'&&head.currency.policy.issueOnPurchase?{issueOnPurchase:true as const}:{}),
          ...(measured&&issuer&&!charter&&isFoundingSigner(identity.binding)?{neuronDraft:true as const}:{}),
          priceUsdCentsPerUnit:currentPrice, ...(marketPriced?{poolPricing:true}:{}), salesPaused:head.currency.salesPaused===true,
          onApplied:asset=>{
            if(asset.currency?.governanceCharterSha256===charter&&asset.currency){
              setHead({digest:asset.headSourceSha256,currency:asset.currency});onRefresh();
            }
          },
        }}/>
      </Suspense>
    </div>}
  </details>}
  {!issuer&&!charter&&<p className="body-copy">{marketPriced ? 'The pool sets prices and the issuer controls new sales.' : 'The issuer sets this currency’s price and sales terms.'}</p>}
  </>;
}
