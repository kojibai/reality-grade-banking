import {ArrowLeft} from 'lucide-react';
import {BankMark} from '../components/BankMark';

export function ShopHeader({storeHref}:{storeHref?:string}={}){
 return <header className="shop-header">
  <a href="/" aria-label="Bankeiz home" className="shop-brand"><BankMark/></a>
  {storeHref&&<a href={storeHref} data-shop-route data-store-return className="shop-back-link"><ArrowLeft size={16} aria-hidden="true"/>Back to store</a>}
 </header>;
}
