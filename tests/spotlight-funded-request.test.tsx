// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { CurrencyPlacement } from '../src/features/market/CurrencyPlacement';
import { createBankOperations, type BankOperationInput, type BankOperationReview } from '../src/receiz/bank-operations';
import { BANK_APPLICATION_ID } from '../src/receiz/config';
import { inspectNativeAssetReview } from '../src/receiz/native-asset-protocol';
import type { OpenIdentity } from '../src/receiz/native-identity';
import { inspectPlacementAction, placementSchedule, preparePlacementOffer } from '../src/receiz/native-service-placement';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const schema = 'receiz.bank.currency-placement-schedule.v1';
const assetId = 'a'.repeat(64), assetDigest = 'b'.repeat(64), requestId = 'c'.repeat(64);
const originalId = '44444444-4444-4444-8444-444444444444';
const venueId = 'bankeiz-discover', quantityMicro = '1500000', maximumPriceUsdCents = '233';
const fund = { kind: 'fund-service-request', venueId, originalId, quantityMicro, maximumPriceUsdCents } as const;
const cancel = { kind: 'cancel-service-request', requestId } as const;
const funded = { id: requestId, venueId, originalId, quantityMicro, maximumPriceUsdCents, expiresAtKaiUPulse: '18500001000000' };
const venue = { venueId, pulsesPerUnit: '1000', quantityIncrementMicro: '1000', priceUsdCentsPerUnit: '200' };
const soldOut = { schema, assetId, assetDigest, originals: [{ id: originalId, title: 'Public Original' }], slots: [], bookings: [], demandVenues: [venue], fundedRequests: [] };
const slot = { venueId, startKaiUPulse: '18500000000000', endKaiUPulse: '18501500000000', quantityMicro, pulsesPerUnit: venue.pulsesPerUnit, quantityIncrementMicro: venue.quantityIncrementMicro };
const { quantityIncrementMicro: _quantityIncrementMicro, ...slotTerms } = slot;
const reserve = {
  kind: 'reserve-service-placement', fundedRequestId: requestId, charterEvidenceSha256: 'd'.repeat(64),
  terms: {
    ...slotTerms, assetId, originalId, bookingId: '66666666-6666-4666-8666-666666666666',
    ownerAccountId: '55555555-5555-4555-8555-555555555555', originalSourceSha256: 'd'.repeat(64),
    showcaseHeadSha256: 'e'.repeat(64), placementSha256: 'f'.repeat(64), policySha256: 'd'.repeat(64),
    inventorySha256: 'd'.repeat(64), slotIndex: '0', holdUntilKaiUPulse: '18500000500000',
  },
} as const;

const operation = (placement: typeof fund | typeof cancel | typeof reserve): BankOperationInput => ({ kind: 'book-currency-service', assetDigest, placement });
const requestFor = (input: BankOperationInput) => ({
  ...input, schema: 'bankeiz.operation-request.v1' as const, applicationId: BANK_APPLICATION_ID, requestId: 'placement-request-1', actorReceizId: 'owner.receiz.id',
});
const fundingTerms = {
  debitUsdCents: '350', debitPhiMicro: '25000', creditUsdCents: '0', creditPhiMicro: '0',
  feeUsdCents: '0', quantityMicro, assetDigest, recipient: null, expiresAtKaiUPulse: 18500000500000,
};
const refundTerms = { ...fundingTerms, debitUsdCents: '0', debitPhiMicro: '0', creditUsdCents: '350', creditPhiMicro: '25000' };

it('binds the funded review to the exact ceiling in whole cents and preserves credit-only refunds', () => {
  const packet = {
    schema: 'receiz.bank.native-asset-review.v1', keyId: 'd'.repeat(64), planDigest: 'e'.repeat(64),
    request: requestFor(operation(fund)), terms: fundingTerms,
  };
  expect(inspectNativeAssetReview(packet)).toEqual(packet);
  expect(() => inspectNativeAssetReview({ ...packet, terms: { ...fundingTerms, debitUsdCents: '349' } })).toThrow('BANK_ASSET_REVIEW_INVALID');
  expect(() => inspectNativeAssetReview({ ...packet, terms: { ...fundingTerms, quantityMicro: '1000000' } })).toThrow('BANK_ASSET_REVIEW_INVALID');
  const cancellation = { ...packet, request: requestFor(operation(cancel)), terms: refundTerms };
  expect(inspectNativeAssetReview(cancellation)).toEqual(cancellation);
  expect(() => inspectNativeAssetReview({ ...cancellation, terms: { ...refundTerms, debitPhiMicro: '1' } })).toThrow('BANK_ASSET_REVIEW_INVALID');
  const reservation = { ...packet, request: requestFor(operation(reserve)), terms: { ...refundTerms, creditUsdCents: '50', creditPhiMicro: '3500' } };
  expect(inspectNativeAssetReview(reservation)).toEqual(reservation);
  const { fundedRequestId: _fundedRequestId, ...ordinaryPlacement } = reserve;
  expect(() => inspectNativeAssetReview({
    ...reservation, request: { ...reservation.request, placement: ordinaryPlacement },
  })).toThrow('BANK_ASSET_REVIEW_INVALID');
});

