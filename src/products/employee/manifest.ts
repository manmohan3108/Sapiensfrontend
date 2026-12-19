import { BriefcaseBusiness } from 'lucide-react';
import type { ProductManifest } from '../types';
import { lazyView } from '../../app/components/navigation/lazyView';
const Introduction = lazyView(() => import('./onboarding').then(module => ({ default: module.Introduction })));
const Tools = lazyView(() => import('./onboarding').then(module => ({ default: module.Tools })));
const Review = lazyView(() => import('./onboarding').then(module => ({ default: module.Review })));
export const employee = {
  id: 'employee', name: 'Employee', description: 'Understand products and coordinate work with your team.',
  Icon: BriefcaseBusiness, entryPath: '/employee', destination: '/employee/workspace', accessPath: '/employee/access', version: 1,
  steps: [{ id: 'introduction', label: 'Your teammate', Content: Introduction }, { id: 'tools', label: 'Tools', Content: Tools }, { id: 'review', label: 'First task', Content: Review }],
} satisfies ProductManifest;
