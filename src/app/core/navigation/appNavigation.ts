export type AppArea = 'directory' | 'experience' | 'work-access' | 'workspace' | 'companion' | 'integrations' | 'connections' | 'analyse' | 'simulations';
export const appDestinations = (admin: boolean, analysisAccess: boolean) => [
  { id: 'directory' as AppArea, label: 'Your Sapiens', path: admin ? '/admin' : '/home', needsSapien: false },
  { id: 'experience' as AppArea, label: 'Experience', path: '/experience', needsSapien: true },
  { id: 'workspace' as AppArea, label: 'Workspace', path: '/workspace', needsSapien: true },
  { id: 'companion' as AppArea, label: 'Companion', path: '/companion', needsSapien: true },
  { id: 'integrations' as AppArea, label: 'Integrations', path: '/integrations', needsSapien: true },
  { id: 'connections' as AppArea, label: 'Connections', path: '/connections', needsSapien: true },
  ...(analysisAccess ? [
    { id: 'analyse' as AppArea, label: 'Analyse', path: admin ? '/admin/analyse' : '/analyse', needsSapien: true },
    { id: 'simulations' as AppArea, label: 'Simulations', path: '/admin/simulations', needsSapien: false },
  ] : []),
];

export function appArea(path: string): AppArea | null {
  if (path === '/admin' || path === '/home') return 'directory';
  if (path === '/employee/access') return 'work-access';
  if (path === '/experience' || path.startsWith('/setup/')) return 'experience';
  if (path === '/workspace' || path === '/employee/workspace') return 'workspace';
  if (path === '/companion' || path === '/memory/companion') return 'companion';
  if (path === '/integrations') return 'integrations';
  if (path === '/connections') return 'connections';
  if (/^\/(?:admin\/)?analyse(?:\/|$)/.test(path)) return 'analyse';
  if (/^\/admin\/simulations(?:\/|$)/.test(path)) return 'simulations';
  return null;
}

// Preserve Sapien-scoped pages while dropping record-specific query state. A run
// belongs to its original Sapien, so switching from a world returns to the new
// Sapien's Simulation Lab instead of trying to reuse the run.
export function destinationAfterSwitch(path: string, id?: string, name?: string): string {
  if (appArea(path) === 'experience' || path === '/employee/access' || path === '/employee/workspace' || path === '/memory/companion') return '/experience?open=1';
  if (appArea(path) === 'analyse' || path === '/connections' || path === '/integrations' || path === '/workspace' || path === '/companion') return path;
  if (appArea(path) === 'simulations') return simulationLabPath(id, name);
  return '/workspace';
}

export function simulationLabPath(id?: string, name?: string, returnTo = '/workspace') {
  if (!id) return '/admin/simulations';
  const params = new URLSearchParams({ sapienId: id, sapienName: name || 'Sapiens', returnTo });
  return `/admin/simulations?${params}`;
}
