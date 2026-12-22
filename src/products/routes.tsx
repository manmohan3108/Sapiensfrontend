import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router';
import { useExperience } from '../platform/experiences/useExperience';
import { directoryPath, productForPath } from './registry';
import { teaching, TeachingAI } from './TeachingAI';
import { generalWorkspaceRoute } from './general/routes';
import { lazyView } from '../app/components/navigation/lazyView';
import { employeePublicRoutes, employeeAccessRoute, employeeWorkspaceRoute } from './employee/routes';
import { memoryChatRoute } from './memory/routes';
import { accounting } from './accounting/manifest';
const SamplePractice = lazyView(() => import('./accounting/SamplePractice'));
const AccountingPage = lazyView(() => import('./accounting/AccountingPage'));
const ProductsPage = lazyView(() => import('./ProductsPage').then(module => ({ default: module.ProductsPage })));
const ExperiencePage = lazyView(() => import('./ExperiencePage').then(module => ({ default: module.ExperiencePage })));
export const productPublicRoutes = [{ path: '/products', Component: ProductsPage }, ...employeePublicRoutes,
  { path: '/accounting/demo', Component: SamplePractice }, { path: teaching.entryPath, Component: TeachingAI }];

// SelectionGuard remounts this outlet when the verified Sapien changes.
function AssignedProduct() {
  const id = useOutletContext<string>();
  const product = productForPath(useLocation().pathname);
  const { data, error, reload } = useExperience(id);
  if (error) return <div role="alert" className="p-6">{error} <button className="p-3 underline" onClick={reload}>Try again</button></div>;
  if (!data) return <p role="status" className="p-6">Opening your conversation…</p>;
  if (!product) return <Navigate to="/products" replace />;
  if (data.product !== product.id) {
    // Legacy workspace links refer to the selected Sapien, regardless of product.
    return <Navigate to={product.id === 'general' ? '/experience?open=1' : directoryPath(product)} replace />;
  }
  if (product.id === 'employee' && product.accessPath && !data.employee_ready) return <Navigate to={product.accessPath} replace />;
  return <Outlet />;
}

export const productProtectedRoutes = [
  employeeAccessRoute,
  { Component: AssignedProduct, children: [generalWorkspaceRoute, employeeWorkspaceRoute, memoryChatRoute, { path: accounting.destination, Component: AccountingPage }] },
  { path: '/experience', Component: ExperiencePage },
  { path: '/setup/:productId', Component: ExperiencePage },
];