it('closes the funded placement action and schedule shapes and binds the exact request to its prepared offer', async () => {
  expect(inspectPlacementAction(fund)).toEqual(fund);
  expect(inspectPlacementAction(cancel)).toEqual(cancel);
  expect(() => inspectPlacementAction({ ...fund, expiry: '18500001000000' })).toThrow('PLACEMENT_SOURCE_INVALID');
  expect(() => inspectPlacementAction({ ...fund, maximumPriceUsdCents: '0' })).toThrow('PLACEMENT_SOURCE_INVALID');
  expect(() => inspectPlacementAction({ ...cancel, requestId: originalId })).toThrow('PLACEMENT_SOURCE_INVALID');

  const valid = { ...soldOut, fundedRequests: [funded] };
  const identity = { currencyGovernance: vi.fn(async () => valid) } as unknown as OpenIdentity;
  await expect(placementSchedule(identity, assetId)).resolves.toEqual(valid);
  const malformed = { currencyGovernance: async () => ({ ...valid, fundedRequests: [{ ...funded, expiresAtKaiUPulse: '9999999999999999999' }] }) } as unknown as OpenIdentity;
  await expect(placementSchedule(malformed, assetId)).rejects.toThrow('PLACEMENT_SOURCE_INVALID');

  const currencyGovernance = vi.fn(async () => ({ assetDigest, placement: reserve }));
  const bookingIdentity = { currencyGovernance } as unknown as OpenIdentity;
  await expect(preparePlacementOffer(bookingIdentity, assetId, originalId, slot, assetDigest, requestId)).resolves.toEqual(operation(reserve));
  expect(currencyGovernance).toHaveBeenCalledWith({
    schema, action: 'prepare-offer', assetId, originalId, venueId,
    startKaiUPulse: slot.startKaiUPulse, quantityMicro, fundedRequestId: requestId,
  });
  await expect(preparePlacementOffer(bookingIdentity, assetId, originalId, slot, assetDigest, '0'.repeat(64))).rejects.toThrow('PLACEMENT_SOURCE_INVALID');
  await expect(preparePlacementOffer(bookingIdentity, assetId, originalId, slot, assetDigest)).rejects.toThrow('PLACEMENT_SOURCE_INVALID');
});

function choose(host: HTMLElement, label: string, value: string) {
  const select = [...host.querySelectorAll('label')].find(item => item.firstChild?.textContent === label)?.querySelector('select');
  expect(select).toBeTruthy();
  select!.value = value;
  select!.dispatchEvent(new Event('change', { bubbles: true }));
}

function type(host: HTMLElement, label: string, value: string) {
  const input = host.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  expect(input).toBeTruthy();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input!.dispatchEvent(new Event('input', { bubbles: true }));
}

function click(host: HTMLElement, label: string) {
  const button = [...host.querySelectorAll('button')].find(item => item.textContent === label);
  expect(button).toBeTruthy();
  button!.click();
}

