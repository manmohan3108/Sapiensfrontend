import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useSapiensStore } from '../app/core/state/sapiensStore';
import { useExperience } from '../platform/experiences/useExperience';
import { completedSteps, findProduct, products } from './registry';
import '../styles/science-product-theme.css';
import '../styles/product-setup.css';

function ExperienceSetup({ sapienId, name }: { sapienId: string; name: string }) {
  const { productId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data, error, busy, save, reload } = useExperience(sapienId);
  const product = findProduct(productId ?? data?.product);
  let steps: string[] = [];
  let contractError = '';
  if (data && product) {
    try { steps = completedSteps(product, data.onboarding[product.id]); }
    catch (caught) { contractError = caught instanceof Error ? caught.message : 'Unsupported setup.'; }
  }
  if (data && !error && !contractError && product && params.get('open') === '1' && !productId) {
    const destination = !data.configured || steps.length === product.steps.length
      ? product.destination : '/setup/' + product.id;
    return <Navigate to={destination} replace state={location.state} />;
  }
  const issue = error || contractError || (data && !product ? 'This product experience is not supported by this frontend.' : '');
  const active = data?.configured && data.product === product?.id;
  const step = product?.steps[steps.length];
  const Content = active || !steps.length ? step?.Content : product?.steps[0]?.Content;
  const opening = product?.singlePage || !step || (active && steps.length === (product?.steps.length ?? 0) - 1);
  const employee = product?.id === 'employee';
  const guided = employee && !!Content;
  const needsAccess = employee && active && !step && !data?.employee_ready;
  const action = opening ? (product?.id === 'memory' ? 'Open companion' : 'Open workspace')
    : !active && steps.length ? 'Resume setup' : !employee ? 'Continue'
    : step?.id === 'tools' ? 'Continue to first task' : 'Choose tools';
  const advance = async () => {
    if (!product || !data) return;
    const next = product.singlePage ? product.steps.map(item => item.id)
      : !active && steps.length ? steps : step ? [...steps, step.id] : steps;
    const result = await save(product.id, product.version, next);
    if (result && next.length === product.steps.length) navigate(product.destination, { state: location.state });
  };
  const nextButton = <button className="setup-primary" disabled={busy} onClick={() => void advance()}>
    {busy ? 'Saving…' : action}
  </button>;
  return <main className={'product-surface science-product-theme product-setup' + (employee ? ' employee-setup' : '')}>
    {employee ? <h1>Employee setup · {name}</h1> : <header><p>Experience for {name}</p><h1>{product?.name ?? 'Choose an experience'}</h1></header>}
    {issue ? <div role="alert"><p>{issue}</p><button onClick={reload}>Reload setup</button></div>
      : !data ? <p role="status">Loading setup…</p>
      : product && <section aria-label="Setup">
        {!product.singlePage && !needsAccess && <ol className="setup-steps">{product.steps.map((item, index) => <li key={item.id} aria-current={index === (employee && !active ? 0 : steps.length) ? 'step' : undefined}>
          <span aria-hidden="true">{index < steps.length && (!employee || active) ? '✓' : index + 1}</span>{item.label}
        </li>)}</ol>}
        <div className="setup-content">
          {product.singlePage ? product.steps.map(({ id, Content: Section }) => <Section key={id} />)
            : needsAccess ? <><h2>Connect a work tool</h2><p>{name} needs at least one approved connection to open the Employee workspace.</p><Link className="setup-primary" to="/employee/access">Review work access</Link></>
            : Content ? <Content>{guided && nextButton}</Content> : <><h2>Setup reviewed</h2><p>You can continue with {name}. Connected tools retain their own access and verification status.</p>{product.accessPath && <Link to={product.accessPath}>Manage work access</Link>}</>}
        </div>
        {!active && !employee && <p>Use this experience for {name}. Existing memories, tools and progress in other experiences are preserved.</p>}
        {!guided && !needsAccess && nextButton}
        <span className="sr-only" role="status">{busy ? 'Saving setup progress…' : ''}</span>
      </section>}
    {!employee && <nav className="setup-products" aria-label="Choose another experience">
      {products.map(item => busy ? <span key={item.id}>{item.name}</span> : <Link key={item.id} to={'/setup/' + item.id}>{item.name}</Link>)}
    </nav>}
    <footer><Link to="/home">Back to your Sapiens</Link>{employee && <> · <Link to="/products">All products</Link></>}</footer>
  </main>;
}
export function ExperiencePage() {
  const sapien = useSapiensStore(state => state.currentSapiens);
  const { productId } = useParams();
  return sapien ? <ExperienceSetup key={sapien.id + ':' + (productId ?? '')} sapienId={sapien.id} name={sapien.name} /> : null;
}
