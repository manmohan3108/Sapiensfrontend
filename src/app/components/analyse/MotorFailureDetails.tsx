import type { MotorFailure, MotorStatus } from '../../core/services/motorService';
import { DiagnosticDisclosure } from './DiagnosticPrimitives';

export function MotorFailureDetails({ failure, status }: { failure?: MotorFailure | null; status: MotorStatus }) {
  if (!failure) {
    return status === 'error' || status === 'uncertain'
      ? <p className="motor-help">Structured failure diagnostics were not recorded for this attempt. See the saved tool response below.</p>
      : null;
  }
  const retryAdvice = status === 'uncertain' || failure.failure_category === 'execution_uncertain'
    ? 'Completion is uncertain. Check what actually happened before retrying.'
    : failure.retryable === true
      ? 'Reported as retryable; this does not authorize repeating an action.'
      : failure.retryable === false
        ? 'Do not repeat this attempt unchanged.'
        : 'Retryability was not recorded. Inspect the result before deciding.';
  return <section aria-label="Failure explanation">
    <h3>Failure explanation</h3>
    <p>{failure.user_message}</p>
    <p className="motor-help">Suggested wording for Awareness, not a record of what was sent in chat.</p>
    <DiagnosticDisclosure title="Failure diagnostics">
      <dl className="motor-summary-facts">
        <div><dt>Error code</dt><dd translate="no">{failure.error_code || 'Not recorded'}</dd></div>
        <div><dt>Failure category</dt><dd translate="no">{failure.failure_category || 'Not recorded'}</dd></div>
        <div><dt>Diagnostic ID</dt><dd translate="no">{failure.diagnostic_id || 'Not recorded'}</dd></div>
        <div><dt>Retry guidance</dt><dd>{retryAdvice}</dd></div>
      </dl>
      <p className="motor-help">Use the diagnostic ID to correlate backend logs and retained Motor results. Original result storage may be unavailable; the saved response below is a bounded preview. This view does not retry the action or send an admin alert.</p>
    </DiagnosticDisclosure>
  </section>;
}