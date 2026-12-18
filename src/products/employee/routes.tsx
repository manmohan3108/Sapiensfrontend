import { lazyView } from '../../app/components/navigation/lazyView';
const Landing = lazyView(() => import('./pages/ProductPage').then(module => ({ default: module.ProductPage })));
const Workspace = lazyView(() => import('../../app/pages/WorkspacePage').then(module => ({ default: module.WorkspacePage })));
export const employeePublicRoutes = [{ path: '/employee', Component: Landing }];
export const employeeProtectedRoutes = [{ path: '/employee/workspace', Component: Workspace }];
