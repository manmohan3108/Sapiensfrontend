import { Link } from 'react-router';
import { Access } from './Access';

export function Introduction() {
  return <><h2>Give your teammate a product to learn</h2><p>Start with a dedicated work Sapien. Choose the tools your team uses, ask IT to connect them, then approve each account.</p><Link to="/home?product=employee&create=1">Create a separate work Sapien</Link></>;
}
export function Tools() {
  return <Access embedded />;
}
export function Review() {
  return <><h2>Ask about one feature</h2><p>Try “How do refunds work, which exceptions apply, and who approves them?” Send your question in the workspace when ready.</p><p>Only approved accounts can be used for dedicated work. <Link to="/employee/access">Review work access</Link></p></>;
}
