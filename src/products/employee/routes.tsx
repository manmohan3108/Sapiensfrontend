import { lazyView } from '../../app/components/navigation/lazyView';
const Landing = lazyView(() => import('./pages/ProductPage').then(module => ({ default: module.ProductPage })));
const Workspace = lazyView(() => import('../../app/pages/WorkspacePage').then(module => ({ default: module.WorkspacePage })));
export const employeePublicRoutes = [{ path: '/employee', Component: Landing }];
const Access = lazyView(() => import('./Access').then(module => ({ default: module.Access })));
export const employeeProtectedRoutes = [{ path: '/employee/access', Component: Access }, { path: '/employee/workspace', Component: Workspace }];
