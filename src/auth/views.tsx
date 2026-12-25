import type { Child } from 'hono/jsx';
import { type Language, wordsFor } from '../i18n';
import { Field } from '../ui/field';
import { Document, Logo } from '../ui/layout';

interface FrameProps {
  title: string;
  language: Language;
  children: Child;
}

const SignInFrame = ({ title, language, children }: FrameProps) => (
  <Document title={`${title} · Dayline`} language={language}>
    <main class="sunrise">
      <svg
        class="sunrise-ground"
        aria-hidden="true"
        viewBox="0 0 1600 300"
        preserveAspectRatio="xMidYMax slice"
      >
        <circle cx="800" cy="190" r="170" fill="#ffd9a8" opacity="0.3" />
        <circle cx="800" cy="190" r="110" fill="#fff1d6" />
        <path fill="#a9566a" d="M0 190H1600V300H0Z" />
        <path fill="#8a4766" d="M0 236C260 206 480 254 760 230S1290 206 1600 238V300H0Z" />
        <path fill="#1b2140" d="M0 278C320 244 620 288 900 268S1400 256 1600 278V300H0Z" />
        <path stroke="#ffffff" stroke-width="3" d="M0 190H1600" />
      </svg>
      <div class="sign-in">
        <Logo light />
        <div class="card">{children}</div>
      </div>
    </main>
  </Document>
);

interface EmailPageProps {
  language: Language;
  email?: string;
  error?: string;
}

export const EmailPage = ({ language, email = '', error }: EmailPageProps) => {
  const t = wordsFor(language).signIn;
  return (
    <SignInFrame title={t.title} language={language}>
      <form method="post" action="/sign-in" class="stack">
        <h1>{t.heading}</h1>
        <p>{t.text}</p>
        <Field
          label={t.email}
          name="email"
          type="email"
          autocomplete="email"
          value={email}
          error={error}
          required
        />
        <button type="submit" class="button">
          {t.send}
        </button>
      </form>
    </SignInFrame>
  );
};

export const CodePage = ({ language, error }: { language: Language; error?: string }) => {
  const t = wordsFor(language).signIn;
  return (
    <SignInFrame title={t.codeHeading} language={language}>
      <form method="post" action="/sign-in/code" class="stack">
        <h1>{t.codeHeading}</h1>
        <p>{t.codeText}</p>
        <Field
          label={t.code}
          name="code"
          class="code-input"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength={12}
          error={error}
          required
        />
        <button type="submit" class="button">
          {t.title}
        </button>
        <a href="/sign-in" class="quiet-link">
          {t.again}
        </a>
      </form>
    </SignInFrame>
  );
};
