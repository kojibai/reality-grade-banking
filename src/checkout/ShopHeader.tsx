import {LockKeyhole} from 'lucide-react';
import {BankMark} from '../components/BankMark';

export function ShopHeader({payment=false}:{payment?:boolean}){
 return <header className="shop-header">
  <a href="/" aria-label="Bankeiz home" className="shop-brand"><BankMark/><span>Bankeiz</span></a>
  {payment&&<span className="shop-assurance"><LockKeyhole size={14}/>Bankeiz checkout</span>}
 </header>;
}
