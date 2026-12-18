import type { ComponentType } from 'react';
export interface OnboardingStep {
  id: string;
  label: string;
  Content: ComponentType;
}
export interface ProductManifest {
  id: string;
  name: string;
  description: string;
  Icon: import('lucide-react').LucideIcon;
  entryPath: string;
  destination: string;
  version: number;
  steps: readonly OnboardingStep[];
}
