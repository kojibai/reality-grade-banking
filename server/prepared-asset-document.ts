import {parsePublicMarket} from '../src/receiz/public-market';
import {publicProfileAssetCoordinate} from '../src/receiz/public-asset-coordinate';
import type {PreparedPublicPageRenderInput} from './prepared-public-market';
import type {AssetFirstFrame} from './prepared-asset-frame';
import type {PublicFirstFrame} from '../src/core/public-document-format';
import type {PublicMarketItem} from '../src/receiz/public-market';
import {renderAssetFirstFrame} from './public-first-frames';

export function renderAcceptedAssetFrame(item:PublicMarketItem, frame:PublicFirstFrame):AssetFirstFrame {
  return {schema:'bank.public-asset.first-frame.v1',item,frame,content:renderAssetFirstFrame(item,frame)};
}

/** Render only the existing accepted row and its carried quote. */
export function renderPreparedAssetFrame({path, material}: Pick<PreparedPublicPageRenderInput, 'path' | 'material'>): string {
  const id = path.slice('asset/'.length);
  const coordinate = path.startsWith('asset/') ? publicProfileAssetCoordinate(id) : null;
  const input = JSON.parse(material);
  if (!coordinate || input?.schema !== 'bank.public-asset.render-material.v1'
    || !/^[a-f0-9]{64}$/.test(input.coordinate)
    || !Number.isSafeInteger(input.pulse) || input.pulse < 0 || input.pulse > 1e10
    || typeof input.row?.ownerUserId !== 'string'
    || input.row.visibility !== undefined && input.row.visibility !== 'public'
    || input.row.id !== id || input.row.receizId !== coordinate.originalId
    || input.quote && (input.quote.visibility !== 'public' || input.quote.itemId !== id)) {
    throw Error('PUBLIC_ASSET_RENDER_INPUT_INVALID');
  }
  const membership = {
    ok: true,
    transport: {
      publicMembership: {version: 1, scope: 'whole-market-visible-showcase', source: 'canonical-complete', isComplete: true, itemCount: 1, revision: input.coordinate},
      publicOriginals: [input.row],
    },
  };
  const quotes = {ok: true, data: {schema: 'receiz.market.public-snapshot.v1', liveMarkets: input.quote ? [input.quote] : []}};
  const catalog = parsePublicMarket(membership, quotes);
  const item = catalog.items[0];
  if (!catalog.complete || catalog.items.length !== 1 || item.category !== 'proof'
    || item.ownerUsername !== coordinate.username || item.ownerIdentity?.userId !== input.row.ownerUserId
    || item.id !== id || item.assetId !== coordinate.originalId
    || input.quote?.shareInventory !== undefined && !item.shareInventory) {
    throw Error('PUBLIC_ASSET_RENDER_COORDINATE_INVALID');
  }
  const {locale, timeZone} = new Intl.DateTimeFormat().resolvedOptions();
  const frame = {locale, timeZone, pulse: input.pulse};
  // This packet can also be read by a browser through the document transport.
  // A direct visit must display inert data.
  return JSON.stringify(renderAcceptedAssetFrame(item,frame)).replaceAll('<', '\\u003c');
}
