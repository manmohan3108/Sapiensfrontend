import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowUpRight, Check, Clock3, FileText, MessageSquare, Users } from 'lucide-react';
import { SapiensBrandMark } from '../components/customer/SapiensBrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../contexts/AuthContext';
import '../../styles/product-story.css';

const stages = [
  {
    id: 'brief', label: 'Give the brief', time: 'Day 1', title: 'One outcome. A clear starting point.',
    summary: 'Start with the result you need, who to speak to, and what Sapien is allowed to do.',
    conversation: 'You → Sapien', quote: 'Work with Ravi to understand what is blocking onboarding. Gather the team’s input and prepare a recommendation by the end of the month.',
    evidence: 'Product brief and onboarding documents', evidenceDetail: 'The starting context, success criteria and sources to consult.',
    waiting: 'Introduction to Ravi', waitingDetail: 'Confirm the right person and the channels Sapien may use.',
    decision: 'Agree the boundaries', decisionDetail: 'May contact the named team. Ask before changing tickets, code or commitments.',
  },
  {
    id: 'people', label: 'Reach the team', time: 'Week 1', title: 'The conversation becomes a network of work.',
    summary: 'Ravi points to 20 colleagues. Some use Slack, others email or Teams. Their replies arrive at different times.',
    conversation: 'Ravi → Sapien', quote: 'Support has the customer examples. Engineering knows the technical constraints. Please collect both before we choose a solution.',
    evidence: 'Customer examples and engineering context', evidenceDetail: 'Keep each contribution tied to its person, source and date.',
    waiting: 'Replies from the wider team', waitingDetail: 'Track unanswered questions and dependencies without losing the original brief.',
    decision: 'Clarify a new request', decisionDetail: 'A colleague asks for an additional investigation. Check whether it belongs in this assignment.',
  },
  {
    id: 'understand', label: 'Build understanding', time: 'Weeks 2–3', title: 'Follow the evidence, including disagreements.',
    summary: 'Combine conversations with documents, tickets and code. Identify what is known, what conflicts, and what still needs checking.',
    conversation: 'Support + engineering → Sapien', quote: 'Customers describe a confusing setup step. Engineering reports a dependency that limits the proposed fix.',
    evidence: 'Documents, Jira tickets and repository context', evidenceDetail: 'Trace the recommendation back to what was actually read and reported.',
    waiting: 'One unresolved dependency', waitingDetail: 'Continue independent work while waiting for the person who can clarify it.',
    decision: 'Choose the scope', decisionDetail: 'Bring the trade-off to you with evidence and a recommendation, rather than assume approval.',
  },
  {
    id: 'outcome', label: 'Bring it together', time: 'End of month', title: 'A recommendation you can inspect and act on.',
    summary: 'Consolidate the findings, explain the proposed priorities and make unfinished work visible. Carry the context into the next assignment.',
    conversation: 'Sapien → You', quote: 'Here is the proposed onboarding improvement, the evidence behind it, the unresolved questions and the decisions needed to proceed.',
    evidence: 'A sourced recommendation', evidenceDetail: 'Findings, alternatives, contributors and the reasons behind the proposed next steps.',
    waiting: 'Your decision on next steps', waitingDetail: 'Distinguish a recommendation from an approved action or completed change.',
    decision: 'Continue with shared context', decisionDetail: 'Redirect the work or agree the next outcome without reconstructing the whole history.',
  },
] as const;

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
    <div className="product-section-heading"><div><p className="product-eyebrow">An illustrative month of work</p>
      <h2 id="example-title">“Start with Ravi. Bring the whole picture back.”</h2></div>
      <span className="product-example-label">Example · not live activity</span>
    </div>
    <p className="product-section-intro">Follow a sample assignment from the first introduction to the final recommendation. Choose a stage to see the conversations, evidence and decisions involved.</p>
    <div className="product-project">
      <aside className="product-project-brief"><SapiensBrandMark /><h3>Improve customer onboarding</h3>
        <p>A continuing responsibility, from the first conversation to an informed decision.</p>
        <dl><div><dt>Starting contact</dt><dd>Ravi</dd></div><div><dt>Team</dt><dd>20 contributors</dd></div><div><dt>Time horizon</dt><dd>One month</dd></div><div><dt>Authority</dt><dd>Gather information; request approval for changes</dd></div></dl>
      </aside>
      <div className="product-project-body">
        <div className="product-stage-picker" role="group" aria-label="Explore a stage of the example">{stages.map((item, index) =>
          <button key={item.id} type="button" aria-pressed={stage.id === item.id} aria-controls="product-stage-detail" onClick={() => selectStage(item.id)}>
            <span className="product-stage-number">{index + 1}</span><span>{item.label}<small>{item.time}</small></span>
          </button>)}</div>
        <div id="product-stage-detail" className="product-stage-detail" aria-live="polite" aria-atomic="true">
          <h3>{stage.title}</h3><p>{stage.summary}</p>
          <blockquote><span><MessageSquare size={16} aria-hidden="true" />{stage.conversation}</span><p>“{stage.quote}”</p></blockquote>
          <div className="product-work-rows">
            <div><FileText size={19} aria-hidden="true" /><div><h4>{stage.evidence}</h4><p>{stage.evidenceDetail}</p></div></div>
            <div><Clock3 size={19} aria-hidden="true" /><div><h4>{stage.waiting}</h4><p>{stage.waitingDetail}</p></div></div>
            <div><Users size={19} aria-hidden="true" /><div><h4>{stage.decision}</h4><p>{stage.decisionDetail}</p></div></div>
          </div>
        </div>
      </div>
    </div>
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
        <nav aria-label="Product navigation"><a href="#example">See the example</a><Link to="/research">Research</Link><Link to={user ? '/home' : '/login'}>{user ? 'Your Sapiens' : 'Sign in'}</Link><ThemeToggle /></nav>
      </header>
      <main id="product-main" tabIndex={-1}>
        <section className="product-story-hero" aria-labelledby="product-title">
          <div><p className="product-eyebrow">An AI employee for ongoing product work</p><h1 id="product-title">Give your product a teammate who stays with it.</h1>
            <p className="product-lead">People reply at different times. Information lives in different tools. Sapiens is being built to hold the context, coordinate the conversations and help carry the work forward.</p>
            <div className="product-story-actions"><a className="product-story-button is-primary" href="#example">Explore a month of work<ArrowUpRight size={18} aria-hidden="true" /></a><Link className="product-story-button" to={user ? '/home' : '/register'}>{user ? 'Open your Sapiens' : 'Get started'}</Link></div>
          </div>
          <aside className="product-responsibility" aria-label="The working relationship"><p>You set the responsibility</p><h2>Understand the product.<br />Keep the team moving.</h2><ul>
            <li><Check size={18} aria-hidden="true" />A clear outcome and agreed authority</li><li><Check size={18} aria-hidden="true" />People, conversations and connected sources</li><li><Check size={18} aria-hidden="true" />Decisions with evidence and visible open questions</li>
          </ul><p className="product-muted">Product ownership and delivery coordination, designed around one continuing teammate.</p></aside>
        </section>
        <ProjectExample />
        <section className="product-fit" aria-labelledby="product-fit-title"><div><h2 id="product-fit-title">Where this fits in your team</h2><p>Start with a bounded responsibility and review the outcome together.</p></div><dl>
          <div><dt>Product discovery</dt><dd>Bring customer feedback, team knowledge and technical context into a recommendation.</dd></div>
          <div><dt>Delivery coordination</dt><dd>Clarify dependencies, collect updates and bring blockers to the right people.</dd></div>
          <div><dt>Product understanding</dt><dd>Consult documents and repositories to answer questions with supporting sources.</dd></div>
        </dl></section>
        <section className="product-availability" aria-labelledby="availability-title"><div><p className="product-eyebrow">What you can start with</p><h2 id="availability-title">Connect the places your team already works.</h2><p>Account permissions determine what Sapien can access. An administrator may need to help with setup.</p></div>
          <div><ul className="product-tool-list"><li><strong>Slack & Gmail</strong><span>Read, send and receive messages with the required setup and permissions.</span></li><li><strong>Google Drive & GitHub</strong><span>Read supported documents and repository information; editing is not included.</span></li><li><strong>Teams, Jira & GitLab</strong><span>Existing connections provide additional communication and work context.</span></li></ul>
            <p className="product-availability-note">Long-running coordination is still being developed and validated. The example above shows the intended experience; start with a small assignment and review its actual results.</p>
          </div>
        </section>
        <section className="product-start" aria-labelledby="product-start-title">
          <h2 id="product-start-title">From a first brief to working together</h2>
          <ol>
            <li><h3>Introduce your product</h3><p>Explain the outcome, share the background and identify the people who can help.</p></li>
            <li><h3>Connect and set boundaries</h3><p>Provide the relevant accounts and state who Sapien may contact and which actions need approval.</p></li>
            <li><h3>Review the work together</h3><p>Use the workspace conversation to ask for updates, inspect sources and give the next instruction.</p></li>
          </ol>
        </section>
        <section className="product-next" aria-labelledby="product-next-title"><div><h2 id="product-next-title">Start with one outcome.</h2><p>Introduce the product, name the people, connect the relevant tools and agree what needs your approval.</p></div><Link className="product-story-button is-primary" to={user ? '/home' : '/register'}>{user ? 'Choose your Sapien' : 'Create an account'}<ArrowUpRight size={18} aria-hidden="true" /></Link></section>
      </main>
      <footer className="product-story-footer"><Link to="/">Sapiens · An AI individual shaped by experience.</Link><Link to="/research">Explore the research</Link></footer>
    </div>
  </div>;
}
