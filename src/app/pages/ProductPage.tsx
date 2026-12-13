import { useEffect } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, BookOpen, Check, CircleHelp, Code2, FileText, MessageSquare, UserRound } from 'lucide-react';
import { SapiensBrandMark } from '../components/customer/SapiensBrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../contexts/AuthContext';
import '../../styles/product-story.css';

function RequestGraphic() {
  return <div className="story-request">
    <div className="story-request-label"><MessageSquare size={15} aria-hidden="true" />A question for your Sapien</div><div className="story-message"><span className="story-avatar" aria-hidden="true"><UserRound size={20} /></span><div><strong>You → Sapien</strong><p>“I’m new to this product. Explain how refunds work, including exceptions and who approves them.”</p></div></div>
    <div className="story-acceptance"><SapiensBrandMark /><p>“I’ll check the sources and ask the people who know.”</p></div>
  </div>;
}

function EvidenceGraphic() {
  return <div className="story-evidence">
    <div className="story-source-pair">
      <div className="story-policy-sheet"><header><FileText size={18} aria-hidden="true" /><span>Policy document</span></header><strong>Refund eligibility</strong><div className="story-paper-lines" aria-hidden="true"><i /><i /></div><mark>Standard: within 30 days</mark><div className="story-paper-lines" aria-hidden="true"><i /><i /></div></div>
      <div className="story-code-window"><header><Code2 size={18} aria-hidden="true" /><span>Code path</span></header><div className="story-code-line"><span aria-hidden="true">01</span><code>Enterprise account?</code></div><div className="story-code-line is-highlighted"><span aria-hidden="true">02</span><code>→ Manual approval</code></div><div className="story-code-line"><span aria-hidden="true">03</span><code>Approver: not defined</code></div><small>Simplified example</small></div>
    </div>
    <div className="story-evidence-join" aria-hidden="true"><svg viewBox="0 0 500 32" preserveAspectRatio="none"><path d="M125 0 V14 H375 V0 M250 14 V32" /></svg></div>
    <div className="story-question"><CircleHelp size={20} aria-hidden="true" /><p><strong>Who approves enterprise refunds?</strong><span>The sources don’t say.</span></p></div>
  </div>;
}
function PeopleGraphic() {
  return <ol className="story-conversation" aria-label="Example conversation, in order">
    <li><span className="story-avatar" aria-hidden="true"><SapiensBrandMark /></span><div><strong>Sapien → Ravi <span className="story-channel">Engineering</span></strong><p>“Who owns enterprise approvals?”</p></div></li>
    <li><span className="story-avatar" aria-hidden="true">R</span><div><strong>Ravi → Sapien <span className="story-channel">Introduction</span></strong><p>“Mira in Finance can confirm.”</p></div></li>
    <li><span className="story-avatar" aria-hidden="true"><SapiensBrandMark /></span><div><strong>Sapien → Mira <span className="story-channel">Follow-up</span></strong><p>“Can you confirm who approves and who submits?”</p></div></li>
    <li><span className="story-avatar" aria-hidden="true">M</span><div><strong>Mira → Sapien <span className="story-channel">Finance</span></strong><p>“Finance approves. Support submits.”</p></div></li>
  </ol>;
}

