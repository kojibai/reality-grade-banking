import {ArrowRight} from 'lucide-react';
import {BankMark} from '../components/BankMark';

export function ShopFooter({storeHref}:{storeHref?:string}){
 return <footer className="shop-footer">
  <a href="/" className="shop-footer-credit"><BankMark/>Powered by Bankeiz</a>
  {storeHref&&<a href={storeHref} data-shop-route>Visit store <ArrowRight size={15} aria-hidden="true"/></a>}
 </footer>;
}
