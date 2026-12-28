import {useSyncExternalStore} from 'react';
import {ChevronDown, Sun, Moon, Volume2} from 'lucide-react';
import {readAppAppearance,setAppAppearance,subscribeAppAppearance,type AppAppearance} from '../../core/app-appearance.mjs';
import {feedbackPreferences, setFeedback, silent, subscribeFeedback} from '../../core/interaction-feedback';
import './appearance-settings.css';

const choices = [
 {mode:'light',label:'Light',Icon:Sun},
 {mode:'dark',label:'Dark',Icon:Moon},
] as const;
const initialAppearance=():AppAppearance=>'system';

export function AppearanceSettings(){
 const active=useSyncExternalStore(subscribeAppAppearance,readAppAppearance,initialAppearance);
 return <div className="account-appearance-choices" role="group" aria-label="Appearance">
  {choices.map(({mode,label,Icon})=><button key={mode} type="button" aria-label={label}
   aria-pressed={mode===active} title={mode===active?'Use device appearance':label}
   onClick={()=>setAppAppearance(mode===active?'system':mode)}>
   <Icon size={19} strokeWidth={1.75} aria-hidden="true"/>
  </button>)}
 </div>;
}

export function FeedbackSettings(){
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
