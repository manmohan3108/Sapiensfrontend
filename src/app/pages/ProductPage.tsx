import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Check, CircleHelp, Code2, FileText, FolderOpen, GitBranch, ListTodo, Mail, MessageSquare, Search, Users } from 'lucide-react';
import { SapiensBrandMark } from '../components/customer/SapiensBrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../contexts/AuthContext';
import '../../styles/product-story.css';

const stages = [
  { id: 'read', label: 'Connect the evidence', Icon: Search, title: 'The docs explain the rule. The code reveals an exception.',
    action: 'Compare the policy with the implementation.', from: 'Sapien finds a gap', message: 'Enterprise refunds go to manual review. Who approves them?', result: 'A specific question to investigate' },
  { id: 'ask', label: 'Ask & follow up', Icon: MessageSquare, title: 'Find the person who knows the missing piece.',
    action: 'Ask Ravi, then follow his introduction to Finance.', from: 'Mira · Finance · example reply', message: 'Finance approves enterprise refunds before Support submits them.', result: 'An owner and an approval step, with a source' },
  { id: 'explain', label: 'Build the feature guide', Icon: BookOpen, title: 'Give the team an explanation they can check.',
    action: 'Bring the flow, rules, owners and sources together.', from: 'Sapien flags what is still unknown', message: 'Legacy invoices are not covered by these sources. I’m waiting for Finance to clarify.', result: 'A usable guide with the remaining gap visible' },
] as const;

function Evidence() {
  return <div className="refund-evidence"><h3><span>01</span>Knowledge is scattered</h3>
    <details className="refund-source"><summary><FileText size={20} aria-hidden="true" /><span>Policy document<small>“Refunds within 30 days”</small></span></summary><p id="refund-policy">Example policy: standard refunds are eligible within 30 days. Enterprise approval is not explained.</p></details>
    <details className="refund-source"><summary><Code2 size={20} aria-hidden="true" /><span>Repository<small>Enterprise → manual review</small></span></summary><p id="refund-code">Example code path: enterprise accounts are routed to manual review before a refund is submitted.</p></details>
    <details className="refund-source"><summary><MessageSquare size={20} aria-hidden="true" /><span>Ravi · Engineering<small>“Finance owns the exception”</small></span></summary><p id="refund-ravi">Example conversation: Ravi identifies Finance as the owner of enterprise refund approvals.</p></details>
    <div className="refund-gap"><CircleHelp size={20} aria-hidden="true" /><span>But who approves it?<br /><strong>The document doesn’t say.</strong></span></div>
  </div>;
}

function Investigation({ stage }: { stage: (typeof stages)[number] }) {
  return <div className="refund-investigation"><h3><span>02</span>Sapien investigates</h3>
    <div className="refund-core" aria-hidden="true"><span /><span /><SapiensBrandMark /></div>
    <div className="refund-action"><stage.Icon size={21} aria-hidden="true" /><p>{stage.action}</p></div>
    <div className="refund-chat"><span>{stage.from}</span><p>“{stage.message}”</p></div>
    <p className="refund-result"><Check size={16} aria-hidden="true" />{stage.result}</p>
  </div>;
}

function FeatureGuide() {
  return <div className="refund-guide"><h3><span>03</span>Your team gets clarity</h3>
    <article className="refund-document" aria-label="Example refund feature guide">
      <div className="refund-document-title"><BookOpen size={23} aria-hidden="true" /><div><h4>How refunds work</h4><span>Illustrative feature guide</span></div></div>
      <div className="refund-flow" aria-label="Example refund workflow">
        <div className="refund-flow-start">Refund requested</div><ArrowDown size={18} aria-hidden="true" />
        <div className="refund-branches"><div><strong>Standard</strong><span>Within 30 days</span><small>Policy + code</small></div><div><strong>Enterprise</strong><span>Finance approval</span><small>Code + Finance reply</small></div></div>
        <ArrowDown size={18} aria-hidden="true" /><div className="refund-flow-end">Support submits the refund</div>
      </div>
      <div className="refund-open"><CircleHelp size={16} aria-hidden="true" /><span>Still open: legacy invoice rules</span></div>
      <details className="refund-guide-sources"><summary>View the example sources</summary><ul><li>Policy: standard refunds within 30 days.</li><li>Code: enterprise refunds require manual review.</li><li>Ravi: Finance owns the exception.</li><li>Mira: Finance approves; Support submits.</li></ul><p>Fictional sources for this demonstration.</p></details>
    </article>
  </div>;
}

