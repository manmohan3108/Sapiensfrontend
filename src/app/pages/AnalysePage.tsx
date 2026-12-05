import { lazyView } from '../components/navigation/lazyView';
import { usePresentation } from '../contexts/PresentationContext';
import { AnalyseIntroduction } from '../components/analyse/AnalyseIntroduction';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Clock3 } from 'lucide-react';
import { useSapiensStore } from '../core/state/sapiensStore';
import { useOrchestratorStatus } from '../hooks/useOrchestratorStatus';
import { useAuth } from '../contexts/AuthContext';
import { sapiensDirectoryPath } from '../core/auth/navigation';

import { AnalyseShell, ANALYSE_NAV, ANALYSE_DEVELOPMENT_DESCRIPTIONS } from '../components/analyse/AnalyseShell';
import type { AnalyseSection } from '../components/analyse/AnalyseShell';
import { AnalyseOverview } from '../components/analyse/AnalyseOverview';

const WorkingMemoryAnalysis = lazyView(() => import('../components/analyse/WorkingMemoryAnalysis').then(module => ({ default: module.WorkingMemoryAnalysis })));
const AnalyseGoals = lazyView(() => import('../components/analyse/AnalyseGoals').then(module => ({ default: module.AnalyseGoals })));
const DebugPanel = lazyView(() => import('../components/workspace/DebugPanel').then(module => ({ default: module.DebugPanel })));
const MemoryTimeline = lazyView(() => import('../components/workspace/MemoryTimeline').then(module => ({ default: module.MemoryTimeline })));
const LlmUsageDialog = lazyView(() => import('../components/workspace/LlmUsageDialog').then(module => ({ default: module.LlmUsageDialog })));
const EngramPage = lazyView(() => import('./EngramPage').then(module => ({ default: module.EngramPage })));
const EngineBusPage = lazyView(() => import('./EngineBusPage').then(module => ({ default: module.EngineBusPage })));
const AwarenessAnalysis = lazyView(() => import('../components/analyse/AwarenessDiagnostics').then(module => ({ default: module.AwarenessDiagnostics })));
const FeedbackInspection = lazyView(() => import('../components/analyse/FeedbackInspection').then(module => ({ default: module.FeedbackInspection })));
const MotorInspection = lazyView(() => import('../components/analyse/MotorInspection').then(module => ({ default: module.MotorInspection })));
const ToolLearningInspection = lazyView(() => import('../components/analyse/ToolLearningInspection').then(module => ({ default: module.ToolLearningInspection })));
const EngineJobsInspection = lazyView(() => import('../components/analyse/EngineJobsInspection').then(module => ({ default: module.EngineJobsInspection })));
const QuestioningInspection = lazyView(() => import('../components/analyse/QuestioningInspection').then(module => ({ default: module.QuestioningInspection })));
const CuriosityInspection = lazyView(() => import('../components/analyse/CuriosityInspection').then(module => ({ default: module.CuriosityInspection })));

