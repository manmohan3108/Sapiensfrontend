import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Check, CircleHelp, Code2, FileText, FolderOpen, GitBranch, ListTodo, Mail, MessageSquare, Search, Users } from 'lucide-react';
import { SapiensBrandMark } from '../components/customer/SapiensBrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../contexts/AuthContext';
import '../../styles/product-story.css';

const stages = [
  { id: 'read', label: 'I checked', Icon: Search, title: 'I checked the docs and code.', message: 'The policy says 30 days. The code has an enterprise exception.' },
  { id: 'gap', label: 'I found a gap', Icon: CircleHelp, title: 'I found something missing.', message: 'Enterprise refunds need approval. Neither source says who gives it.' },
  { id: 'ask', label: 'I asked', Icon: MessageSquare, title: 'I asked the right people.', message: 'Ravi introduced Finance. I followed up to clarify the approval step.' },
  { id: 'explain', label: 'The answer', Icon: BookOpen, title: 'Here’s how your refund feature works.', message: 'One flow, with rules, owners and supporting sources.' },
  { id: 'open', label: 'Still checking', Icon: CircleHelp, title: 'Here’s what I’m still checking.', message: 'Legacy invoices aren’t covered. I’ve kept the question open with Finance.' },
] as const;

function SourceGraphic({ gap = false }: { gap?: boolean }) {
  return <div><div className="refund-source-pair">
    <div><FileText size={36} aria-hidden="true" /><strong>Refund policy</strong><span>Within 30 days</span><small>Document</small></div>
    <div><Code2 size={36} aria-hidden="true" /><strong>Enterprise account?</strong><span>Manual approval</span><small>Code path</small></div>
  </div><div className="refund-discovery-join" aria-hidden="true"><ArrowDown /></div>
    <div className={`refund-question${gap ? ' is-gap' : ''}`}><CircleHelp size={28} aria-hidden="true" /><div><strong>Who approves enterprise refunds?</strong><span>{gap ? 'Not in the docs. Not in the code.' : 'A missing piece to investigate.'}</span></div></div>
  </div>;
}

function PeopleGraphic() {
  return <ol className="refund-conversation" aria-label="Illustrative conversation">
    <li><span className="refund-avatar"><SapiensBrandMark /></span><div><strong>Sapien → Ravi</strong><p>“Who owns enterprise refund approvals?”</p></div></li>
    <li><span className="refund-avatar">R</span><div><strong>Ravi · Engineering</strong><p>“Ask Mira in Finance.”</p></div></li>
    <li><span className="refund-avatar"><SapiensBrandMark /></span><div><strong>Sapien → Mira · follow-up</strong><p>“Who approves and who submits?”</p></div></li>
    <li><span className="refund-avatar">M</span><div><strong>Mira · Finance</strong><p>“Finance approves. Support submits.”</p></div></li>
  </ol>;
}

function OpenQuestionGraphic() {
  return <div className="refund-unfinished"><div className="refund-confirmed"><Check size={25} aria-hidden="true" /><div><strong>Explained</strong><span>Rules · approval steps · owners</span></div></div>
    <div className="refund-question is-gap"><CircleHelp size={30} aria-hidden="true" /><div><strong>What about legacy invoices?</strong><span>Waiting for Finance</span></div></div>
    <div className="refund-open-trail"><MessageSquare size={20} aria-hidden="true" /><span>Question sent</span><ArrowRight size={18} aria-hidden="true" /><span>Answer pending</span></div><p>I’ll keep the uncertainty visible in the guide.</p>
  </div>;
}
function FeatureGuide() {
  return <div className="refund-guide">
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
  const index = Math.max(0, stages.findIndex(item => item.id === params.get('stage')));
  const stage = stages[index];
  function selectStage(id: (typeof stages)[number]['id']) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('stage', id);
      return next;
    }, { preventScrollReset: true });
  }
  return <section id="example" className="refund-example" aria-labelledby="example-title">
    <div className="product-section-heading"><h2 id="example-title">Follow my investigation</h2><span className="product-example-label">Illustrative story · fictional sources</span></div>
    <div className="refund-stage-picker" role="group" aria-label="Choose a step in Sapien’s story">{stages.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={stage.id === id} aria-controls="refund-stage-content" onClick={() => selectStage(id)}><Icon size={18} aria-hidden="true" />{label}</button>)}</div>
    <div id="refund-stage-content" className="refund-story-scene">
      <div className="refund-narrator"><div className="refund-core" aria-hidden="true"><span /><span /><SapiensBrandMark /></div><span className="refund-speaker">Sapien · step {index + 1} of 5</span>
        <div aria-live="polite" aria-atomic="true"><h3>{stage.title}</h3><p>{stage.message}</p></div>
        <div className="refund-story-controls"><button type="button" disabled={index === 0} onClick={() => selectStage(stages[Math.max(0, index - 1)].id)}>Previous</button><button type="button" onClick={() => selectStage(stages[(index + 1) % stages.length].id)}>{index === stages.length - 1 ? 'Start again' : 'Next step'}<ArrowRight size={16} aria-hidden="true" /></button></div>
      </div>
      <div className="refund-story-graphic">
        {stage.id === 'read' && <SourceGraphic />}{stage.id === 'gap' && <SourceGraphic gap />}{stage.id === 'ask' && <PeopleGraphic />}{stage.id === 'explain' && <FeatureGuide />}{stage.id === 'open' && <OpenQuestionGraphic />}
      </div>
    </div>
    <div className="refund-benefit"><Check size={23} aria-hidden="true" /><p><strong>Your team understands the feature.</strong> You didn’t have to chase every answer.</p></div>
    <p className="product-example-note">Intended workflow; proactive follow-through is being validated. Automatic guide maintenance is a next capability.</p>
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
      <section className="product-story-hero" aria-labelledby="product-title"><div><p className="product-eyebrow">Meet Sapien · an illustrative walkthrough</p><h1 id="product-title">“I’ll find out how your refund feature works.”</h1></div><div className="product-hero-action"><p>I check the sources, ask the people who know, and bring you an explanation you can verify.</p><div className="product-story-actions"><a className="product-story-button is-primary" href="#example">Follow my investigation<ArrowUpRight size={18} aria-hidden="true" /></a></div></div></section>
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
