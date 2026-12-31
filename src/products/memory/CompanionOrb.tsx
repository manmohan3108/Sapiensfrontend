import { SapiensPresence } from '../../app/components/customer/SapiensPresence';
import '../../styles/companion-orb.css';

export function CompanionOrb({ compact = false }: { compact?: boolean }) {
  return <div className="companion-orb" data-compact={compact || undefined} aria-hidden="true">
    <svg viewBox="0 0 320 120" fill="currentColor">
      <path d="M68 26q1 9 8 10-7 1-8 10-1-9-8-10 7-1 8-10M244 65q1 12 10 13-9 1-10 13-1-12-10-13 9-1 10-13M220 13q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7"/>
      <g opacity=".6"><circle cx="39" cy="67" r="2"/><circle cx="89" cy="85" r="2.5"/><circle cx="274" cy="44" r="2"/></g>
    </svg>
    <SapiensPresence tone="orange" size={110} animated />
  </div>;
}
