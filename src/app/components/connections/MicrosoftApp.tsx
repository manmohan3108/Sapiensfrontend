import { microsoftIssues } from '../../core/services/microsoftSetup';
import { PublicConnectionValue } from './ConnectionGuidance';
import type { ConnectionProvider, SapiensConnection } from '../../types/connectionTypes';

export function MicrosoftApp({ setup, connection, company, onChange, busy, preset }: {
  setup: NonNullable<ConnectionProvider['browser_setup']>;
  connection?: SapiensConnection;
  company: boolean;
  onChange: (company: boolean) => void;
  busy: boolean;
  preset: string;
}) {
  const metadata = connection?.metadata;
  const permissions = setup.permissions ?? setup.fields.find(field => field.name === 'preset')?.choice_details?.[preset]?.description;
  const staged = metadata?.next_certificate as Record<string, unknown> | undefined;
  const registration = staged ?? metadata;
  const certificate = registration?.certificate;
  const reviewing = metadata?.setup_stage === 'awaiting_confirmation';
  return <div className="my-4 min-w-0 space-y-3 break-words text-sm">
    {metadata ? <p>{company ? 'Company app' : 'Sapiens app'} · {String(metadata.app_id)}</p> :
      !setup.shared ? <p className="font-medium">Company app required</p> :
      <fieldset disabled={busy} className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="mb-2 font-medium">Microsoft application</legend>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="radio" name="app_mode" value="shared" checked={!company} onChange={() => onChange(false)} />
          Use Sapiens app
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="radio" name="app_mode" value="company" checked={company} onChange={() => onChange(true)} />
          Use company app
        </label>
      </fieldset>}
    {!setup.redirect_uri.startsWith('https://') && <p role="alert">Ask your Sapiens administrator to configure the sign-in callback.</p>}
    {company && !metadata && <>
      <p className="font-medium">Register the company app</p>
      <p>In <a href="https://entra.microsoft.com/" target="_blank" rel="noopener noreferrer" className="underline">Microsoft Entra (opens in a new tab)</a>, open App registrations and register a single-tenant app. Add this URL under Authentication → Web.</p>
      <PublicConnectionValue label="Web redirect URI" value={setup.redirect_uri} help_text="" />
      <label className="block">Application (client) ID
        <input name="app_id" placeholder="Copy from the app’s Overview page" required disabled={busy} autoComplete="off" spellCheck={false}
          pattern="[0-9a-fA-F]{8}(-?[0-9a-fA-F]{4}){3}-?[0-9a-fA-F]{12}" title="Copy the Application (client) ID from Microsoft Entra."
          className="mt-1 block w-full rounded-lg border border-sp-line bg-sp-panel p-2.5 text-sp-ink" />
      </label>
    </>}
    {!busy && metadata?.setup_stage === 'consent_returned' && <p role="status">Microsoft returned from admin consent. {company && 'Confirm the certificate is uploaded. '}Sign in with the Sapien’s work account.</p>}
    {staged && <p role="status">Upload the replacement alongside the old certificate. Remove the old one in Entra after the new sign-in is confirmed.</p>}
    {staged && metadata?.setup_stage === 'awaiting_certificate' && typeof metadata.renewal_expires_at === 'string' &&
      <p role="status">You have 30 minutes after preparing the replacement to upload it and start sign-in.
        {' '}Start by <time dateTime={metadata.renewal_expires_at}>{new Date(metadata.renewal_expires_at).toLocaleString()}</time>.</p>}
    {!reviewing && typeof certificate === 'string' && <div className="space-y-2">
      {!staged && metadata?.setup_stage !== 'consent_returned' && !metadata?.authorization_confirmed && !metadata?.reconnect_id &&
        <p>Download the certificate below. In your Entra app, open Certificates &amp; secrets → Certificates → Upload certificate. Finish the upload before signing in.</p>}
      {Boolean(metadata?.reconnect_id) && metadata?.setup_stage === 'awaiting_certificate' &&
        <p>Upload the replacement certificate in Entra before signing in. Keep the old one until owner approval.</p>}
      <a className="inline-block font-medium text-sp-ink underline underline-offset-4"
        download={'sapiens-' + connection?.id + '.cer'}
        href={'data:application/pkix-cert;charset=utf-8,' + encodeURIComponent(certificate)}>Download public certificate</a>
      <p className="text-sp-muted">Certificate valid until {new Date(String(registration?.certificate_expiry)).toLocaleDateString()}</p>
      <details><summary className="cursor-pointer">SHA-256 fingerprint</summary><code className="break-all">{String(registration?.certificate_sha256)}</code></details>
    </div>}
    {(setup.permissions || reviewing) && <p aria-live="polite" className="text-sp-muted">Delegated Graph permissions · {permissions}</p>}
    {company && !metadata && <p>After you generate the certificate, you’ll upload it to this app in Entra before sign-in.</p>}
    {!busy && (!company || metadata) && !reviewing && metadata?.setup_stage !== 'consent_returned' &&
      (!metadata?.authorization_confirmed || Boolean(metadata.sign_in_issue)) &&
      <p className="text-sp-muted">{microsoftIssues[String(metadata?.sign_in_issue)]?.next ?? 'Sign in with the Sapien’s work account.'}</p>}
  </div>;
}
