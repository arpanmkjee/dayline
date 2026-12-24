import type { Child } from 'hono/jsx';
import type { Viewer } from '../env';
import { NOTICES, type NoticeKey } from './notices';

/** The home of Dayline itself, for people who want a page like this too. */
export const REPOSITORY = 'https://github.com/arpanmkjee/dayline';

interface DocumentProps {
  /** The complete title of the browser tab. */
  title: string;
  /** For public pages, in place of the line that keeps a page out of search results. */
  head?: Child;
  children: Child;
}

export const Document = ({ title, head, children }: DocumentProps) => (
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{title}</title>
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      <link rel="stylesheet" href="/styles.css" />
      {head ?? <meta name="robots" content="noindex" />}
    </head>
    <body>{children}</body>
  </html>
);

export const Logo = ({ light = false, href = '/' }: { light?: boolean; href?: string }) => (
  <a href={href} class={light ? 'logo logo-light' : 'logo'}>
    Dayline<span aria-hidden="true">.</span>
  </a>
);

interface PageProps {
  title: string;
  viewer: Viewer;
  agencyName: string;
  current: 'projects' | 'customers' | 'team';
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
    <Document title={`${title} · Dayline`}>
      <a href="#main" class="skip-link">
        Skip to content
      </a>
      <header class="top">
        <div class="wrap top-row">
          <div class="top-group">
            <Logo href="/projects" />
            <nav aria-label="Main">
              {link('projects', 'Projects')}
              {viewer.role === 'agency' && viewer.isOwner && (
                <>
                  {link('customers', 'Customers')}
                  {link('team', 'Team')}
                </>
              )}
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

interface VisitorPageProps {
  title: string;
  /** What stands at the end of the top row. */
  end: Child;
  children: Child;
}

/** The frame around a project page for someone who is not signed in. */
export const VisitorPage = ({ title, end, children }: VisitorPageProps) => (
  <Document title={`${title} · Dayline`}>
    <a href="#main" class="skip-link">
      Skip to content
    </a>
    <header class="top">
      <div class="wrap top-row">
        <Logo />
        {end}
      </div>
    </header>
    <main id="main" class="wrap page">
      {children}
    </main>
  </Document>
);

export const MessagePage = ({
  title,
  text,
  link = true,
}: {
  title: string;
  text: string;
  link?: boolean;
}) => (
  <Document title={`${title} · Dayline`}>
    <main class="wrap page message">
      <Logo />
      <h1>{title}</h1>
      <p>{text}</p>
      {link && <a href="/projects">Go to your projects</a>}
    </main>
  </Document>
);
