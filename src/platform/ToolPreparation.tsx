import type { WorkItem } from './workAccess';

type Guide = {
  benefit: string;
  role: string;
  connect: (name: string) => string;
  verify?: string;
  steps: string[];
  admin: string;
  docs?: string;
};

const googleUser = 'In Google Admin, open Directory → Users → Add new user, or assign an existing dedicated user. Use its primary email.';
const googleApproval = 'If Google blocks the connection, ask your Workspace admin to review the app and requested permissions under Security → Access and data control → API controls.';

export const guides: Record<string, Guide> = {
  m365: {
    benefit: 'Follow chats and mail', role: 'Microsoft 365 admin',
    connect: name => `IT creates or assigns a separate Microsoft 365 account for ${name}. A Microsoft admin grants company consent if needed. Then sign in as ${name}.`,
    steps: [],
    admin: 'For a company app, you need permission to register an app and upload a certificate in Entra. The next screen provides the redirect URI and lets you generate the public certificate.',
    docs: 'https://learn.microsoft.com/en-us/microsoft-365/admin/add-users/add-users',
  },
  jira: {
    benefit: 'Track issues and progress', role: 'Atlassian and Jira project admins',
    connect: name => `Invite a separate Atlassian account for ${name} to the approved Jira projects. Sign in with that account.`,
    steps: [
      'In Atlassian Administration, invite the Sapien’s separate work email under Users and grant Jira access. Accept the invitation with that account.',
      'Have a project admin grant access to the required projects. Open an issue as that user and copy its key, for example PAY-42.',
      'Enter the site address, such as https://team.atlassian.net. Sign in to Atlassian and select that same site.',
    ],
    admin: 'Use Jira Cloud. If the app is blocked, ask the Atlassian admin to allow it for this site. An API token or password cannot replace browser sign-in.',
    docs: 'https://support.atlassian.com/user-management/docs/invite-a-user/',
  },
  gmail: {
    benefit: 'Read or send email', role: 'Google Workspace admin',
    connect: name => `Use the Google account IT assigned to ${name}. Check that Gmail opens ${name}’s inbox before connecting.`,
    steps: [
      googleUser,
      'Enable Gmail for this user and confirm the inbox opens. A forwarding alias alone cannot sign in.',
      'Choose that address in Google. Review mailbox access and any requested sending permission. Verification checks the inbox.',
    ],
    admin: googleApproval,
    docs: 'https://knowledge.workspace.google.com/admin/users/add-an-account-for-a-new-user',
  },
  gdrive: {
    benefit: 'Read shared documents', role: 'Google Workspace admin and file owner',
    connect: name => `Share approved files with ${name}’s Google account. Select that account when Google asks you to sign in.`,
    steps: [
      googleUser,
      'Enable Drive. Open a Doc, Sheet, Slides presentation or text file and share it with that address as Viewer.',
      'Confirm the user can open the file. Copy the file link or ID for the read check. A folder link won’t work.',
    ],
    admin: googleApproval,
    docs: 'https://support.google.com/drive/answer/2494822',
  },
  slack: {
    benefit: 'Follow channel conversations', role: 'Workspace app installer',
    connect: name => `Sign in with a Slack account that can install apps. ${name} uses the installed bot.`,
    verify: 'Confirm the workspace and bot. In Slack, open the channel name → Agents & apps and add the installed app before checking history.',
    steps: [
      'Choose a workspace where you can install apps. Each bot installation belongs to one Sapien.',
      'Open the channel in a browser. In app.slack.com/client/T…/C…, the T… part is the workspace ID and C… is the channel ID.',
      'Choose Add to Slack and approve the app. In the channel, click its name → Agents & apps and add the installed app.',
    ],
    admin: 'If installation needs approval, request it from your workspace admin. For incoming messages, the Sapiens admin must configure Slack Events and the owner must enable receiving.',
    docs: 'https://slack.com/help/articles/202035138-Add-apps-to-your-Slack-workspace',
  },
  github: {
    benefit: 'Read code and issues', role: 'Repository or organization owner',
    connect: name => `The repository or organization owner installs the GitHub App and signs in to verify it. ${name} uses the app.`,
    verify: 'Check the repository and file. The Sapien uses the GitHub App installation.',
    steps: [
      'Ask the personal repository owner or GitHub organization owner to complete this checklist. The Sapien uses the app’s installation.',
      'On the next screen, enter the repository and select Find GitHub App. Install it for that repository or check the existing installation.',
      'Enter owner/repository and a text file path on the default branch. Sign in as the owner to verify the installation and check the file.',
    ],
    admin: 'For a company app, the Sapiens admin must configure it for the repository owner. Ask the organization owner for its installation link.',
    docs: 'https://docs.github.com/en/apps/using-github-apps/installing-a-github-app-from-a-third-party',
  },
  gitlab: {
    benefit: 'Read repositories', role: 'GitLab admin and project maintainer',
    connect: name => `IT assigns ${name} a separate GitLab user with access only to approved projects. Sign in as that user. Switch accounts if GitLab shows your own login.`,
    verify: 'Confirm the GitLab username. The sample file does not limit access to that project.',
    steps: [
      'Confirm your Sapiens admin has enabled the exact GitLab site URL and your GitLab admin has enabled MCP. Ask IT for a separate company email. If your company uses single sign-on, assign GitLab to that identity.',
      'A project maintainer opens Manage → Members → Invite members in each approved project. Enter the username or email and choose Reporter for repository access.',
      'Accept any invitation as the dedicated user. Open a file and keep its project ID, branch and file path handy.',
    ],
    admin: 'Enable the GitLab MCP server for the top-level group on GitLab.com or the instance on self-managed GitLab. The Sapiens admin configures the OAuth app for the exact site URL with the mcp scope.',
    docs: 'https://docs.gitlab.com/user/model_context_protocol/mcp_server/',
  },
  ssh: {
    benefit: 'Run server commands', role: 'Server and Sapiens admins',
    connect: name => `Use the restricted Linux username the server admin assigned to ${name}. The admin installs the public key for that user.`,
    steps: [
      'Ask the server admin for a restricted Linux username, hostname and SSH port. The Sapiens admin must approve that combination for this Sapien.',
      'Generate the key here. Have the server admin install only the public key in the user’s authorized_keys file. Sapiens keeps the private key encrypted.',
      'Get the server’s SHA256 host fingerprint from the admin through a trusted channel. Enter that fingerprint to verify the server.',
    ],
    admin: 'Allow SSH from the Sapiens backend. The host fingerprint identifies the server and is different from the login key you generate. No password or private key upload is needed.',
  },
  work_browser: {
    benefit: 'Read approved web pages', role: 'Website and Sapiens admins',
    connect: name => `In the secure browser, sign in with the website account approved for ${name}. Check the account ID before saving.`,
    steps: [
      'Ask the website admin for a dedicated login. Send the site URL, expected account ID and allowed page list to the Sapiens admin for approval. Never send passwords.',
      'Once the Sapiens admin configures the site, choose it and open the secure browser. Sign in on the website and finish any login challenge there.',
      'Return to this tab to save the browser session and check an approved page. You don’t need to copy cookies or tokens.',
    ],
    admin: 'The Sapiens admin configures the website, expected account and allowed pages. If the site is missing or the login does not match, check those settings first.',
  },
};

