import type { PropsWithChildren } from 'react';
import { Link } from 'react-router';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { Access } from './Access';

export function Introduction({ children }: PropsWithChildren) {
  const name = useSapiensStore(state => state.currentSapiens?.name);
  return <Access step="introduction">
    <h2>Set up {name} as your AI teammate?</h2>
    <p>You’re the owner. Choose the tools {name} needs to answer product questions, then connect them yourself or ask IT.</p>
    <p>Your company provides the accounts or app installations each tool needs. You approve each tool before {name} can use it. Creating a checklist makes this Sapien work-only permanently.</p>
    <Link to="/home?product=employee&create=1">Create a separate Sapien for work instead</Link>
    <div>{children}</div>
  </Access>;
}

export function Tools({ children }: PropsWithChildren) {
  return <Access step="tools">{children}</Access>;
}

export function Review({ children }: PropsWithChildren) {
  return <Access step="review">
    <h2>Start with one product question</h2>
    <p>In the workspace, try asking “How do refunds work, and who approves exceptions?”</p>
    <p>Only approved tools are available. <Link to="/employee/access">Check work access</Link></p>
    {children}
  </Access>;
}
