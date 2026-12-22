import { useEffect } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { ThemeToggle } from '../app/components/ThemeToggle';
import { SapiensBrandMark } from '../app/components/customer/SapiensBrandMark';
import { useAuth } from '../app/contexts/AuthContext';
import { products } from './registry';
import { teaching } from './TeachingAI';
import '../styles/science-product-theme.css';
import '../styles/products.css';

export function ProductsPage() {
  const { user } = useAuth();
  useEffect(() => {
    const previous = document.title;
    document.title = 'Products | Sapiens';
    return () => { document.title = previous; };
  }, []);

  return <div className="product-surface science-product-theme product-directory">
    <a className="directory-skip" href="#products-main">Skip to products</a>
    <header>
      <Link to="/" className="directory-brand"><SapiensBrandMark />Sapiens</Link>
      <Link to={user ? '/home' : '/login'}>{user ? 'Your Sapiens' : 'Sign in'}</Link>
      <ThemeToggle />
    </header>
    <main id="products-main" tabIndex={-1}>
      <h1>Choose your Sapiens experience</h1>
      <ul>
        {[...products, teaching].map(({ id, name, entryPath, description, Icon }) => (
          <li key={id}>
            <Link to={id === 'employee' ? '/home?product=employee' : entryPath}>
              <Icon size={32} strokeWidth={1.6} aria-hidden="true" />
              <div><h2>{name}</h2><p>{description}</p></div>
              <ArrowUpRight size={22} aria-hidden="true" />
            </Link>
            {id === 'accounting' && <Link className="sample-link" to="/accounting/demo">
              Try sample firm <ArrowUpRight size={17} aria-hidden="true" />
            </Link>}
          </li>
        ))}
      </ul>
      {user && <Link className="directory-setup" to="/experience">View setup for an existing Sapien</Link>}
    </main>
  </div>;
}