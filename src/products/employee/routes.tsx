import { employee } from './manifest';
import { lazyView } from '../../app/components/navigation/lazyView';
const Landing = lazyView(() => import('./pages/ProductPage').then(module => ({ default: module.ProductPage })));
const Workspace = lazyView(() => import('../../app/pages/WorkspacePage').then(module => ({ default: module.WorkspacePage })));
export const employeePublicRoutes = [{ path: employee.entryPath, Component: Landing }];
const Access = lazyView(() => import('./Access').then(module => ({ default: module.Access })));

export const employeeAccessRoute = { path: employee.accessPath, Component: Access };
export const employeeWorkspaceRoute = { path: employee.destination, Component: Workspace };
