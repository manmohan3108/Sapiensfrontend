import { teaching, TeachingAI } from './TeachingAI';
import { generalProtectedRoutes } from './general/routes';
import { lazyView } from '../app/components/navigation/lazyView';
import { employeePublicRoutes, employeeProtectedRoutes } from './employee/routes';
import { memoryPublicRoutes, memoryProtectedRoutes } from './memory/routes';
const ProductsPage = lazyView(() => import('./ProductsPage').then(module => ({ default: module.ProductsPage })));
const ExperiencePage = lazyView(() => import('./ExperiencePage').then(module => ({ default: module.ExperiencePage })));
export const productPublicRoutes = [{ path: '/products', Component: ProductsPage }, ...employeePublicRoutes, ...memoryPublicRoutes,
  { path: teaching.entryPath, Component: TeachingAI }];
export const productProtectedRoutes = [
  ...generalProtectedRoutes, ...employeeProtectedRoutes, ...memoryProtectedRoutes,
  { path: '/experience', Component: ExperiencePage },
  { path: '/setup/:productId', Component: ExperiencePage },
];
