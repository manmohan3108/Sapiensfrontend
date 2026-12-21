import { BookOpenCheck } from 'lucide-react';
import type { ProductManifest } from '../types';

export const accounting = {
  id: 'accounting', name: 'Accounting & CA', Icon: BookOpenCheck,
  description: 'Manage client work, track missing documents and review submissions with your accounting Sapien.',
  entryPath: '/home?product=accounting', destination: '/accounting', version: 1, steps: [],
} satisfies ProductManifest;
