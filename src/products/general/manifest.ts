import { Compass } from 'lucide-react';
import type { ProductManifest } from '../types';
import { lazyView } from '../../app/components/navigation/lazyView';
const Introduction = lazyView(() => import('./onboarding').then(module => ({ default: module.Introduction })));
const Review = lazyView(() => import('./onboarding').then(module => ({ default: module.Review })));
export const general = {
  id: 'general', name: 'General Sapiens', description: 'Explore the full workspace with your AI individual.',
  Icon: Compass, entryPath: '/?product=general', destination: '/workspace', singlePage: true, version: 1,
  steps: [{ id: 'introduction', label: 'Your Sapien', Content: Introduction }, { id: 'review', label: 'Get started', Content: Review }],
} satisfies ProductManifest;
