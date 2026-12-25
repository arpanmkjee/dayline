import type { Child } from 'hono/jsx';
import { LANGUAGES, type Language, useWords } from '../i18n';
import { HILLS } from '../projects/sky';
import { describeFacts, type OwnerTestimonial } from '../testimonials/repository';
import { firstNameOf, type Permission, publicName, quoted } from '../testimonials/rules';
import { Document, REPOSITORY } from '../ui/layout';
import { linesOf } from './form';
import { type HomePage, type HomeProject, isPublicTestimonial, type Offer } from './repository';
import { describeSpoken } from './spoken';

/** One dot for each day of three weeks, like the line of days of a project. */
const DOTS = Array.from({ length: 21 }, (_, index) => index + 1);

const pictureOf = (id: string) => `/home/pictures/${id}`;

/** An email with the name of the offer as its subject, or the page of the owner for messages. */
const contactLink = (contact: string, subject?: string) =>
  contact.startsWith('https:')
    ? contact
    : `mailto:${contact}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;

/** Such as "github.com/maya", without the parts that nobody reads. */
const shortLink = (link: string) => {
  const { hostname, pathname } = new URL(link);
  return `${hostname.replace(/^www\./, '')}${pathname.replace(/\/$/, '')}`;
};

const HomeHead = ({ home, isPreview }: { home: HomePage; isPreview: boolean }) => (
  <>
    {isPreview && <meta name="robots" content="noindex" />}
    {home.intro && <meta name="description" content={home.intro} />}
    <meta property="og:title" content={home.title} />
    {home.intro && <meta property="og:description" content={home.intro} />}
    <link rel="stylesheet" href="/home.css" />
  </>
);

interface HeroProps {
  home: HomePage;
  agencyName: string;
  hasProjects: boolean;
}

const Hero = ({ home, agencyName, hasProjects }: HeroProps) => {
  const t = useWords().home;
  return (
    <>
      <header class="home-sky">
        <svg class="home-stars" aria-hidden="true" viewBox="0 0 1200 300" fill="#fff">
          <circle cx="560" cy="98" r="1.1" />
          <circle cx="655" cy="56" r="1.5" />
          <circle cx="738" cy="132" r="1.9" />
          <circle cx="812" cy="74" r="1.2" />
          <circle cx="890" cy="102" r="2.2" />
          <circle cx="1022" cy="90" r="1.6" />
          <circle cx="1090" cy="140" r="1.3" />
        </svg>
        <svg class="home-hills" aria-hidden="true" viewBox="0 0 1200 90" preserveAspectRatio="none">
          {HILLS.filter((_, index) => index !== 2).map(({ path, isNear }) => (
            <path d={path} fill={isNear ? '#8a4766' : '#b9606c'} />
          ))}
        </svg>
        <div class="wrap">
          <div class="home-top">
            <strong>
              <bdi>{agencyName}</bdi>
            </strong>
            <a href="/sign-in">{t.signIn}</a>
          </div>
          <div class="home-hero">
            <div class="home-hero-words">
              <h1 class="own">{home.title}</h1>
              {home.intro && <p class="own">{home.intro}</p>}
              <a href={contactLink(home.contact)} class="button button-light">
                {t.write}
              </a>
            </div>
            <div class="home-sun">
              {home.photoId && <img src={pictureOf(home.photoId)} alt={agencyName} />}
            </div>
          </div>
        </div>
      </header>
      <div class={hasProjects ? 'home-water home-water-deep' : 'home-water'} aria-hidden="true">
        <div class="home-line">
          {DOTS.map(() => (
            <span />
          ))}
        </div>
      </div>
    </>
  );
};

interface QuoteProps {
  testimonial: OwnerTestimonial;
  /** How the project went. Empty when the page already says it. */
  facts: string;
}

const Quote = ({ testimonial, facts }: QuoteProps) => {
  const { words, short, permission } = testimonial;
  const { person, company } = publicName(testimonial, permission as Exclude<Permission, 'private'>);
  return (
    <figure class="home-quote">
      <blockquote dir="auto">{quoted(short ?? words)}</blockquote>
      <figcaption>
        <strong>
          <bdi>{person}</bdi>
        </strong>{' '}
        {company && <bdi>{company}</bdi>}
        {facts && <span class="home-facts">{facts}</span>}
      </figcaption>
    </figure>
  );
};

interface WorkProps {
  project: HomeProject;
  isFirst: boolean;
  quote?: OwnerTestimonial;
}

const Work = ({ project, isFirst, quote }: WorkProps) => {
  const t = useWords();
  const { title, text, year, pictureId, showClient } = project;
  const facts = project.project ? describeFacts(project.facts, t) : year;
  const client = showClient ? project.project?.company : '';
  return (
    <article class={isFirst ? 'home-first' : 'home-work'}>
      <div class="home-work-row">
        {pictureId && <img src={pictureOf(pictureId)} alt="" />}
        <div class="home-work-words">
          <h3 class="own">{title}</h3>
          <p class="own">{text}</p>
          {(client || facts) && (
            <p class="home-facts">
              {client && (
                <>
                  <bdi>{client}</bdi>
                  <br />
                </>
              )}
              {facts}
            </p>
          )}
        </div>
      </div>
      {quote && <Quote testimonial={quote} facts="" />}
    </article>
  );
};

const Section = ({ id, title, children }: { id: string; title: string; children: Child }) => (
  <section class={`home-section home-${id}`} aria-labelledby={id}>
    <div class="wrap">
      <h2 id={id}>{title}</h2>
      {children}
    </div>
  </section>
);

const Offers = ({ offers, contact }: { offers: Offer[]; contact: string }) => {
  const t = useWords().home;
  return (
    <div class="home-packages">
      {offers.map(({ name, included, dayCount, price }) => (
        <article class="card">
          <div class="home-days" aria-hidden="true">
            {DOTS.map((day) => {
              const isLast = dayCount !== null && day === Math.min(dayCount, DOTS.length);
              const isPast = dayCount === null || day <= dayCount;
              return <span class={isLast ? 'day-last' : isPast ? 'day-in' : undefined} />;
            })}
          </div>
          <p>
            <strong>{dayCount === null ? t.monthly : t.days(dayCount)}</strong>
          </p>
          <h3 class="own">{name}</h3>
          <ul>
            {included.map((line) => (
              <li class="own">{line}</li>
            ))}
          </ul>
          <p class="home-ask">
            {price && (
              <strong>
                <bdi>{price}</bdi>
              </strong>
            )}
            <a
              href={contactLink(contact, name)}
              class="button button-light"
              aria-label={`${t.ask}: ${name}`}
            >
              {t.ask}
            </a>
          </p>
        </article>
      ))}
    </div>
  );
};

const plainTime = (time: string) => time.replace(/^0/, '');

interface HoursProps {
  home: HomePage;
  ownerName: string;
  timeZone: string;
}

/**
 * The time of the owner now, and the hours when both work. The browser of the
 * visitor calculates the second part, so their place never leaves it.
 */
const Hours = ({ home, ownerName, timeZone }: HoursProps) => {
  const t = useWords();
  const time = new Date().toLocaleTimeString('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  });
  const { overlapSame, overlapOne, overlapMany, overlapNone } = t.home;
  const hasHours = home.workFrom !== '';
  return (
    <div
      class="home-hours"
      data-zone={timeZone}
      data-from={home.workFrom}
      data-to={home.workTo}
      data-locale={t.locale}
      data-now={t.home.now('{time}', home.place)}
      data-words={JSON.stringify([overlapNone, overlapOne, overlapMany, overlapSame])}
    >
      <p>
        {hasHours && (
          <>
            <strong data-overlap>
              {t.home.hours(plainTime(home.workFrom), plainTime(home.workTo))}
            </strong>
            <br />
          </>
        )}
        <span data-time>{t.home.now(time, home.place)}</span>
      </p>
      {hasHours && (
        <div data-bars hidden>
          <div class="home-bar">
            <span>{t.home.you}</span>
            <div aria-hidden="true" data-bar="visitor" />
          </div>
          <div class="home-bar home-bar-owner">
            <bdi>{firstNameOf(ownerName)}</bdi>
            <div aria-hidden="true" data-bar="owner" />
          </div>
          <div class="home-scale" aria-hidden="true" dir="ltr">
            {['0:00', '6:00', '12:00', '18:00', '24:00'].map((hour) => (
              <span>{hour}</span>
            ))}
          </div>
          <p class="small">{t.home.yourTime}</p>
        </div>
      )}
    </div>
  );
};

interface HomeProps {
  home: HomePage;
  projects: HomeProject[];
  testimonials: OwnerTestimonial[];
  offers: Offer[];
  agencyName: string;
  ownerName: string;
  timeZone: string;
  language: Language;
  isPreview: boolean;
}

const Content = (props: HomeProps) => {
  const { home, agencyName } = props;
  const t = useWords();
  const projects = props.projects.filter(({ isShown }) => isShown);
  const offers = props.offers.filter(({ isShown }) => isShown);
  const testimonials = props.testimonials.filter(isPublicTestimonial);
  const [first] = projects;
  // The words name the client, so they stand at the project only when its text may name them too.
  const quote = first?.showClient
    ? testimonials.find(({ project }) => project.id === first.project?.id)
    : undefined;
  const shown = new Set(projects.map(({ project }) => project?.id));
  const { services, tools, about, experience } = home;
  return (
    <>
      <a href="#main" class="skip-link">
        {t.frame.skip}
      </a>
      <Hero home={home} agencyName={agencyName} hasProjects={projects.length > 0} />
      <main id="main">
        {projects.length > 0 && (
          <Section id="projects" title={t.home.projects}>
            <div class="home-works">
              {projects.map((project) => (
                <Work
                  project={project}
                  isFirst={project === first}
                  quote={project === first ? quote : undefined}
                />
              ))}
            </div>
          </Section>
        )}
        {testimonials.some((testimonial) => testimonial !== quote) && (
          <Section id="say" title={t.home.say}>
            <div class="home-quotes">
              {testimonials
                .filter((testimonial) => testimonial !== quote)
                .map((testimonial) => (
                  <Quote
                    testimonial={testimonial}
                    facts={
                      shown.has(testimonial.project.id) ? '' : describeFacts(testimonial.facts, t)
                    }
                  />
                ))}
            </div>
          </Section>
        )}
        {(services.length > 0 || tools) && (
          <Section id="services" title={t.home.services}>
            <dl>
              {services.map(({ name, text }) => (
                <div>
                  <dt class="own">{name}</dt>
                  <dd class="own">{text}</dd>
                </div>
              ))}
              {tools && (
                <div class="home-tools">
                  <dt>{t.home.tools}</dt>
                  <dd class="own">{tools}</dd>
                </div>
              )}
            </dl>
          </Section>
        )}
        {offers.length > 0 && (
          <Section id="offers" title={t.home.offers}>
            <Offers offers={offers} contact={home.contact} />
          </Section>
        )}
        {(about || experience.length > 0) && (
          <Section id="about" title={t.home.about}>
            {about && <p class="home-about-words own">{about}</p>}
            {experience.length > 0 && (
              <>
                <h3>{t.home.experience}</h3>
                <ol class="home-years">
                  {experience.map(({ year, name, text }) => (
                    <li>
                      <strong>
                        <bdi>{year}</bdi>
                      </strong>
                      <h4 class="own">{name}</h4>
                      {text && <p class="own">{text}</p>}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </Section>
        )}
        <Section id="contact" title={t.home.contact}>
          <div class="home-reach">
            {home.spoken && <p>{t.home.speaks(describeSpoken(home.spoken, t))}</p>}
            <a href={contactLink(home.contact)} class="button home-write">
              {t.home.write}
            </a>
            {home.links && (
              <p class="home-links">
                {linesOf(home.links).map((link) => (
                  <a href={link} dir="ltr">
                    {shortLink(link)}
                  </a>
                ))}
              </p>
            )}
          </div>
          <Hours home={home} ownerName={props.ownerName} timeZone={props.timeZone} />
        </Section>
      </main>
      <footer class="wrap home-foot">
        <a href={REPOSITORY}>{t.home.made}</a>
        <nav aria-label={t.home.language}>
          {Object.entries(LANGUAGES).map(([key, name]) => (
            <a
              href={`?language=${key}`}
              lang={key}
              aria-current={key === props.language ? 'true' : undefined}
            >
              {name}
            </a>
          ))}
        </nav>
      </footer>
      <script type="module" src="/home.js" />
    </>
  );
};

/** What everyone reads. The texts of the owner stay as they wrote them, in any language. */
export const PublicHome = (props: HomeProps) => (
  <Document
    title={`${props.agencyName}: ${props.home.title}`}
    language={props.language}
    head={<HomeHead home={props.home} isPreview={props.isPreview} />}
  >
    <Content {...props} />
  </Document>
);
