import type { Child } from 'hono/jsx';
import { FEATURE_STATUSES } from '../plan/repository';
import { describePosition, formatDate } from '../projects/days';
import { ProjectDetail } from '../projects/views';
import { Document, Logo } from '../ui/layout';
import type { sampleProject } from './sample';

const REPOSITORY = 'https://github.com/arpanmkjee/dayline';
const TITLE = 'Dayline: open source client portal for freelancers';
const DESCRIPTION =
  'Give each client one page that shows where the project stands, what comes next and what you agreed. Open source, for freelancers and small agencies.';

type Sample = ReturnType<typeof sampleProject>;

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** The sun on the line of days: eight days are done, and six are to come. */
const Sunrise = () => {
  const x = (day: number) => 50 + (day * 1500) / 14;
  return (
    <svg
      class="hero-art"
      aria-hidden="true"
      viewBox="0 0 1600 420"
      preserveAspectRatio="xMidYMax slice"
    >
      <circle cx={x(8)} cy="300" r="190" fill="#ffd9a8" opacity="0.22" />
      <circle cx={x(8)} cy="300" r="125" fill="#ffd9a8" opacity="0.4" />
      <circle cx={x(8)} cy="300" r="72" fill="#fff1d6" />
      <path fill="#a9566a" d="M0 300H1600V420H0Z" />
      <path fill="#8a4766" d="M0 352C260 318 480 372 760 346S1290 320 1600 356V420H0Z" />
      <path fill="#1b2140" d="M0 398C320 360 620 408 900 386S1400 372 1600 396V420H0Z" />
      <path stroke="#fff" stroke-width="3" d="M0 300H1600" />
      {range(0, 7).map((day) => (
        <circle cx={x(day)} cy="300" r="7" fill="#fff" />
      ))}
      {range(9, 14).map((day) => (
        <circle cx={x(day)} cy="300" r="6" fill="#f6a27c" stroke="#fff" stroke-width="3" />
      ))}
    </svg>
  );
};

/** A drawing of the sample's line, with short names that fit on it. */
const PreviewLine = () => {
  const x = (day: number) => 20 + (day - 1) * 48;
  return (
    <div class="preview-line">
      <svg
        role="img"
        aria-label="Line of days: day 14 of 21 is today. The scope was agreed on day 1, the first demo was on day 7, the checkout test is on day 16 and the launch is on day 21."
        viewBox="0 0 1000 108"
      >
        <path stroke="#e9dccf" stroke-width="4" d={`M${x(1)} 44H${x(21)}`} />
        <path stroke="#1b2140" stroke-width="4" d={`M${x(1)} 44H${x(14)}`} />
        {range(1, 13).map((day) => (
          <circle cx={x(day)} cy="44" r="8" fill="#1b2140" />
        ))}
        <circle cx={x(14)} cy="44" r="25" fill="#ff7a3d" opacity="0.22" />
        <circle cx={x(14)} cy="44" r="16" fill="#ff7a3d" />
        {range(15, 21).map((day) => (
          <circle cx={x(day)} cy="44" r="7" fill="#fff" stroke="#5a5f7a" stroke-width="3" />
        ))}
        <text x="12" y="96">
          Scope agreed
        </text>
        <text x={x(7)} y="96" text-anchor="middle">
          First demo
        </text>
        <text x={x(14)} y="96" text-anchor="middle" class="preview-today">
          Today
        </text>
        <text x="790" y="96" text-anchor="middle">
          Checkout test
        </text>
        <text x="988" y="96" text-anchor="end">
          Launch
        </text>
      </svg>
    </div>
  );
};

