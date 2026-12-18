import { Link } from 'react-router';
export function Introduction() {
  return <><h2>Introduce your AI teammate</h2><p>Use this experience to understand a product and coordinate ongoing work. After setup, give your Sapien one concrete task in its workspace.</p><p>Choosing this experience does not grant access or start a task.</p></>;
}
export function Tools() {
  return <><h2>Connect the tools your team uses</h2><p>Start with the documents, code or communication service needed for your first task. Your company may need an administrator to approve access.</p><Link to="/integrations">Choose tools</Link><p>You can return to this setup through Experience in the navigation. You may continue while approval is pending.</p></>;
}
export function Review() {
  return <><h2>Start with one product question</h2><p>For example: “Explain how refunds work, including exceptions and who approves them.” Send it yourself in the workspace when ready.</p><p>Setup completion does not verify tool access or incoming replies. Review those separately in Connections.</p></>;
}
