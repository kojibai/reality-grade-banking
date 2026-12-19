import { feedback } from '../core/interaction-feedback';
import type { ReactNode } from 'react';
import {MessageCircle, Search} from 'lucide-react';
import { BottomNav, type Panel } from './BottomNav';
import { branding } from '../../branding/profile.mjs';
import {BankMark} from './BankMark';
import { KaiKlok } from './KaiKlok';
import {ProfileAvatar} from './ProfileAvatar';
import {BankUpdateButton} from './BankUpdateButton';

export function ConsoleShell({ children, panel, onNavigate, onDeposit, onProfile, onMessages, identityLabel = 'ID', identityImage, locked = false, active = true, navigation, appChrome }: { children: ReactNode; panel: Panel; onNavigate: (panel: Panel) => void; onDeposit: () => void; onProfile: () => void; onMessages?: () => void; identityLabel?: string; identityImage?:string|null; locked?: boolean; active?: boolean; navigation?:ReactNode; appChrome?: {updateAllowed: boolean; heldPulse?: number} }) {
  return <div className="console">
    <header className={appChrome ? 'app-header bank-live-header' : 'app-header'}>
      <button disabled={locked} className="bank-home-mark" onClick={() => {if(panel!=='account')feedback('tap');onNavigate('account');}} aria-label={`${branding.applicationName} home`}><BankMark/></button>
      <KaiKlok active={active} initialPulse={appChrome?.heldPulse} />
      <div className="header-tools">
        {appChrome&&<a className="message-entry" href="/discover/" aria-label="Discover"><Search size={21} strokeWidth={1.65}/></a>}
        {onMessages&&<button disabled={locked} className="message-entry" onClick={()=>{feedback('open');onMessages();}} aria-label="Open your agent and messages"><MessageCircle size={21} strokeWidth={1.65}/></button>}
        <button disabled={locked} className="avatar" onClick={()=>{feedback('open');onProfile();}} aria-label="Account settings"><ProfileAvatar src={identityImage} name={identityLabel} fallback={identityLabel} eager/></button>
        {appChrome&&<BankUpdateButton allowed={active && !locked && appChrome.updateAllowed}/>}
      </div>
    </header>
    <main className="main-panel" id="main-content">{children}<p className="bank-signature"><a href="/learn/reality-grade-banking/">Reality-Grade Banking</a></p></main>
    {navigation??<BottomNav locked={locked} panel={panel} onNavigate={onNavigate} onDeposit={onDeposit} />}
  </div>;
}
