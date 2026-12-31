import { memo } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { DocumentDownloadLink } from './DocumentDownloadLink';
import { documentLinkTarget } from './documentLinks';
import '../../../styles/formatted-text.css';

/** Only explicit web URLs can navigate; HTML and embedded remote images never execute/load. */
export function safeMessageUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? url.href : undefined;
  } catch { return undefined; }
}

function messageLink(preview: boolean): NonNullable<Components['a']> {
  return ({ href, children }) => {
    const document = href ? documentLinkTarget(href) : undefined;
    if (document) return <DocumentDownloadLink key={href} {...document} preview={preview ? 'inline' : false}>{children}</DocumentDownloadLink>;
    return href
      ? <a href={href} target="_blank" rel="noopener noreferrer" title="Open link in a new tab">{children}<span className="sr-only"> (opens in a new tab)</span></a>
      : <span>{children}</span>;
  };
}

const components: Components = {
  a: messageLink(false),
  img: ({ src, alt }) => src
    ? <a href={src} target="_blank" rel="noopener noreferrer">{alt || 'View image'}<span className="sr-only"> (opens in a new tab)</span></a>
    : <span>{alt || 'Image'}</span>,
  pre: ({ children }) => <pre tabIndex={0} aria-label="Code block">{children}</pre>,
  table: ({ children }) => <div className="formatted-text-table" role="region" aria-label="Message table" tabIndex={0}><table>{children}</table></div>,
  input: ({ checked }) => <input type="checkbox" disabled checked={Boolean(checked)} aria-label={checked ? 'Completed task' : 'Incomplete task'} />,
};
const companionComponents: Components = { ...components, a: messageLink(true) };
const plugins = [remarkGfm];

/** Preserve original text; document links download only after an explicit click. */
export const FormattedText = memo(function FormattedText({ text, className = '', previewFiles = false }: { text: string; className?: string; previewFiles?: boolean }) {
  return <div className={`formatted-text ${className}`}>
    <Markdown remarkPlugins={plugins} components={previewFiles ? companionComponents : components}
      urlTransform={(value, key) => key === 'href' && documentLinkTarget(value) ? value : safeMessageUrl(value)}>{text}</Markdown>
  </div>;
});
