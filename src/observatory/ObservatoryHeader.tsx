import {useScrollReveal} from '../core/useScrollReveal';
import {PublicNavigation} from '../components/PublicNavigation';
import {BankMark} from '../components/BankMark';

export function ObservatoryHeader({active}:{active:boolean}) {
  const {away,reveal} = useScrollReveal(active, '.obs-header a:focus-visible');
  return <header className="obs-topbar" data-tucked={away || undefined} onFocus={reveal}><div className="obs-header">
    <a href="/" className="obs-brand" aria-label="Bankeiz home"><BankMark/></a>
    <PublicNavigation current="/analytics/" omitCurrent><a href="/market-cap/">Market</a></PublicNavigation>
  </div></header>;
}
