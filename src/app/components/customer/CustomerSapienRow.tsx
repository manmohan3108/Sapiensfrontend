import { ChevronRight, Loader2 } from 'lucide-react';
import { useContext } from 'react';
import { BadgeCounts } from '../../hooks/useCompanionUnread';
import { useSapienActivity } from '../../hooks/useSapienActivity';
import type { SapienActivity, Sapiens } from '../../types/sapiensTypes';
import { SapienActivityActions } from './SapienActivityControl';

export function CustomerSapienRow({ companion, individual, opening, disabled, error, onOpen, onActivityChange }: {
  companion?: boolean; individual: Sapiens; opening: boolean; disabled: boolean; error?: string;
  onOpen: () => void;
  onActivityChange: (id: string, activity: SapienActivity | null) => void;
}) {
  const { counts } = useContext(BadgeCounts);
  const count = companion ? counts[individual.id] ?? 0 : 0;
  const unread = count >= 100 ? '99+' : String(count);
  return <article className="customer-sapien-row">
    <button type="button" className="customer-sapien-open" disabled={disabled} onClick={onOpen}
      aria-label={`Open ${individual.name}, ID ${individual.id}${count ? ', ' + unread + ' unread' : ''}`} aria-busy={opening}>
      <span className="customer-sapien-avatar" aria-hidden="true">
        {companion ? <img src="/concepts/sapiens-core-orange.png" alt="" width="48" height="48"
          style={{ filter: `hue-rotate(${(Number(individual.id) * 137) % 360}deg)` }} /> : Array.from(individual.name)[0]?.toUpperCase()}
      </span>
      <span className="customer-sapien-identity">
        <span className="customer-sapien-title">
          <span className="customer-sapien-name">{individual.name}</span>
          {count > 0 && <span className="companion-unread" aria-hidden="true">{unread}</span>}
          <span className="customer-sapien-id">ID {individual.id}</span>
        </span>
        <span className="customer-sapien-role">{companion ? (individual.memberChat ? 'Shared conversation' : 'Your companion') : individual.canManageSapien === false ? "Member" : individual.role || "Generalist"}</span>
      </span>
      <span className="customer-sapien-open-label">
        <span>{opening ? 'Opening…' : companion ? 'Chat' : 'Open'}</span>
        {opening ? <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
      </span>
    </button>
    {error && <p className="customer-sapien-error" role="alert">{error}</p>}
    {individual.canManageSapien !== false && <RowActivity individual={individual} onActivityChange={onActivityChange} />}
  </article>;
}

function RowActivity({ individual, onActivityChange }: {
  individual: Sapiens; onActivityChange: (id: string, activity: SapienActivity | null) => void;
}) {
  const controller = useSapienActivity(individual, false, onActivityChange);
  return <div className="customer-sapien-controls"><SapienActivityActions sapien={individual} controller={controller} compact secondaryUnderMore /></div>;
}
