import type {PublicFirstFrame} from '../src/core/public-document-format';
import type {PublicMarketItem} from '../src/receiz/public-market';
import {publicProfileAssetCoordinate} from '../src/receiz/public-asset-coordinate.js';

export type AssetFirstFrame = {
  schema: 'bank.public-asset.first-frame.v1';
  item: PublicMarketItem | null;
  frame: PublicFirstFrame;
  content: string;
};

export function decodePreparedAssetFrame(input: unknown, id: string): AssetFirstFrame {
  const coordinate = publicProfileAssetCoordinate(id);
  if (!coordinate || !input || typeof input !== 'object') throw Error('PUBLIC_ASSET_FIRST_FRAME_INVALID');
  const value = input as AssetFirstFrame;
  const {item, frame} = value;
  if (value.schema !== 'bank.public-asset.first-frame.v1'
    || item?.id !== id || item.ownerUsername !== coordinate.username || item.assetId !== coordinate.originalId
    || item.category !== 'proof' || item.authority !== 'projection-only'
    || item.canTrade !== false || typeof item.title !== 'string' || !Array.isArray(item.chart)
    || typeof value.content !== 'string' || !value.content
    || typeof frame?.locale !== 'string' || frame.locale.length > 80
    || typeof frame.timeZone !== 'string' || frame.timeZone.length > 80
    || !Number.isSafeInteger(frame.pulse) || frame.pulse < 0 || frame.pulse > 1e10) {
    throw Error('PUBLIC_ASSET_FIRST_FRAME_INVALID');
  }
  return value;
}