const Preview = ({ sample, today }: { sample: Sample; today: string }) => {
  const { project, plan, updates } = sample;
  const [update] = updates;
  const [question] = update?.comments ?? [];
  return (
    <section class="hero-card" aria-label="A project page in Dayline">
      <div class="preview-head">
        <strong>{project.name}</strong>
        <span>{describePosition(project.startDate, project.dayCount, today)}</span>
      </div>
      <PreviewLine />
      <div class="preview-parts">
        <div class="stack-small">
          <span class="soft">Today, {formatDate(today)}</span>
          <strong class="preview-title">{update?.title}</strong>
          <p>{update?.body.split('\n')[0]}</p>
          <p class="comment comment-agency">
            <strong>{question?.authorName}</strong>
            <br />
            {question?.body}
          </p>
        </div>
        <div>
          <strong>Features</strong>
          <ul class="rows">
            {plan.features.slice(1).map(({ title, status }) => (
              <li class="row">
                {title}
                <span class={`pill status-${status}`}>{FEATURE_STATUSES[status]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

const Question = ({ title, children }: { title: string; children: Child }) => (
  <div class="question">
    <h3>{title}</h3>
    <p class="soft">{children}</p>
  </div>
);

const LandingHead = () => (
  <>
    <meta name="description" content={DESCRIPTION} />
    <meta property="og:title" content={TITLE} />
    <meta property="og:description" content={DESCRIPTION} />
    <link rel="stylesheet" href="/landing.css" />
  </>
);

export const LandingPage = ({ sample, today }: { sample: Sample; today: string }) => (
  <Document title={TITLE} head={<LandingHead />}>
    <div class="hero">
      <header class="wrap hero-top">
        <Logo light />
        <nav aria-label="Main">
          <a href="/sample">Sample project</a>
          <a href={REPOSITORY}>Code</a>
          <a href="/projects">Sign in</a>
        </nav>
      </header>
      <section class="wrap hero-words" aria-labelledby="hero">
        <h1 id="hero">The page your client checks instead of asking for an update.</h1>
        <p>
          Dayline is an open source client portal for freelancers and small agencies. It shows where
          each project stands, what comes next and what you agreed.
        </p>
        <a href="/sample" class="button button-light">
          See the sample project
        </a>
      </section>
      <Sunrise />
    </div>
    <main>
      <div class="hero-overlap">
        <div class="wrap">
          <Preview sample={sample} today={today} />
        </div>
      </div>
      <section class="wrap questions">
        <h2>Three questions your client stops sending you</h2>
        <div class="question-grid">
          <Question title="Where does my project stand?">
            The line of days shows today, and the newest update is always first. One look is enough.
          </Question>
          <Question title="What happens next?">
            Commitments and key dates sit on the same line. Your client sees the next date before
            asking for it.
          </Question>
          <Question title="What did we agree?">
            The feature list, documents and demos stay on the project page, so nobody has to search
            old email.
          </Question>
        </div>
      </section>
      <section class="band band-dark">
        <div class="wrap band-parts">
          <h2>Write it once. Your client gets the email.</h2>
          <div class="steps">
            <p>
              <strong>You post a short update.</strong> A title and a few sentences are enough.
            </p>
            <p>
              <strong>Your client gets an email</strong> with a link to it, and signs in with a
              code. There is no password to forget.
            </p>
            <p>
              <strong>Questions stay on the update.</strong> You answer once, where everyone on the
              project can find it. Clients see only their own projects.
            </p>
          </div>
        </div>
      </section>
      <section class="band band-tint">
        <div class="wrap band-parts band-code">
          <div class="stack-small">
            <h2>Small on purpose, and open source</h2>
            <p>
              Dayline does one job: it shows clients where their project stands. There is no chat,
              task board or invoicing to learn. You run it on your own Cloudflare account, and you
              can read every line of the code.
            </p>
          </div>
          <a href={REPOSITORY} class="button">
            Read the code
          </a>
        </div>
      </section>
    </main>
    <footer class="wrap landing-foot soft">Built by 8tomic labs</footer>
  </Document>
);

/** The visitor sees what a customer sees, but cannot write. */
const VISITOR = { role: 'customer', userId: '', name: '', companies: [] as string[] } as const;

interface SamplePageProps {
  sample: Sample;
  today: string;
  pickedDay: number | null;
}

export const SamplePage = ({ sample, today, pickedDay }: SamplePageProps) => (
  <Document title="Sample project · Dayline">
    <a href="#main" class="skip-link">
      Skip to content
    </a>
    <header class="top">
      <div class="wrap top-row">
        <Logo />
        <span class="pill">Sample project</span>
      </div>
    </header>
    <main id="main" class="wrap page">
      <ProjectDetail
        {...sample}
        viewer={{ ...VISITOR }}
        today={today}
        pickedDay={pickedDay}
        isSample
      />
    </main>
  </Document>
);
