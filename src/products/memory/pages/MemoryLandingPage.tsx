import { Link } from 'react-router';
import { useAuth } from '../../../app/contexts/AuthContext';
import { SapiensBrandMark } from '../../../app/components/customer/SapiensBrandMark';
import '../../../styles/science-product-theme.css';
import '../../../styles/product-setup.css';

export function MemoryLandingPage() {
  const { user } = useAuth();
  const next = '/home?product=memory';
  return <main className="product-surface science-product-theme product-setup">
    <Link to="/products">All products</Link><SapiensBrandMark />
    <h1>A companion that carries your conversations forward.</h1>
    <p>Talk, revisit personal context and use voice with your Sapien.</p>
    <p>This is the initial companion experience. Dedicated dementia support and caregiver access are not available yet.</p>
    <Link className="setup-primary" to={user ? next : '/register?next=' + encodeURIComponent(next)}>Set up your companion</Link>
  </main>;
}