const panel = 'rounded-xl border border-white/[.07] bg-white/[.025]';
export function AnalysePage() {
  const { adminView } = usePresentation();
  const analyseBase = adminView ? '/admin/analyse' : '/analyse';
  const { user } = useAuth();
  const [scopeParams] = useSearchParams();
  const navigate = useNavigate();
  const { section: rawSection } = useParams();
  const currentSapiens = useSapiensStore(s => s.currentSapiens);
  const setTimeline = useSapiensStore(s => s.setShowMemoryTimeline);
  const showTimeline = useSapiensStore(s => s.showMemoryTimeline);
  const [usageOpen, setUsageOpen] = useState(false);
  useOrchestratorStatus();
  const section = (ANALYSE_NAV.some(n => n.id === rawSection) ? rawSection : 'overview') as AnalyseSection;
  const developmentDescription = Object.entries(ANALYSE_DEVELOPMENT_DESCRIPTIONS).find(([id]) => id === section)?.[1];
  useEffect(() => { if (!currentSapiens) navigate(sapiensDirectoryPath(adminView ? 'admin' : 'customer')); }, [currentSapiens, navigate, adminView]);
  useEffect(() => { if (section === 'usage') setUsageOpen(true); }, [section]);
  if (!currentSapiens) return null;
  const hrefFor = (id: AnalyseSection, params?: Record<string, string>) => {
    if (id === 'simulation') {
      const returnTo = (section === 'overview' ? analyseBase : analyseBase + '/' + section) + (scopeParams.size ? '?' + scopeParams : '');
      return '/admin/simulations?sapienId=' + encodeURIComponent(currentSapiens.id) + '&sapienName=' + encodeURIComponent(currentSapiens.name) + '&returnTo=' + encodeURIComponent(returnTo);
    }
    const query = params ? '?' + new URLSearchParams(params) : '';
    return (id === 'overview' ? analyseBase : analyseBase + '/' + id) + query;
  };
  const go = (id: AnalyseSection, params?: Record<string, string>) => {
    if (id === 'usage') { setUsageOpen(true); return; }
    navigate(hrefFor(id, params));
  };
  return <AnalyseShell section={section} name={currentSapiens.name} sapienId={currentSapiens.id} go={go}>
    {section !== 'engram' && section !== 'engine-bus' && section !== 'simulation' && section !== 'usage' && <AnalyseIntroduction key={section} section={section} />}
    {section === 'overview' && <AnalyseOverview go={go} hrefFor={hrefFor} />}
    {section === 'awareness' && <AwarenessAnalysis sapienId={currentSapiens.id} />}
    {section === 'working-memory' && <WorkingMemoryAnalysis key={currentSapiens.id} sapienId={Number(currentSapiens.id)} openEngram={() => go('engram')} />}
    {section === 'goals' && <AnalyseGoals key={currentSapiens.id} sapienId={Number(currentSapiens.id)} />}
    {section === 'engram' && <EngramPage embedded />}
    {section === 'engine-bus' && <EngineBusPage embedded />}
    {developmentDescription && <section className="analyse-development" aria-labelledby="development-heading">
      <span className="analyse-development-status">Under development</span>
      <h2 id="development-heading">Analysis is not available yet</h2>
      <p>This capability is currently being implemented and validated, and will be available soon.</p>
      <p className="analyse-development-note">This notice does not indicate whether the engine has recorded activity for this Sapien.</p>
    </section>}
    {section === 'motor' && <MotorInspection sapienId={currentSapiens.id} />}
    {section === 'engine-jobs' && <EngineJobsInspection sapienId={currentSapiens.id} />}
    {section === 'questioning' && <QuestioningInspection sapienId={currentSapiens.id} />}
    {section === 'curiosity' && <CuriosityInspection sapienId={currentSapiens.id} />}
    {section === 'tool-learning' && <ToolLearningInspection key={currentSapiens.id} sapienId={currentSapiens.id} />}
    {section === 'feedback' && <FeedbackInspection key={currentSapiens.id} sapienId={currentSapiens.id} />}
    {section === 'timeline' && <div className={panel + ' analyse-timeline-entry'}><Clock3 className="h-5 w-5 text-white/65" /><div><h2>Cognitive timeline</h2><p>Inspect conversation and memory events chronologically.</p></div><button onClick={() => setTimeline(true)} className="analyse-button">Open detailed timeline</button></div>}
    {section === 'debug' && <div className={panel + ' analyse-debug-page'}><DebugPanel onClose={() => go('overview')} /></div>}
    {showTimeline && <MemoryTimeline />}
    {usageOpen && <LlmUsageDialog compactDetails open={usageOpen} onOpenChange={open => { setUsageOpen(open); if (!open && section === 'usage') go('overview'); }} sapienId={currentSapiens.id} sapienName={currentSapiens.name} />}
  </AnalyseShell>;
}
