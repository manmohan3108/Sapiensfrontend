import { lazyView } from '../../app/components/navigation/lazyView';
const Workspace = lazyView(() => import('../../app/pages/WorkspacePage').then(module => ({ default: module.WorkspacePage })));
const Companion = lazyView(() => import('../../app/pages/CompanionPage').then(module => ({ default: module.CompanionPage })));
export const generalProtectedRoutes = [
  { path: '/workspace', Component: Workspace },
  { path: '/companion', Component: Companion },
];