function RefundExample() {
  const [params, setParams] = useSearchParams();
  const stage = stages.find(item => item.id === params.get('stage')) ?? stages[0];
  function selectStage(id: (typeof stages)[number]['id']) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('stage', id);
      return next;
    }, { preventScrollReset: true });
  }
  return <section id="example" className="refund-example" aria-labelledby="example-title">
    <div className="product-section-heading"><div><p className="product-eyebrow">Start with a real kind of question</p><h2 id="example-title">“How does our refund feature actually work?”</h2></div><span className="product-example-label">Illustrative example</span></div>
    <div className="refund-stage-picker" role="group" aria-label="Explore how Sapien investigates">{stages.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={stage.id === id} aria-controls="refund-stage-content" onClick={() => selectStage(id)}><Icon size={18} aria-hidden="true" />{label}</button>)}</div>
    <div id="refund-stage-content"><p className="refund-stage-caption" role="status">{stage.title}</p>
      <div className="refund-board"><Evidence /><div className="refund-board-arrow" aria-hidden="true"><ArrowRight /></div><Investigation stage={stage} /><div className="refund-board-arrow" aria-hidden="true"><ArrowRight /></div><FeatureGuide /></div>
    </div>
    <div className="refund-follow-through"><MessageSquare size={20} aria-hidden="true" /><p><strong>When the answer isn’t in a document:</strong> identify the owner → ask a focused question → follow up → preserve the answer and its source.</p></div>
    <p className="product-example-note">This example shows the intended workflow, not live account activity. Proactive follow-through is being validated; automatic guide maintenance is a next capability.</p>
  </section>;
}

export function ProductPage() {
  const { user } = useAuth();
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Understand your product with Sapiens';
    return () => { document.title = previousTitle; };
  }, []);
  return <div className="product-surface science-product-theme product-story"><a className="product-skip" href="#product-main">Skip to content</a><div className="product-story-wrap">
    <header className="product-story-nav"><Link className="product-wordmark" to="/"><SapiensBrandMark /><span>Sapiens</span></Link><nav aria-label="Product navigation"><a href="#example">See the example</a><Link to="/research">Research</Link><Link to={user ? '/home' : '/login'}>{user ? 'Your Sapiens' : 'Sign in'}</Link><ThemeToggle /></nav></header>
    <main id="product-main" tabIndex={-1}>
      <section className="product-story-hero" aria-labelledby="product-title"><div><p className="product-eyebrow">Your AI teammate for product knowledge</p><h1 id="product-title">Understand how your product actually works.</h1></div><div className="product-hero-action"><p>The answer is split across people, documents and code. Bring it into one sourced explanation—without chasing every person yourself.</p><div className="product-story-actions"><a className="product-story-button is-primary" href="#example">See the refund example<ArrowUpRight size={18} aria-hidden="true" /></a></div></div></section>
      <RefundExample />
      <section className="product-use-cases" aria-labelledby="benefits-title"><h2 id="benefits-title" className="sr-only">What your team gains</h2>
        <div><Users size={30} aria-hidden="true" /><h3>Onboard with context</h3><p>Give a new teammate the flow, rules and owners.</p></div>
        <div><Code2 size={30} aria-hidden="true" /><h3>Plan changes with evidence</h3><p>See dependencies and exceptions before changing a feature.</p></div>
        <div><BookOpen size={30} aria-hidden="true" /><h3>Answer with sources</h3><p>Show where an explanation comes from—and what is still unknown.</p></div>
      </section>
      <section className="product-tools" aria-labelledby="tools-title"><h2 id="tools-title">Use the knowledge you already have</h2><ul>{[{ name: 'Slack', Icon: MessageSquare }, { name: 'Gmail', Icon: Mail }, { name: 'Teams', Icon: Users }, { name: 'Drive', Icon: FolderOpen }, { name: 'Jira', Icon: ListTodo }, { name: 'GitHub', Icon: Code2 }, { name: 'GitLab', Icon: GitBranch }].map(({ name, Icon }) => <li key={name}><Icon size={25} aria-hidden="true" /><span>{name}</span></li>)}</ul><p>Connect the relevant accounts. Access depends on permissions and setup; Drive and GitHub are read-only.</p></section>
      <section className="product-next" aria-labelledby="product-next-title"><div><h2 id="product-next-title">Which feature does your team need to understand?</h2><p>Start with one question, its sources and the people who know it.</p></div><Link className="product-story-button is-primary" to={user ? '/home' : '/register'}>{user ? 'Choose your Sapien' : 'Get started'}<ArrowUpRight size={18} aria-hidden="true" /></Link></section>
    </main><footer className="product-story-footer"><Link to="/">Sapiens · An AI individual shaped by experience.</Link><Link to="/research">Explore the research</Link></footer>
  </div></div>;
}
