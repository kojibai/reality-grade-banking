import {useSyncExternalStore} from 'react';
import {ChevronDown, SunMoon, Volume2} from 'lucide-react';
import {readAppAppearance,setAppAppearance,subscribeAppAppearance,type AppAppearance} from '../../core/app-appearance.mjs';
import {feedbackPreferences, setFeedback, silent, subscribeFeedback} from '../../core/interaction-feedback';
import './appearance-settings.css';

const choices = [
 {mode:'system',label:'System'},
 {mode:'light',label:'Light'},
 {mode:'dark',label:'Dark'},
] as const;
const initialAppearance=():AppAppearance=>'system';

export function AppearanceSettings(){
 const active=useSyncExternalStore(subscribeAppAppearance,readAppAppearance,initialAppearance);
 return <><details className="account-appearance">
  <summary>
   <span className="account-appearance-icon"><SunMoon size={19} strokeWidth={1.65} aria-hidden="true"/></span>
   <strong>Appearance</strong>
   <span>{choices.find(choice=>choice.mode===active)?.label}</span>
   <ChevronDown size={15} aria-hidden="true"/>
  </summary>
  <div className="account-appearance-choices" role="group" aria-label="Appearance">
   {choices.map(({mode,label})=><button key={mode} type="button" aria-pressed={mode===active} onClick={()=>setAppAppearance(mode)}>{label}</button>)}
  </div>
 </details><FeedbackSettings/></>;
}

function FeedbackSettings(){
 const prefs=useSyncExternalStore(subscribeFeedback,feedbackPreferences,()=>silent);
 return <details className="account-appearance account-feedback">
  <summary>
   <span className="account-appearance-icon"><Volume2 size={19} strokeWidth={1.65} aria-hidden="true"/></span>
   <strong>Sound &amp; touch</strong>
   <ChevronDown size={15} aria-hidden="true"/>
  </summary>
  {(['sound','haptics'] as const).map(channel=>
   <button key={channel} type="button" role="switch" aria-checked={prefs[channel]} onClick={()=>setFeedback(channel,!prefs[channel])}>
    {channel==='sound'?'Sound effects':'Haptics'}
    <span aria-hidden="true"/>
   </button>)}
  <p>Haptics work on supported devices.</p>
 </details>;
}
