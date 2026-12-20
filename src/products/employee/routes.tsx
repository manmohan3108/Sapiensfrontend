import { Navigate } from 'react-router';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { useExperience } from '../../platform/experiences/useExperience';
import { lazyView } from '../../app/components/navigation/lazyView';
const Landing = lazyView(() => import('./pages/ProductPage').then(module => ({ default: module.ProductPage })));
const Workspace = lazyView(() => import('../../app/pages/WorkspacePage').then(module => ({ default: module.WorkspacePage })));
export const employeePublicRoutes = [{ path: '/employee', Component: Landing }];
const Access = lazyView(() => import('./Access').then(module => ({ default: module.Access })));

function EmployeeWorkspace() {
  const id = useSapiensStore(state => state.currentSapiens?.id);
  return id ? <WorkspaceEntry key={id} sapienId={id} /> : null;
}

function WorkspaceEntry({ sapienId }: { sapienId: string }) {
  const { data, error, reload } = useExperience(sapienId);
  if (error) return <div role="alert">{error} <button onClick={reload}>Retry</button></div>;
  if (!data) return <p role="status">Checking work access…</p>;
  if (data.product !== 'employee') return <Navigate to="/setup/employee" replace />;
  return data.employee_ready ? <Workspace /> : <Navigate to="/employee/access" replace />;
}

export const employeeProtectedRoutes = [{ path: '/employee/access', Component: Access }, { path: '/employee/workspace', Component: EmployeeWorkspace }];
