import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowUpRight, ArrowRight, BookOpen, Check, Clock3, Code2, FileText, FolderOpen, GitBranch, ListTodo, Mail, MessageSquare, Search, ShieldCheck, UserRound, Users } from 'lucide-react';
import { SapiensBrandMark } from '../components/customer/SapiensBrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../contexts/AuthContext';
import '../../styles/product-story.css';

const stages = [
  { id: 'brief', label: 'Brief', time: 'Day 1', active: 0, title: '“Work with Ravi. Understand what’s blocking onboarding.”', evidence: 'Product brief', waiting: 'Introduction to Ravi', decision: 'Agree the boundaries' },
  { id: 'people', label: 'Connect', time: 'Week 1', active: 2, title: 'One introduction. Twenty contributors. Different reply times.', evidence: 'Team conversations', waiting: 'Replies across channels', decision: 'Clarify new requests' },
  { id: 'understand', label: 'Investigate', time: 'Weeks 2–3', active: 3, title: 'Connect what people say with what the evidence shows.', evidence: 'Documents, tickets & code', waiting: 'An open dependency', decision: 'Resolve conflicting accounts' },
  { id: 'outcome', label: 'Consolidate', time: 'End of month', active: 4, title: 'A sourced recommendation. Clear decisions. Context for what’s next.', evidence: 'Findings & sources', waiting: 'Your decision', decision: 'Agree the next outcome' },
] as const;

function TeamGraphic() {
  return <div className="product-team-graphic" aria-hidden="true">
    <span className="product-ravi">R</span>
    <div>{Array.from({ length: 20 }, (_, index) => <span key={index} className={index % 4 === 0 ? 'is-waiting' : ''}><UserRound /></span>)}</div>
  </div>;
}

function WorkMap({ active }: { active: number }) {
  const nodes = [
    { label: 'You', detail: 'Set the outcome', graphic: <div className="product-person"><UserRound size={48} /></div> },
    { label: 'Sapien', detail: 'Keep the context', graphic: <div className="product-core"><span /><span /><SapiensBrandMark /></div> },
    { label: 'Ravi + team', detail: '20 people · many channels', graphic: <TeamGraphic /> },
    { label: 'Shared evidence', detail: 'Docs · tickets · code', graphic: <div className="product-source-stack"><span><Code2 /></span><span><ListTodo /></span><span><FileText /></span></div> },
    { label: 'Your next decision', detail: 'A sourced recommendation', graphic: <div className="product-report"><Check size={25} /><i /><i /><i /><span><GitBranch size={16} />Sources</span></div> },
  ];
  return <ol className="product-work-map" aria-label="Illustrative workflow">{nodes.map((node, index) =>
    <li key={node.label} className={`${index === active || index === 1 ? 'is-highlighted' : ''}${index <= active ? ' is-reached' : ''}`}>
      <div className="product-node-graphic" aria-hidden="true">{node.graphic}</div><strong>{node.label}</strong><span>{node.detail}</span>
      {index < nodes.length - 1 && <ArrowRight className="product-flow-arrow" size={18} aria-hidden="true" />}
    </li>)}</ol>;
}

function ProjectExample() {
  const [params, setParams] = useSearchParams();
  const stage = stages.find(item => item.id === params.get('stage')) ?? stages[0];
  function selectStage(id: (typeof stages)[number]['id']) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('stage', id);
      return next;
    }, { preventScrollReset: true });
  }
  return <section className="product-example" id="example" aria-labelledby="example-title">
    <div className="product-section-heading"><h2 id="example-title">One brief. A month of follow-through.</h2><span className="product-example-label">Illustrative example · not live activity</span></div>
    <div className="product-storyboard">
      <div className="product-stage-picker" role="group" aria-label="Explore the example">{stages.map((item, index) =>
        <button key={item.id} type="button" aria-pressed={stage.id === item.id} aria-controls="product-stage-detail" onClick={() => selectStage(item.id)}>
          <span className="product-stage-number">{index + 1}</span><span>{item.label}<small>{item.time}</small></span>
        </button>)}</div>
      <WorkMap active={stage.active} />
      <div id="product-stage-detail" className="product-stage-detail" aria-live="polite" aria-atomic="true">
        <h3>{stage.title}</h3>
        <dl className="product-signals">
          <div><FileText size={18} aria-hidden="true" /><dt>Evidence</dt><dd>{stage.evidence}</dd></div>
          <div><Clock3 size={18} aria-hidden="true" /><dt>Waiting on</dt><dd>{stage.waiting}</dd></div>
          <div><ShieldCheck size={18} aria-hidden="true" /><dt>Decision</dt><dd>{stage.decision}</dd></div>
        </dl>
      </div>
    </div>
    <p className="product-example-note">The intended experience. Long-running coordination is still being developed and validated.</p>
  </section>;
}

