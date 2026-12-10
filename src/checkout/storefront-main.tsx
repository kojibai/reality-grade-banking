import {createRoot,hydrateRoot} from 'react-dom/client';
import {readShopFirstFrame} from './shop-first-frame';
import type {CounterStorePage} from '../receiz/counter/product-checkout';
import {counterStoreEmbedRoute,counterStoreRoute} from '../receiz/counter/product-links';
import {CounterStorefront} from './CounterStorefront';
import {ShopJourney} from './ShopJourney';
import '../styles/tokens.css';
import './checkout.css';
import './product-checkout.css';

const embedded=counterStoreEmbedRoute(location.pathname),username=embedded??counterStoreRoute(location.pathname),root=document.querySelector<HTMLElement>('[data-store-root]');
if(root&&username){
 const frame=readShopFirstFrame<CounterStorePage>();
 const initial=frame?.username===username?frame:undefined;
 const view=embedded?<CounterStorefront username={username} initial={initial} embedded/>:
  <ShopJourney initialRoute={{kind:'store',username}} firstStore={initial}/>;
 if(initial)hydrateRoot(root,view);else createRoot(root).render(view);
}
