import {Resvg} from '@resvg/resvg-js';
import {assetCardFont, assetShareCardSvg} from './asset-share-art';
import {assetShareCover} from './asset-share-cover';
import type {PublicMarketItem} from '../src/receiz/public-market';
import {isBaseballCollectible} from '../src/receiz/held-baseball-artwork';
export async function renderAssetImage(item:PublicMarketItem):Promise<Uint8Array>{
 const cover=isBaseballCollectible(item)?null:await assetShareCover(item.artworkUrl);
 return new Resvg(assetShareCardSvg(item,cover),{font:assetCardFont}).render().asPng();
}
