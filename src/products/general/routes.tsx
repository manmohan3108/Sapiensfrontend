import { general } from './manifest';
import { lazyView } from '../../app/components/navigation/lazyView';
const Workspace = lazyView(() => import('../../app/pages/WorkspacePage').then(module => ({ default: module.WorkspacePage })));
export const generalWorkspaceRoute = { path: general.destination, Component: Workspace };