it('reviews a funded wait request during sellout and cancels using the same bank operation lifecycle', async () => {
  const host = document.createElement('div'), root = createRoot(host);
  let schedule: Omit<typeof soldOut, 'fundedRequests'> & { fundedRequests: typeof funded[] } = soldOut;
  const currencyGovernance = vi.fn(async () => schedule);
  const prepare = vi.fn(async (input: BankOperationInput): Promise<BankOperationReview> => ({
    request: requestFor(input), confirmationDigest: 'f'.repeat(64),
    terms: input.kind === 'book-currency-service' && input.placement.kind === 'cancel-service-request' ? refundTerms : fundingTerms,
  }));
  const execute = vi.fn<BankOperationsExecute>(async review => {
    if (review.request.kind === 'book-currency-service' && review.request.placement.kind === 'fund-service-request') {
      schedule = { ...soldOut, fundedRequests: [funded] };
    } else schedule = soldOut;
    return { status: 'committed' } as Awaited<ReturnType<BankOperationsExecute>>;
  });
  const operations = createBankOperations({
    ownerReceizId: 'owner.receiz.id', assertOpen: () => {}, store: { load: async () => null, saveNew: vi.fn(), replace: vi.fn() },
    assets: { prepare, execute, discard: vi.fn() }, context: vi.fn(), lock: async operation => operation(),
  });
  const onRefresh = vi.fn();
  const identity = { currencyGovernance, operations: async () => operations } as unknown as OpenIdentity;
  const review = () => host.querySelector('.native-operation-review')?.textContent;
  async function confirm(label: string) {
    await act(async () => host.querySelector<HTMLInputElement>('.native-operation-review input[type=checkbox]')!.click());
    await act(async () => click(host, label));
  }
  try {
    await act(async () => root.render(<CurrencyPlacement identity={identity} assetId={assetId} symbol="SPT" onRefresh={onRefresh} />));
    expect(currencyGovernance).toHaveBeenCalledOnce();
    expect(host.textContent).toContain('There are no available placements right now.');
    await act(async () => {
      choose(host, 'Original', originalId);
      type(host, 'Requested credits', '1.5');
      type(host, 'Maximum price per SPT', '2.33');
    });
    await act(async () => click(host, 'Review wait request'));
    expect(prepare).toHaveBeenCalledWith(operation(fund));
    expect(review()).toContain('$2.33');
    expect(review()).toContain('Maximum balance hold');
    expect(review()).toContain('$3.50');
    expect(review()).toContain('0.025 Φ');
    expect(review()).toContain('expires');
    expect(execute).not.toHaveBeenCalled();
    expect(currencyGovernance).toHaveBeenCalledOnce();

    await confirm('Fund wait request');
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(currencyGovernance).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('Your wait requests');
    expect(host.textContent).toContain('Expires');

    await act(async () => click(host, 'Cancel wait request'));
    await act(async () => click(host, 'Review wait request cancellation'));
    expect(prepare).toHaveBeenLastCalledWith(operation(cancel));
    expect(review()).toContain('$3.50');
    currencyGovernance.mockRejectedValueOnce(Error('Read unavailable after accepted cancellation'));
    await confirm('Cancel and release hold');
    expect(currencyGovernance).toHaveBeenCalledTimes(3);
    expect(host.textContent).toContain('The held balance was returned.');
    expect(host.textContent).toContain('Could not refresh placement availability.');
    expect(host.textContent).not.toContain('Your wait requests');
  } finally { await act(async () => root.unmount()); }
});

type BankOperationsExecute = import('../src/receiz/bank-operations').BankOperations['execute'];

it('retains the wait request through an unavailable refresh and applies it only to a matching window', async () => {
  const host = document.createElement('div'), root = createRoot(host);
  const ready = { ...soldOut, slots: [slot], fundedRequests: [funded] };
  const currencyGovernance = vi.fn(async (request: Record<string, unknown>) =>
    request.action === 'list' ? ready : { assetDigest, placement: reserve });
  const prepare = vi.fn(async (input: BankOperationInput): Promise<BankOperationReview> => ({
    request: requestFor(input), confirmationDigest: 'f'.repeat(64),
    terms: { ...refundTerms, creditUsdCents: '50', creditPhiMicro: '3500' },
  }));
  const execute = vi.fn();
  const operations = createBankOperations({
    ownerReceizId: 'owner.receiz.id', assertOpen: () => {}, store: { load: async () => null, saveNew: vi.fn(), replace: vi.fn() },
    assets: { prepare, execute, discard: vi.fn() }, context: vi.fn(), lock: async operation => operation(),
  });
  const identity = { currencyGovernance, operations: async () => operations } as unknown as OpenIdentity;
  const inspect = <CurrencyPlacement identity={identity} assetId={assetId} symbol="SPT" onRefresh={vi.fn()} />;
  try {
    await act(async () => root.render(inspect));
    expect(host.textContent).toContain('Your wait requests');
    currencyGovernance.mockRejectedValueOnce(Error('Read unavailable'));
    await act(async () => click(host, 'Refresh availability'));
    expect(host.textContent).toContain('Could not refresh placement availability.');
    expect(host.textContent).toContain('Your wait requests');
    await act(async () => {
      choose(host, 'Original', originalId);
      choose(host, 'Available placement', '0');
    });
    await act(async () => choose(host, 'Use a funded wait request', requestId));
    expect(host.querySelector('[aria-label="Credits to spend"]')).toBeNull();
    expect(host.textContent).toContain('Any unused held balance will be returned.');
    expect(currencyGovernance).toHaveBeenCalledTimes(2);
    await act(async () => click(host, 'Review placement booking'));
    expect(currencyGovernance).toHaveBeenLastCalledWith({
      schema, action: 'prepare-offer', assetId, originalId, venueId,
      startKaiUPulse: slot.startKaiUPulse, quantityMicro, fundedRequestId: requestId,
    });
    expect(prepare).toHaveBeenCalledWith(operation(reserve));
    expect(host.querySelector('.native-operation-review')?.textContent).toContain('Balance returned$0.50');
    expect(execute).not.toHaveBeenCalled();

    currencyGovernance.mockResolvedValueOnce({ ...ready, demandVenues: [{ ...venue, priceUsdCentsPerUnit: '234' }] });
    await act(async () => click(host, 'Refresh availability'));
    await act(async () => choose(host, 'Available placement', '0'));
    expect(host.textContent).toContain('Your wait requests');
    expect(host.textContent).not.toContain('Use a funded wait request');
    expect(host.querySelector('[aria-label="Credits to spend"]')).not.toBeNull();
  } finally { await act(async () => root.unmount()); }
});
