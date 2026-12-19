import { AudioLines } from 'lucide-react';
import type { ProductManifest } from '../types';
import { lazyView } from '../../app/components/navigation/lazyView';
const Introduction = lazyView(() => import('./onboarding').then(module => ({ default: module.Introduction })));
const Privacy = lazyView(() => import('./onboarding').then(module => ({ default: module.Privacy })));
const Review = lazyView(() => import('./onboarding').then(module => ({ default: module.Review })));
export const memory = {
  id: 'memory', name: 'Memory companion', description: 'Personal conversations, remembered context and voice.',
  Icon: AudioLines, entryPath: '/memory', destination: '/memory/companion', singlePage: true, version: 1,
  steps: [{ id: 'introduction', label: 'Your companion', Content: Introduction }, { id: 'privacy', label: 'Sharing', Content: Privacy }, { id: 'review', label: 'First conversation', Content: Review }],
} satisfies ProductManifest;