export function AccountHelp({ name, provider }: { name: string; provider: string }) {
  const guide = guides[provider];
  if (!guide) return null;
  return <details className="my-2 text-sm">
    <summary className="cursor-pointer font-medium">Which account do I use?</summary>
    <p className="mt-1">{guide.connect(name)}</p>
  </details>;
}

function microsoftGuide(item: WorkItem): Guide {
  const teams = item.profile !== 'mail';
  const mailbox = ['mail', 'work', 'work-send'].includes(item.profile);
  return {
    ...guides.m365,
    steps: [
      'In the Microsoft 365 admin center, open Users → Active users → Add a user. Assign the licenses needed for ' +
        (mailbox && teams ? 'Teams and Exchange Online.' : mailbox ? 'Exchange Online.' : 'Teams.'),
      ...(teams ? ['Add the user to the required Teams chat. Copy a link from a chat message for the read check. Channel links won’t work.'] : []),
      ...(mailbox ? ['Confirm this user can open its Outlook mailbox. Verification checks mail access.'] : []),
      'Copy the Directory (tenant) ID from Microsoft Entra. Use a directory admin for organization consent and the Sapien’s account for sign-in.',
    ],
    admin: (item.form?.browser_setup?.shared ? 'Use the Sapiens app or register your own. ' : 'A company app is required. ') + guides.m365.admin,
  };
}

export function ToolPreparation({ item }: { item: WorkItem }) {
  const guide = item.provider === 'm365' ? microsoftGuide(item) : guides[item.provider];
  if (!guide) return item.form?.description ? <p>{item.form.description}</p> : null;
  return <details open={!item.connection} className="my-3 space-y-3 text-sm">
    <summary className="cursor-pointer font-medium">{item.reconnect ? 'Review original setup requirements' : 'What you need before connecting ' + item.label}</summary>
    <ol className="list-decimal space-y-2 pl-5 marker:font-semibold">
      {guide.steps.map(step => <li key={step}>{step}</li>)}
    </ol>
    {item.form?.capabilities?.browser_authorization &&
      <p className="text-sp-muted">Sign in on the provider’s site. Sapiens saves the token automatically. No token to create or paste.</p>}
    {item.provider === 'gitlab' && <details>
      <summary className="cursor-pointer font-medium">How do I create a GitLab user?</summary>
      <p>On GitLab.com, an email invitation can start registration if your organization allows it.
        On self-managed GitLab, an administrator can use Admin → Instance overview → Users → New user.</p>
      <p>GitLab service accounts can’t sign in through a browser. If IT only permits those accounts, this connection method won’t work.</p>
      <a className="setup-link" href="https://docs.gitlab.com/user/project/members/" target="_blank" rel="noopener noreferrer">GitLab project invitation guide (new tab)</a>
    </details>}
    <details>
      <summary className="cursor-pointer font-medium">Administrator settings and help</summary>
      <p>{guide.admin}</p>
      {guide.docs && <a className="setup-link" href={guide.docs} target="_blank" rel="noopener noreferrer">{item.label} setup guide (new tab)</a>}
    </details>
  </details>;
}
