export interface SetupProgress {
  version: number;
  completed_steps: string[];
}
export interface SapienExperience {
  sapien_id: number;
  product: string;
  configured: boolean;
  employee_ready?: boolean;
  revision: number;
  onboarding: Record<string, SetupProgress>;
  updated_at: string | null;
}
