import type { ComponentType, PropsWithChildren } from 'react';
export interface OnboardingStep {
  id: string;
  label: string;
  Content: ComponentType<PropsWithChildren>;
}
export interface ProductManifest {
  id: string;
  name: string;
  description: string;
  Icon: import('lucide-react').LucideIcon;
  entryPath: string;
  destination: string;
  accessPath?: string;
  singlePage?: boolean;
  version: number;
  steps: readonly OnboardingStep[];
}
