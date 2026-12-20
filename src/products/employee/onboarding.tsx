import type { PropsWithChildren } from 'react';
import { Link } from 'react-router';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { Access } from './Access';

export function Introduction({ children }: PropsWithChildren) {
  const name = useSapiensStore(state => state.currentSapiens?.name);
  return <Access step="introduction">
    <h2>Use {name} for work?</h2>
    <p>Give {name} access to company tools to answer questions about your product. You own this Sapien and approve each connection.</p>
    <p>You or your IT admin will set up dedicated work accounts. Once you create a checklist, {name} can only use approved work accounts.</p>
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
