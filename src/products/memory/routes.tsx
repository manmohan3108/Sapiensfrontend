import { memory } from './manifest';
import { lazyView } from '../../app/components/navigation/lazyView';
const Landing = lazyView(() => import('./pages/MemoryLandingPage').then(module => ({ default: module.MemoryLandingPage })));
const Companion = lazyView(() => import('../../app/pages/CompanionPage').then(module => ({ default: module.CompanionPage })));
export const memoryEntryRoute = { path: '/companion/open', Component: Landing };
export const memoryChatRoute = { path: memory.destination, Component: Companion };

export const sharedCompanionRoute = {
  path: '/companion/groups/:groupId?',
  Component: lazyView(() => import('./pages/GroupPage').then(module => ({ default: module.GroupPage }))),
};
