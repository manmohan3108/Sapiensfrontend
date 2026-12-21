import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useSapiensStore } from '../app/core/state/sapiensStore';
import { useExperience } from '../platform/experiences/useExperience';
import { completedSteps, directoryPath, findProduct, setupPath } from './registry';
import '../styles/science-product-theme.css';
import '../styles/product-setup.css';

function ExperienceSetup({ sapienId, name }: { sapienId: string; name: string }) {
  const { productId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data, error, busy, save, reload } = useExperience(sapienId);
  const product = findProduct(data?.product);
  if (data && productId && productId !== data.product) {
    const requested = findProduct(productId);
    return <Navigate to={requested ? directoryPath(requested) : '/products'} replace />;
  }
  if (product && !product.steps.length) return <Navigate to={product.destination} replace />;
  let steps: string[] = [];
  let contractError = '';
  if (data && product) {
    try { steps = completedSteps(product, data.onboarding[product.id]); }
    catch (caught) { contractError = caught instanceof Error ? caught.message : 'Unsupported setup.'; }
  }
  if (data && product && !error && !contractError && !productId) {
    if (product.id === 'memory') return <Navigate to={product.destination} replace state={{ companionId: sapienId }} />;
    if (params.get('open') === '1') {
      const pending = data.configured && steps.length < product.steps.length;
      return <Navigate to={pending ? setupPath(product) : product.destination} replace state={location.state} />;
    }
  }
  const issue = error || contractError || (data && !product ? 'This product experience is not supported by this frontend.' : '');
  const step = product?.steps[steps.length];
  const Content = step?.Content;
  const opening = product?.singlePage || !step || steps.length === (product?.steps.length ?? 0) - 1;
  const employee = product?.id === 'employee';
  const guided = employee && !!Content;
  const needsAccess = employee && !step && !data?.employee_ready;
  const action = opening ? 'Open workspace' : !employee ? 'Continue'
    : step?.id === 'tools' ? 'Continue to first task' : 'Choose tools';
  const advance = async () => {
    if (!product || !data) return;
    const next = product.singlePage ? product.steps.map(item => item.id)
      : step ? [...steps, step.id] : steps;
    const result = await save(product.id, product.version, next);
    if (result && next.length === product.steps.length) navigate(product.destination, { state: location.state });
  };
  const nextButton = <button className="setup-primary" disabled={busy} onClick={() => void advance()}>
    {busy ? 'Saving…' : action}
  </button>;
  return <main className={'product-surface science-product-theme product-setup' + (employee ? ' employee-setup' : '')}>
    {employee ? <h1>Employee setup · {name}</h1> : <header><p>Experience for {name}</p><h1>{product?.name ?? 'Product setup'}</h1></header>}
    {issue ? <div role="alert"><p>{issue}</p><button onClick={reload}>Reload setup</button></div>
      : !data ? <p role="status">Loading setup…</p>
      : product && <section aria-label="Setup">
        {!product.singlePage && !needsAccess && <ol className="setup-steps">{product.steps.map((item, index) => <li key={item.id} aria-current={index === steps.length ? 'step' : undefined}>
          <span aria-hidden="true">{index < steps.length ? '✓' : index + 1}</span>{item.label}
        </li>)}</ol>}
        <div className="setup-content">
          {product.singlePage ? product.steps.map(({ id, Content: Section }) => <Section key={id} />)
            : needsAccess ? <><h2>Connect a work tool</h2><p>{name} needs at least one approved connection to open the Employee workspace.</p><Link className="setup-primary" to="/employee/access">Review work access</Link></>
            : Content ? <Content>{guided && nextButton}</Content> : <><h2>Setup reviewed</h2><p>You can continue with {name}. Connected tools retain their own access and verification status.</p>{product.accessPath && <Link to={product.accessPath}>Manage work access</Link>}</>}
        </div>
        {!guided && !needsAccess && nextButton}
        <span className="sr-only" role="status">{busy ? 'Saving setup progress…' : ''}</span>
      </section>}
    <footer><Link to="/home">Back to your Sapiens</Link>{employee && <> · <Link to="/products">All products</Link></>}</footer>
  </main>;
}
export function ExperiencePage() {
  const sapien = useSapiensStore(state => state.currentSapiens);
  const { productId } = useParams();
  return sapien ? <ExperienceSetup key={sapien.id + ':' + (productId ?? '')} sapienId={sapien.id} name={sapien.name} /> : null;
}
