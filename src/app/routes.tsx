// Keep the public homepage eager: its established CSS cascade must load before shared screens.
import { LandingDirectionsPage, ScienceLandingPage } from './pages/LandingDirectionsPage';
import { lazyView } from './components/navigation/lazyView';
import { usePresentation } from './contexts/PresentationContext';
import { createBrowserRouter, Navigate, useLocation, useSearchParams } from 'react-router';
import { legacyCompanionPath } from './core/auth/navigation';
import { memoryEntryRoute, sharedCompanionRoute } from '../products/memory/routes';
import { productPublicRoutes, productProtectedRoutes } from '../products/routes';
import { findProduct } from '../products/registry';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AccessDeniedPage, GuestRoute, ProtectedRoute } from './components/auth/RouteGuards';
import { useAuth } from './contexts/AuthContext';
import { YourSapiensLink } from './components/navigation/YourSapiensLink';

const ProductPage = lazyView(() => import('../products/employee/pages/ProductPage').then(module => ({ default: module.ProductPage })));
const LandingPage = lazyView(() => import('./pages/LandingPage').then(module => ({ default: module.LandingPage })));
const IntegrationsPage = lazyView(() => import('./pages/IntegrationsPage').then(module => ({ default: module.IntegrationsPage })));
const ConnectionsPage = lazyView(() => import('./pages/ConnectionsPage').then(module => ({ default: module.ConnectionsPage })));
const ProfilePage = lazyView(() => import('./pages/ProfilePage').then(module => ({ default: module.ProfilePage })));
const ConnectionAuthorizationReturn = lazyView(() => import('./pages/ConnectionAuthorizationReturn').then(module => ({ default: module.ConnectionAuthorizationReturn })));
const AnalysePage = lazyView(() => import('./pages/AnalysePage').then(module => ({ default: module.AnalysePage })));
const SimulationLabPage = lazyView(() => import('./pages/SimulationLabPage').then(module => ({ default: module.SimulationLabPage })));
const SimulationWorldPage = lazyView(() => import('./pages/SimulationWorldPage').then(module => ({ default: module.SimulationWorldPage })));
const AuthPage = lazyView(() => import('./pages/AuthPage').then(module => ({ default: module.AuthPage })));
const ResearchPage = lazyView(() => import('./pages/ResearchPage').then(module => ({ default: module.ResearchPage })));
const CustomerHomePage = lazyView(() => import('./pages/CustomerHomePage').then(module => ({ default: module.CustomerHomePage })));

function RoleHome() {
  const { user } = useAuth();
  const { adminView } = usePresentation();
  const [params] = useSearchParams();
  const product = findProduct(params.get('product'));
  return adminView && !product ? <Navigate to="/admin" replace /> : <CustomerHomePage key={user?.user_id + ':' + (product?.id ?? 'all')} />;
}

const ITSetup = lazyView(() => import('../platform/ITSetup').then(module => ({ default: module.ITSetup })));

function LegacyCompanion() {
  const { pathname, search, hash, state } = useLocation();
  return <Navigate replace state={state} to={{ pathname: legacyCompanionPath(pathname) ?? '/companion', search, hash }} />;
}

export const router = createBrowserRouter([
  { path: '/memory/*', Component: LegacyCompanion },
  ...productPublicRoutes.map(route => ({ ...route, ErrorBoundary })),
  { Component: () => <ProtectedRoute selection={false} standalone />, children: [
    { ...memoryEntryRoute, ErrorBoundary },
    { ...sharedCompanionRoute, ErrorBoundary },
    { path: '/companion/home', Component: () => <CustomerHomePage companionDirectory />, ErrorBoundary },
    { path: '/companion/profile', Component: () => <ProfilePage companion />, ErrorBoundary },
    { path: '/it/setup/:grantId', Component: ITSetup, ErrorBoundary },
  ] },
  { Component: () => <ProtectedRoute selection={false} />, children: [{ path: '/account/profile', Component: ProfilePage, ErrorBoundary }] },
  { path: '/connection-return', Component: ConnectionAuthorizationReturn, ErrorBoundary },
  { path: '/', Component: ScienceLandingPage, ErrorBoundary },
  { path: '/product', Component: ProductPage, ErrorBoundary },
  { path: '/research', Component: ResearchPage, ErrorBoundary },
  { path: '/research/:slug', Component: ResearchPage, ErrorBoundary },
  { path: '/design-directions', Component: LandingDirectionsPage, ErrorBoundary },
  { Component: () => <ProtectedRoute selection={false} />, children: [{ path: '/home', Component: RoleHome, ErrorBoundary }] },
  { Component: () => <ProtectedRoute selection={false} />, children: [{ path: '/access-denied', Component: AccessDeniedPage, ErrorBoundary }] },
  {
    Component: GuestRoute,
    children: [
      { path: '/companion', Component: () => <AuthPage mode="login" />, ErrorBoundary },
      { path: '/companion/register', Component: () => <AuthPage mode="register" />, ErrorBoundary },
      { path: '/login', Component: () => <AuthPage mode="login" />, ErrorBoundary },
      { path: '/register', Component: () => <AuthPage mode="register" />, ErrorBoundary },
    ],
  },
  {
    Component: ProtectedRoute,
    children: [
      ...productProtectedRoutes.map(route => ({ ...route, ErrorBoundary })),
      { path: '/connections', Component: ConnectionsPage, ErrorBoundary },
      { path: '/integrations', Component: IntegrationsPage, ErrorBoundary },
    ],
  },
  {
    Component: () => <ProtectedRoute analysis />,
    children: [
      { path: '/admin/analyse', Component: AnalysePage, ErrorBoundary },
      { path: '/analyse', Component: AnalysePage, ErrorBoundary },
      { path: '/analyse/:section', Component: AnalysePage, ErrorBoundary },
      { path: '/admin/analyse/:section', Component: AnalysePage, ErrorBoundary },
    ],
  },
  {
    Component: () => <ProtectedRoute roles={['admin']} selection={false} />,
    children: [
      { path: '/admin', Component: LandingPage, ErrorBoundary },
    ],
  },
  {
    Component: () => <ProtectedRoute analysis selection={false} />,
    children: [
      { path: '/admin/simulations', Component: SimulationLabPage, ErrorBoundary },
      { path: '/admin/simulations/:runId/world/*', Component: SimulationWorldPage, ErrorBoundary },
      { path: '/engram', Component: () => <Navigate to="/admin/analyse/engram" replace />, ErrorBoundary },
      { path: '/engine-bus', Component: () => <Navigate to="/admin/analyse/engine-bus" replace />, ErrorBoundary },
    ],
  },
  {
    path: '*',
    ErrorBoundary,
    Component: () => (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#060a15' }}>
        <div className="text-center">
          <h1 className="mb-2 text-white/80">404 — Page Not Found</h1>
          <p className="text-white/40">The page you&apos;re looking for doesn&apos;t exist.</p>
          <div className="mt-4"><YourSapiensLink className="px-3 text-white hover:bg-white/10" /></div>
          <a href="/" className="text-violet-400 hover:text-violet-300 hover:underline mt-4 inline-block transition-colors">
            Return to Home
          </a>
        </div>
      </div>
    ),
  },
]);


