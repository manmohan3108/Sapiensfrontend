import { AudioLines } from 'lucide-react';
import type { ProductManifest } from '../types';
import { lazyView } from '../../app/components/navigation/lazyView';
// Retain v1 step IDs for validation of previously saved progress only.
const Introduction = lazyView(() => import('./onboarding').then(module => ({ default: module.Introduction })));
const Privacy = lazyView(() => import('./onboarding').then(module => ({ default: module.Privacy })));
const Review = lazyView(() => import('./onboarding').then(module => ({ default: module.Review })));
export const memory = {
  id: 'memory', name: 'Companion', description: 'Talk or type about your day. Come back to what matters.',
  Icon: AudioLines, entryPath: '/companion', destination: '/companion/chat', singlePage: true, version: 1,
  steps: [{ id: 'introduction', label: 'Your companion', Content: Introduction }, { id: 'privacy', label: 'Sharing', Content: Privacy }, { id: 'review', label: 'First conversation', Content: Review }],
} satisfies ProductManifest;