export function ProductPage() {
  const { user } = useAuth();
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'An AI employee for your product | Sapiens';
    return () => { document.title = previousTitle; };
  }, []);
  return <div className="product-surface science-product-theme product-story">
    <a className="product-skip" href="#product-main">Skip to content</a>
    <div className="product-story-wrap">
      <header className="product-story-nav"><Link className="product-wordmark" to="/"><SapiensBrandMark /><span>Sapiens</span></Link>
        <nav aria-label="Product navigation"><a href="#example">See it in action</a><Link to="/research">Research</Link><Link to={user ? '/home' : '/login'}>{user ? 'Your Sapiens' : 'Sign in'}</Link><ThemeToggle /></nav>
      </header>
      <main id="product-main" tabIndex={-1}>
        <section className="product-story-hero" aria-labelledby="product-title">
          <div><p className="product-eyebrow">Your AI employee</p><h1 id="product-title">One teammate.<br />The whole picture.</h1></div>
          <div className="product-hero-action"><p>Built for product understanding, team coordination and work that continues beyond one conversation.</p>
            <div className="product-story-actions"><a className="product-story-button is-primary" href="#example">Explore the example<ArrowUpRight size={18} aria-hidden="true" /></a><Link className="product-story-button" to={user ? '/home' : '/register'}>{user ? 'Your Sapiens' : 'Get started'}</Link></div>
          </div>
        </section>
        <ProjectExample />
        <section className="product-use-cases" aria-labelledby="use-cases-title"><h2 id="use-cases-title" className="sr-only">Where Sapiens fits</h2>
          <div><Search size={30} aria-hidden="true" /><h3>Understand the product</h3><p>Feedback → evidence → priorities</p></div>
          <div><Users size={30} aria-hidden="true" /><h3>Coordinate the team</h3><p>People → dependencies → decisions</p></div>
          <div><BookOpen size={30} aria-hidden="true" /><h3>Carry context forward</h3><p>Conversations → sources → next steps</p></div>
        </section>
        <section className="product-tools" aria-labelledby="tools-title"><h2 id="tools-title">Where your team already works</h2>
          <ul>{[{ name: 'Slack', Icon: MessageSquare }, { name: 'Gmail', Icon: Mail }, { name: 'Teams', Icon: Users }, { name: 'Drive', Icon: FolderOpen }, { name: 'Jira', Icon: ListTodo }, { name: 'GitHub', Icon: Code2 }, { name: 'GitLab', Icon: GitBranch }].map(({ name, Icon }) => <li key={name}><Icon size={25} aria-hidden="true" /><span>{name}</span></li>)}</ul>
          <p>Access depends on account permissions and setup. Drive and GitHub are read-only.</p>
        </section>
        <section className="product-next" aria-labelledby="product-next-title"><div><h2 id="product-next-title">Start with one outcome.</h2><p>Brief your Sapien. Connect your tools. Agree the boundaries.</p></div><Link className="product-story-button is-primary" to={user ? '/home' : '/register'}>{user ? 'Choose your Sapien' : 'Create an account'}<ArrowUpRight size={18} aria-hidden="true" /></Link></section>
      </main>
      <footer className="product-story-footer"><Link to="/">Sapiens · An AI individual shaped by experience.</Link><Link to="/research">Explore the research</Link></footer>
    </div>
  </div>;
}
