import {lazy,Suspense,useCallback,useState} from 'react';
import {TwinCallButton} from './TwinCallButton';
import {MessageCircle} from 'lucide-react';
import {InlineOpening} from '../../components/InlineOpening';
import {Sheet} from '../../components/Sheet';
import {beginProfileAccountAction} from '../../receiz/profile-actions';

const ProfileBooking=lazy(()=>import('../../public-explorer/ProfileBooking').then(m=>({default:m.ProfileBooking})));
const bj={userId:'eecb99a0-9c6a-4e89-813b-f76331ea9c41',username:'bjklock',displayName:'BJ Klock',avatarUrl:null};

export function EnterpriseContact(){
 const [view,setView]=useState<'book'|null>(null);
 const close=useCallback(()=>setView(null),[]);
 return <section className="bank-enterprise" aria-label="Enterprise">
  <strong>Enterprise</strong>
  <p>Planning a rollout across teams? Message BJ Klock or call his Twin.</p>
  <div>
   <button type="button" className="secondary-button" onClick={()=>beginProfileAccountAction('messages',bj)}>
    <MessageCircle size={16} aria-hidden="true"/>Message BJ Klock
   </button>
   <TwinCallButton username={bj.username} name={bj.displayName}/>
  </div>
  <div>
   <button type="button" className="subtle-link" aria-haspopup="dialog" onClick={()=>setView('book')}>Book a time</button>
  </div>
  {view==='book'&&<Suspense fallback={<Sheet title="Book a time" navigation="back" onClose={close}><InlineOpening label="Opening BJ’s calendar"/></Sheet>}>
   <ProfileBooking userId={bj.userId} username={bj.username} owner={bj} active onClose={close}/>
  </Suspense>}
 </section>;
}
