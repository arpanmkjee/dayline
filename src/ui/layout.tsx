import type { Child } from 'hono/jsx';
import type { Viewer } from '../env';
import { directionOf, type Language, LanguageContext, useWords, wordsFor } from '../i18n';
import { joinNames } from './names';
import { type NoticeKey, noticeText } from './notices';

/** The home of Dayline itself, for people who want a page like this too. */
export const REPOSITORY = 'https://github.com/arpanmkjee/dayline';

interface DocumentProps {
  /** The complete title of the browser tab. */
  title: string;
  language?: Language;
  /** For public pages, in place of the line that keeps a page out of search results. */
  head?: Child;
  children: Child;
}

export const Document = ({ title, language = 'en', head, children }: DocumentProps) => (
  <LanguageContext.Provider value={language}>
    <html lang={language} dir={directionOf(language)}>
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
  </LanguageContext.Provider>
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
  current: 'projects' | 'customers' | 'team' | 'home' | 'settings';
  notice?: NoticeKey;
  children: Child;
}

/** The frame around every page that a signed-in person sees. */
export const Page = ({ title, viewer, agencyName, current, notice, children }: PageProps) => {
  const t = wordsFor(viewer.language);
  const link = (key: PageProps['current'], label: string) => (
    <a href={`/${key}`} class="tab" aria-current={current === key ? 'page' : undefined}>
      {label}
    </a>
  );
  return (
    <Document title={`${title} · Dayline`} language={viewer.language}>
      <a href="#main" class="skip-link">
        {t.frame.skip}
      </a>
      <header class="top">
        <div class="wrap top-row">
          <div class="top-group">
            <Logo href="/projects" />
            <nav aria-label={t.frame.main}>
              {link('projects', t.frame.projects)}
              {viewer.role === 'customer' && link('settings', t.frame.settings)}
              {viewer.role === 'agency' && viewer.isOwner && (
                <>
                  {link('customers', 'Customers')}
                  {link('team', 'Team')}
                  {link('home', 'Home page')}
                </>
              )}
            </nav>
          </div>
          <form
            method="post"
            action="/sign-out"
            class={viewer.role === 'customer' ? 'top-group top-person' : 'top-group'}
          >
            <span>
              <bdi>{viewer.name}</bdi>
              {t.comma}
              {viewer.role === 'agency' ? agencyName : joinNames(viewer.companies, t)}
            </span>
            <button type="submit" class="link-button">
              {t.frame.signOut}
            </button>
          </form>
        </div>
      </header>
      <main id="main" class="wrap page">
        {notice && (
          <p role="status" class="notice">
            {noticeText(notice, t)}
          </p>
        )}
        {children}
      </main>
    </Document>
  );
};

interface VisitorPageProps {
  title: string;
  language?: Language;
  /** Where the logo leads. */
  home?: string;
  /** What stands at the end of the top row. */
  end: Child;
  children: Child;
}

const SkipLink = () => (
  <a href="#main" class="skip-link">
    {useWords().frame.skip}
  </a>
);

/** The frame around a project page for someone who is not signed in. */
export const VisitorPage = ({ title, language, home, end, children }: VisitorPageProps) => (
  <Document title={`${title} · Dayline`} language={language}>
    <SkipLink />
    <header class="top">
      <div class="wrap top-row">
        <Logo href={home} />
        {end}
      </div>
    </header>
    <main id="main" class="wrap page">
      {children}
    </main>
  </Document>
);

interface MessageProps {
  title: string;
  text: string;
  language?: Language;
  link?: boolean;
}

export const MessagePage = ({ title, text, language, link = true }: MessageProps) => (
  <Document title={`${title} · Dayline`} language={language}>
    <main class="wrap page message">
      <Logo />
      <h1>{title}</h1>
      <p>{text}</p>
      {link && <a href="/projects">{wordsFor(language).frame.toProjects}</a>}
    </main>
  </Document>
);
