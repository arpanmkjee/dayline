import type { Child } from 'hono/jsx';
import type { Viewer } from '../env';
import { NOTICES, type NoticeKey } from './notices';

export const Document = ({ title, children }: { title: string; children: Child }) => (
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="robots" content="noindex" />
      <title>{title} · Dayline</title>
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      <link rel="stylesheet" href="/styles.css" />
    </head>
    <body>{children}</body>
  </html>
);

export const Logo = ({ light = false }: { light?: boolean }) => (
  <a href="/" class={light ? 'logo logo-light' : 'logo'}>
    Dayline<span aria-hidden="true">.</span>
  </a>
);

interface PageProps {
  title: string;
  viewer: Viewer;
  agencyName: string;
  current: 'projects' | 'customers';
  notice?: NoticeKey;
  children: Child;
}

/** The frame around every page that a signed-in person sees. */
export const Page = ({ title, viewer, agencyName, current, notice, children }: PageProps) => {
  const link = (key: PageProps['current'], label: string) => (
    <a href={`/${key}`} class="tab" aria-current={current === key ? 'page' : undefined}>
      {label}
    </a>
  );
  return (
    <Document title={title}>
      <a href="#main" class="skip-link">
        Skip to content
      </a>
      <header class="top">
        <div class="wrap top-row">
          <div class="top-group">
            <Logo />
            <nav aria-label="Main">
              {link('projects', 'Projects')}
              {viewer.role === 'agency' && link('customers', 'Customers')}
            </nav>
          </div>
          <form method="post" action="/sign-out" class="top-group">
            <span>
              {viewer.name},{' '}
              {viewer.role === 'agency' ? agencyName : viewer.companies.join(' and ')}
            </span>
            <button type="submit" class="link-button">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main id="main" class="wrap page">
        {notice && (
          <p role="status" class="notice">
            {NOTICES[notice]}
          </p>
        )}
        {children}
      </main>
    </Document>
  );
};

export const MessagePage = ({ title, text }: { title: string; text: string }) => (
  <Document title={title}>
    <main class="wrap page message">
      <Logo />
      <h1>{title}</h1>
      <p>{text}</p>
      <a href="/projects">Go to your projects</a>
    </main>
  </Document>
);
