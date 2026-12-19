import { useEffect } from 'react';
import { GraduationCap } from 'lucide-react';
import { Link } from 'react-router';
import '../styles/science-product-theme.css';
import '../styles/product-setup.css';

export const teaching = {
  id: 'teaching', name: 'Teaching AI', Icon: GraduationCap, entryPath: '/teaching',
  description: 'Coming soon · A new space for teaching and learning.',
};

export function TeachingAI() {
  useEffect(() => {
    const previous = document.title;
    document.title = 'Teaching AI | Sapiens';
    return () => { document.title = previous; };
  }, []);
  return <main className="product-surface science-product-theme product-setup">
    <Link to="/products">← All products</Link>
    <header>
      <GraduationCap aria-hidden="true" size={36} />
      <h1>{teaching.name}</h1>
      <p>Coming soon</p>
    </header>
    <p>We’re exploring how Sapiens can support teaching and learning. Setup isn’t available yet.</p>
  </main>;
}
