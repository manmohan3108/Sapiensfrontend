import { lazyView } from '../../app/components/navigation/lazyView';
const Landing = lazyView(() => import('./pages/MemoryLandingPage').then(module => ({ default: module.MemoryLandingPage })));
const Companion = lazyView(() => import('../../app/pages/CompanionPage').then(module => ({ default: module.CompanionPage })));
export const memoryPublicRoutes = [{ path: '/memory', Component: Landing }];
export const memoryProtectedRoutes = [{ path: '/memory/companion', Component: Companion }];
