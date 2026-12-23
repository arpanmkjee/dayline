import type { Child } from 'hono/jsx';
import { Field } from '../ui/field';
import { Document, Logo } from '../ui/layout';

const SignInFrame = ({ title, children }: { title: string; children: Child }) => (
  <Document title={`${title} · Dayline`}>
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

export const EmailPage = ({ email = '', error }: { email?: string; error?: string }) => (
  <SignInFrame title="Sign in">
    <form method="post" action="/sign-in" class="stack">
      <h1>Sign in to see your projects</h1>
      <p>We email you a six-digit code. You do not need a password.</p>
      <Field
        label="Email address"
        name="email"
        type="email"
        autocomplete="email"
        value={email}
        error={error}
        required
      />
      <button type="submit" class="button">
        Email me a code
      </button>
    </form>
  </SignInFrame>
);

export const CodePage = ({ error }: { error?: string }) => (
  <SignInFrame title="Enter your code">
    <form method="post" action="/sign-in/code" class="stack">
      <h1>Enter your code</h1>
      <p>
        If your address has access, we sent a code to it. The code works once, for ten minutes, in
        this browser.
      </p>
      <Field
        label="Six-digit code"
        name="code"
        class="code-input"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength={12}
        error={error}
        required
      />
      <button type="submit" class="button">
        Sign in
      </button>
      <a href="/sign-in" class="quiet-link">
        Use another email address, or get a new code
      </a>
    </form>
  </SignInFrame>
);
