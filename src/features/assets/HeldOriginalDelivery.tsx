import {useEffect, useRef, useState} from 'react';
import {isAssetPublicationDeliveryActive, readUnconfirmedAssetPublication, subscribeAssetPublicationDeliveries, type AssetPublicationDelivery} from '../../receiz/asset-publication';
import {admittedAssetPublicationDelivery} from '../../receiz/asset-publication-adoption';
import type {HeldDeposit} from '../../receiz/deposit-source';
import type {OpenIdentity} from '../../receiz/native-identity';

export function HeldOriginalDelivery({identity,source,onRefresh}:{
  identity:OpenIdentity;source:HeldDeposit;onRefresh():void;
}) {
  const {digest} = source;
  const owner = identity.binding.artifactOwnerReceizId;
  const [delivery,setDelivery] = useState<AssetPublicationDelivery|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const retrying = useRef(false);
  const retryPublication = identity.retryAssetPublication;
  useEffect(() => {
    if (!retryPublication) return;
    let current = true;
    let observed = false;
    const unsubscribe = subscribeAssetPublicationDeliveries(attempt => {
      if (attempt.ownerReceizId !== owner || attempt.sourceDigest !== digest) return;
      setBusy(attempt.active);
      if (attempt.publication) {
        observed = true;
        setDelivery(attempt.publication);
      }
    });
    const username = identity.accountUsername?.() ?? identity.username;
    if (username && admittedAssetPublicationDelivery(digest,username)?.status === 'published') return unsubscribe;
    setBusy(isAssetPublicationDeliveryActive(owner,digest));
    void import('../../receiz/identity-vault').then(({loadAssetPublicationState}) => loadAssetPublicationState(identity.binding))
      .then(state => {
        if (current && !observed) setDelivery(readUnconfirmedAssetPublication(state,owner,digest));
      }).catch(() => {});
    return () => { current = false; unsubscribe(); };
  },[digest,identity,owner,retryPublication]);
  if (!delivery || !retryPublication) return null;
  if (delivery.status === 'published') return <p role="status" className="body-copy small-copy">Public delivery confirmed.</p>;
  const retry = async () => {
    if (retrying.current) return;
    retrying.current = true;
    setBusy(true);
    setError('');
    try {
      const settled = await retryPublication(digest);
      if (settled.publication) setDelivery(settled.publication);
      if (settled.publication?.status === 'published') {
        identity.retryAssetSignatureOnOpen?.(digest,source);
        onRefresh();
      }
    } catch (cause) {
      const code = cause instanceof Error && /^BANK_ASSET_PUBLICATION_[A-Z0-9_]+$/.test(cause.message) ? cause.message : 'BANK_ASSET_PUBLICATION_DELIVERY_PENDING';
      setError(code);
    } finally {
      retrying.current = false;
      setBusy(false);
    }
  };
  return <div className="holding-panel">
    <span>Public delivery</span>
    <strong aria-live="polite">{busy ? 'Delivering your Original…' : 'Awaiting public confirmation'}</strong>
    {(error || delivery.code) && <details className="transaction-proof-details"><summary>Last delivery result</summary>
      <code className="proof-coordinate">{error || delivery.code}</code>
    </details>}
    <button type="button" className="secondary-button" disabled={busy} onClick={() => void retry()}>Retry public delivery</button>
  </div>;
}