function FeatureGuide() {
  return <article className="story-guide" aria-label="Illustrative refund feature guide">
    <header><span className="story-guide-emblem"><BookOpen size={25} aria-hidden="true" /></span><div><span className="story-guide-kicker">Your feature guide</span><h3>How refunds work</h3></div><span className="story-example-tag">Example</span></header>
    <div className="story-refund-flow" aria-label="Example refund workflow">
      <div className="story-flow-node"><MessageSquare size={16} aria-hidden="true" />Refund requested</div><svg className="story-branch-connector" viewBox="0 0 500 24" preserveAspectRatio="none" aria-hidden="true"><path d="M250 0 V10 M125 24 V10 H375 V24" /></svg>
      <div className="story-branches"><div><FileText size={22} aria-hidden="true" /><strong>Standard</strong><span>Within 30 days</span><small>Policy document</small></div><div><UserRound size={22} aria-hidden="true" /><strong>Enterprise</strong><span>Finance approval</span><small>Code + Mira’s reply</small></div></div>
      <svg className="story-branch-connector" viewBox="0 0 500 24" preserveAspectRatio="none" aria-hidden="true"><path d="M125 0 V14 H375 V0 M250 14 V24" /></svg><div className="story-flow-node is-result"><Check size={17} aria-hidden="true" />Support submits the refund</div>
    </div>
    <div className="story-guide-open"><CircleHelp size={18} aria-hidden="true" /><p><strong>Still checking: legacy invoices</strong><span>Awaiting Finance clarification.</span></p></div>
    <details className="story-sources"><summary>Sources behind this explanation</summary><ul><li>Policy document: standard refunds within 30 days.</li><li>Code path: enterprise refunds require manual approval.</li><li>Ravi: Mira in Finance owns the approval question.</li><li>Mira: Finance approves; Support submits.</li></ul><p>These sources and people are fictional examples.</p></details>
  </article>;
}

function RefundStory() {
  return <ol className="product-storyline" aria-label="From your question to a sourced answer">
    <li id="example"><span className="story-step" aria-hidden="true">1</span><div className="story-caption"><span>Start here · you ask</span><h2>“Help me understand refunds.”</h2></div><RequestGraphic /></li>
    <li><span className="story-step" aria-hidden="true">2</span><div className="story-caption"><span>Sapien checks</span><h2>“I found a rule—and a gap.”</h2><p>I compare the docs with the code.</p></div><EvidenceGraphic /></li>
    <li><span className="story-step" aria-hidden="true">3</span><div className="story-caption"><span>Sapien follows up</span><h2>“I’ll ask the right people.”</h2><p>I follow Ravi’s introduction and clarify the missing step.</p></div><PeopleGraphic /></li>
    <li><span className="story-step is-complete" aria-hidden="true"><Check size={19} /></span><div className="story-caption"><span>You receive</span><h2>“Here’s how it works.”</h2><p>The flow, rules, owners and sources. Open questions stay visible.</p></div><FeatureGuide /></li>
  </ol>;
}

export function ProductPage() {
  const { user } = useAuth();
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'From product questions to clear answers | Sapiens';
    return () => { document.title = previousTitle; };
  }, []);
  return <div className="product-surface science-product-theme product-story"><a className="product-skip" href="#product-main">Skip to story</a><div className="product-story-wrap">
    <header className="product-story-nav"><Link className="product-wordmark" to="/"><SapiensBrandMark /><span>Sapiens</span></Link><nav aria-label="Product navigation"><Link to="/research">Research</Link><Link to={user ? '/home' : '/login'}>{user ? 'Your Sapiens' : 'Sign in'}</Link><ThemeToggle /></nav></header>
    <main id="product-main" tabIndex={-1}>
      <div className="story-heading"><h1>An AI teammate that learns your product.</h1><p>Sapiens reads your docs and code, asks your team, and follows up—so you can understand how your product works, with help managing it along the way.</p><p><span>Illustrative story.</span></p></div>
      <RefundStory />
      <section className="story-outcome" aria-labelledby="outcome-title"><MessageSquare size={28} aria-hidden="true" /><div><h2 id="outcome-title">Understand the feature. Skip the chasing.</h2><p>Use the guide to onboard, answer questions and plan changes.</p></div></section>
      <div className="story-availability"><p>Use connected documents, repositories and conversations within your account permissions.</p><p>This is the intended experience; proactive follow-through is being validated.</p></div>
      <section className="product-next" aria-labelledby="product-next-title"><h2 id="product-next-title">What would you like to understand?</h2><Link className="product-story-button" to={user ? '/home' : '/register'}>{user ? 'Choose your Sapien' : 'Get started'}<ArrowUpRight size={18} aria-hidden="true" /></Link></section>
    </main><footer className="product-story-footer"><Link to="/">Sapiens · An AI individual shaped by experience.</Link><Link to="/research">Explore the research</Link></footer>
  </div></div>;
}
