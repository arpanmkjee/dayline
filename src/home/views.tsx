import type { Child } from 'hono/jsx';
import { en } from '../i18n';
import { MAX_IMAGE_SIZE } from '../images/rules';
import { RemoveForm } from '../plan/views';
import { formatDate, todayIn } from '../projects/days';
import { MAX_DAYS } from '../projects/form';
import type { OwnerTestimonial } from '../testimonials/repository';
import { TestimonialList } from '../testimonials/views';
import type { ProjectType } from '../types/types';
import { Checkbox, Field } from '../ui/field';
import { MAX_ABOUT, MAX_TEXT, MAX_TITLE, type Part, withSpareRows } from './form';
import type { FailedPart } from './page';
import {
  canTurnOn,
  type FinishedProject,
  type HomePage,
  type HomeProject,
  isPublicTestimonial,
  type Offer,
  type Service,
  type Step,
} from './repository';

type Values = Partial<Record<string, string>>;

interface PartProps {
  id: Part;
  title: string;
  /** What the part has now, so that the owner does not need to open it. */
  sum: string;
  isOpen: boolean;
  children: Child;
}

const PartOf = ({ id, title, sum, isOpen, children }: PartProps) => (
  <details id={id} class="card home-part" open={isOpen}>
    <summary>
      <h2>{title}</h2>
      <span class="small">{sum}</span>
    </summary>
    <div class="stack">{children}</div>
  </details>
);

const Save = ({ label = 'Save' }: { label?: string }) => (
  <div class="actions">
    <button type="submit" class="button">
      {label}
    </button>
  </div>
);

const Upload = ({ id, action, label }: { id: string; action: string; label: string }) => (
  <form
    method="post"
    action={action}
    class="home-upload"
    data-upload={action}
    data-max-size={MAX_IMAGE_SIZE}
    data-picture
  >
    <div class="field">
      <label>
        <span>{label}</span>
        <input
          type="file"
          name="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          class="input"
          aria-describedby={`${id}-message`}
          required
        />
      </label>
      <p id={`${id}-message`} class="error" role="alert" />
    </div>
    <button type="submit" class="button button-light" disabled>
      Upload
    </button>
    <noscript>Turn on JavaScript to upload a picture.</noscript>
  </form>
);

const count = (number: number, one: string, many: string) =>
  number === 0 ? 'Empty' : `${number} ${number === 1 ? one : many}`;

const onPage = (items: unknown[]) =>
  items.length === 0 ? 'None on your page' : `${items.length} on your page`;

interface StatusProps {
  home: HomePage;
  host: string;
  hasLanding: boolean;
}

const Status = ({ home, host, hasLanding }: StatusProps) => {
  const { isOn } = home;
  const isReady = canTurnOn(home);
  return (
    <section class={isOn ? 'home-status home-status-on' : 'home-status'} aria-label="Status">
      <p>
        <strong>
          {isOn ? 'On. Everyone can see this page.' : 'Off. Only you can see this page.'}
        </strong>
        <br />
        {isOn
          ? `Visitors see it at ${host}. Clients who are signed in go directly to their projects.`
          : isReady
            ? `Visitors of ${host} see ${hasLanding ? 'the page about Dayline' : 'the sign-in'}.`
            : 'To turn it on, first save a title under "About you" and an address under "Contact".'}
      </p>
      <div class="actions">
        <a href="/home/preview">{isOn ? 'See the page' : 'Preview'}</a>
        {(isOn || isReady) && (
          <form method="post" action="/home">
            <button
              type="submit"
              name="status"
              value={isOn ? 'off' : 'on'}
              class={isOn ? 'button button-light' : 'button'}
            >
              {isOn ? 'Turn off' : 'Turn on'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

const About = ({ home, failed }: { home: HomePage; failed?: FailedPart }) => {
  const values = failed?.values ?? { ...home };
  const errors = failed?.errors ?? {};
  return (
    <>
      <form method="post" action="/home/about" class="stack">
        <Field
          label="Title"
          hint="What clients get from you, in one short sentence."
          name="title"
          value={values.title as string}
          error={errors.title}
          maxlength={MAX_TITLE}
          required
        />
        <Field
          label="Who you are, in one or two sentences"
          name="intro"
          rows={2}
          value={values.intro as string}
          error={errors.intro}
          maxlength={MAX_TEXT}
        />
        <Field
          label="About me"
          name="about"
          rows={4}
          value={values.about as string}
          error={errors.about}
          maxlength={MAX_ABOUT}
        />
        <Save />
      </form>
      <div class="home-photo">
        {home.photoId && <img src={`/home/pictures/${home.photoId}`} alt="You, or your logo" />}
        <Upload
          id="photo"
          action="/home/photo"
          label={home.photoId ? 'Change the photo or logo' : 'Add a photo or logo'}
        />
      </div>
      {home.photoId && <RemoveForm action="/home/photo/remove" title="the photo or logo" />}
    </>
  );
};

interface ProjectFormProps {
  /** Null for a project that is not in the list yet. */
  item: HomeProject | null;
  /** The finished project to add. Empty for work from outside Dayline. */
  projectId?: string;
  company: string;
  isOutside: boolean;
  failed?: FailedPart;
}

const ProjectForm = ({ item, projectId, company, isOutside, failed }: ProjectFormProps) => {
  const errors = failed?.errors ?? {};
  const values: Values = failed?.values ?? {
    title: item?.title,
    text: item?.text,
    year: item?.year,
    shown: !item || item.isShown ? 'on' : '',
    first: item?.isFirst ? 'on' : '',
    showClient: item?.showClient ? 'on' : '',
  };
  return (
    <form
      method="post"
      action={item ? `/home/projects/${item.id}` : '/home/projects'}
      class="stack-small"
    >
      {projectId && <input type="hidden" name="project" value={projectId} />}
      <Field
        label="Title for visitors"
        name="title"
        value={values.title}
        error={errors.title}
        maxlength={MAX_TITLE}
        required
      />
      <Field
        label="What you did, in one or two sentences"
        name="text"
        rows={2}
        value={values.text}
        error={errors.text}
        maxlength={MAX_TEXT}
        required
      />
      {isOutside && (
        <Field label="Year (optional)" name="year" value={values.year} error={errors.year} />
      )}
      <Checkbox label="On your home page" name="shown" checked={values.shown === 'on'} />
      <Checkbox
        label="Show it first, in large"
        name="first"
        checked={values.first === 'on'}
        hint={isOutside ? undefined : 'With the testimonial of this client, if it is on your page.'}
      />
      {company && (
        <Checkbox
          label={`Show the name of the client, ${company}`}
          name="showClient"
          checked={values.showClient === 'on'}
          hint="Ask them first."
        />
      )}
      {item?.pictureId && <Checkbox label="Remove the picture" name="noPicture" checked={false} />}
      <Save />
    </form>
  );
};

const describeProject = (
  item: Pick<FinishedProject, 'company'> & { finishedOn: string | null },
  today: string,
) =>
  [
    item.company,
    item.finishedOn ? `finished on ${formatDate(item.finishedOn, en, today)}` : 'open again',
  ]
    .filter(Boolean)
    .join(', ');

interface RowProps {
  id: string;
  name: string;
  sum: string;
  /** The word on the button that opens it. */
  verb: string;
  isOpen: boolean;
  children: Child;
}

const Item = ({ id, name, sum, verb, isOpen, children }: RowProps) => (
  <details class="home-item" id={`item-${id}`} open={isOpen}>
    <summary>
      <span>
        <strong dir="auto">{name}</strong>
        <br />
        <span class="small">{sum}</span>
      </span>
      <span class="home-verb">{verb}</span>
    </summary>
    <div class="stack home-item-body">{children}</div>
  </details>
);

interface ProjectsProps {
  today: string;
  projects: HomeProject[];
  others: FinishedProject[];
  openItem?: string;
  failed?: FailedPart;
}

const Projects = ({ projects, others, today, openItem, failed }: ProjectsProps) => {
  const failedFor = (id: string) => (failed?.id === id ? failed : undefined);
  return (
    <>
      <p>
        The projects of your clients are never on this page until you select them here. You write
        the text that visitors read.
      </p>
      <div>
        {projects.map((item) => (
          <Item
            id={item.id}
            name={item.project?.name ?? item.title}
            sum={`${item.project ? describeProject(item.project, today) : `From outside Dayline${item.year && `, ${item.year}`}`}. ${item.isShown ? 'On your page.' : 'Not on your page.'}`}
            verb="Change"
            isOpen={openItem === item.id}
          >
            <ProjectForm
              item={item}
              company={item.project?.company ?? ''}
              isOutside={!item.project}
              failed={failedFor(item.id)}
            />
            <div class="home-photo">
              {item.pictureId && <img src={`/home/pictures/${item.pictureId}`} alt={item.title} />}
              <Upload
                id={`picture-${item.id}`}
                action={`/home/projects/${item.id}/picture`}
                label={item.pictureId ? 'Change the picture' : 'Add a picture'}
              />
            </div>
            <RemoveForm action={`/home/projects/${item.id}/remove`} title={item.title} />
          </Item>
        ))}
        {others.map((project) => (
          <Item
            id={project.id}
            name={project.name}
            sum={`${describeProject(project, today)}. Not on your page.`}
            verb="Select"
            isOpen={openItem === project.id}
          >
            <ProjectForm
              item={null}
              projectId={project.id}
              company={project.company}
              isOutside={false}
              failed={failedFor(project.id)}
            />
          </Item>
        ))}
        <Item
          id="new"
          name="Work from outside Dayline"
          sum="An earlier project that you want to show."
          verb="Add"
          isOpen={openItem === 'new'}
        >
          <ProjectForm item={null} company="" isOutside failed={failedFor('new')} />
        </Item>
      </div>
    </>
  );
};

const RowError = ({ text }: { text?: string }) =>
  text ? (
    <p class="error" role="alert">
      {text}
    </p>
  ) : null;

const Services = ({ home, failed }: { home: HomePage; failed?: FailedPart }) => {
  const rows = (failed?.rows as Service[] | undefined) ?? home.services;
  return (
    <form method="post" action="/home/services" class="stack">
      <p>To add more services, save first. Then you get new empty lines.</p>
      <RowError text={failed?.error} />
      {withSpareRows(rows, { name: '', text: '' }).map(({ name, text }, index) => (
        <div class="home-row">
          <Field label="Service" name={`name-${index}`} value={name} maxlength={MAX_TITLE} />
          <Field label="One sentence" name={`text-${index}`} value={text} maxlength={MAX_TEXT} />
        </div>
      ))}
      <Field
        label="Tools and skills that you work with"
        name="tools"
        value={failed?.values?.tools ?? home.tools}
        maxlength={MAX_TEXT}
      />
      <Save />
    </form>
  );
};

const Experience = ({ home, failed }: { home: HomePage; failed?: FailedPart }) => {
  const rows = (failed?.rows as Step[] | undefined) ?? home.experience;
  return (
    <form method="post" action="/home/experience" class="stack">
      <p>Start with the earliest step. To add more steps, save first.</p>
      <RowError text={failed?.error} />
      {withSpareRows(rows, { year: '', name: '', text: '' }).map(({ year, name, text }, index) => (
        <div class="home-row home-row-step">
          <Field label="Year" name={`year-${index}`} value={year} maxlength={20} />
          <Field label="What you did" name={`name-${index}`} value={name} maxlength={90} />
          <Field label="One sentence" name={`text-${index}`} value={text} maxlength={MAX_TEXT} />
        </div>
      ))}
      <Save />
    </form>
  );
};

interface OfferFormProps {
  offer: Offer | null;
  types: ProjectType[];
  failed?: FailedPart;
}

const OfferForm = ({ offer, types, failed }: OfferFormProps) => {
  const errors = failed?.errors ?? {};
  const values: Values = failed?.values ?? {
    name: offer?.name,
    included: offer?.included.join('\n'),
    days: offer ? String(offer.dayCount ?? '') : '',
    price: offer?.price,
    type: offer?.typeId,
    shown: !offer || offer.isShown ? 'on' : '',
  };
  return (
    <form
      method="post"
      action={offer ? `/home/offers/${offer.id}` : '/home/offers'}
      class="stack-small"
    >
      <div class="home-row">
        <Field
          label="Name"
          name="name"
          value={values.name}
          error={errors.name}
          maxlength={MAX_TITLE}
          required
        />
        <Field label="Project type" name="type" error={errors.type}>
          {types.map(({ id, name }) => (
            <option value={id} selected={id === values.type}>
              {name}
            </option>
          ))}
        </Field>
      </div>
      <Field
        label="What is included, one on each line"
        hint="These lines become the features of the project."
        name="included"
        rows={4}
        value={values.included}
        error={errors.included}
        required
      />
      <div class="home-row">
        <Field
          label="Days (leave this empty for work each month)"
          name="days"
          type="number"
          value={values.days}
          error={errors.days}
          min={1}
          max={MAX_DAYS}
        />
        <Field
          label='Price, if you want to show it, such as "from €180"'
          name="price"
          value={values.price}
          error={errors.price}
          maxlength={40}
        />
      </div>
      <Checkbox label="On your home page" name="shown" checked={values.shown === 'on'} />
      <Save />
    </form>
  );
};

const describeOffer = ({ dayCount, price, isShown }: Offer) =>
  [
    dayCount === null ? 'Each month' : dayCount === 1 ? '1 day' : `${dayCount} days`,
    price,
    isShown ? 'on your page' : 'not on your page',
  ]
    .filter(Boolean)
    .join(', ');

interface OffersProps {
  offers: Offer[];
  types: ProjectType[];
  openItem?: string;
  failed?: FailedPart;
}

const Offers = ({ offers, types, openItem, failed }: OffersProps) => (
  <>
    <p>
      A standard offer is a fixed package. Visitors can ask about it, but they cannot order or pay
      here. When you start a project, you can select an offer, and Dayline fills in its days,
      features and project type.
    </p>
    <div>
      {offers.map((offer) => (
        <Item
          id={offer.id}
          name={offer.name}
          sum={`${describeOffer(offer)}.`}
          verb="Change"
          isOpen={openItem === offer.id}
        >
          <a href={`/projects/new?offer=${offer.id}`}>Start a project from this offer</a>
          <OfferForm
            offer={offer}
            types={types}
            failed={failed?.id === offer.id ? failed : undefined}
          />
          <RemoveForm action={`/home/offers/${offer.id}/remove`} title={offer.name} />
        </Item>
      ))}
      <Item
        id="new-offer"
        name="A new standard offer"
        sum="Its name, what is included, the days and the price."
        verb="Add"
        isOpen={failed?.id === 'new'}
      >
        <OfferForm offer={null} types={types} failed={failed?.id === 'new' ? failed : undefined} />
      </Item>
    </div>
  </>
);

interface ContactProps {
  home: HomePage;
  timeZone: string;
  failed?: FailedPart;
}

const Contact = ({ home, timeZone, failed }: ContactProps) => {
  const values: Values = failed?.values ?? {
    contact: home.contact,
    place: home.place,
    spoken: home.spoken,
    workFrom: home.workFrom,
    workTo: home.workTo,
    links: home.links,
  };
  const errors = failed?.errors ?? {};
  return (
    <form method="post" action="/home/contact" class="stack">
      <div class="home-row">
        <Field
          label="Email address or link for new clients"
          name="contact"
          value={values.contact}
          error={errors.contact}
          required
        />
        <Field
          label="Languages that you speak, such as English, Portuguese"
          name="spoken"
          value={values.spoken}
          error={errors.spoken}
          maxlength={120}
        />
      </div>
      <div class="home-row">
        <Field label="City" name="place" value={values.place} error={errors.place} maxlength={60} />
        <Field
          label="You work from"
          name="workFrom"
          type="time"
          value={values.workFrom}
          error={errors.workFrom}
        />
        <Field label="to" name="workTo" type="time" value={values.workTo} error={errors.workTo} />
      </div>
      <p class="small">
        Visitors see your time now, and the hours when you both work. Your time zone is {timeZone},
        from the settings of your installation. Dayline does not save where visitors are.
      </p>
      <Field
        label="Links to your other pages, one on each line"
        name="links"
        rows={3}
        value={values.links}
        error={errors.links}
      />
      <Save />
    </form>
  );
};

interface SettingsProps {
  home: HomePage;
  projects: HomeProject[];
  others: FinishedProject[];
  testimonials: OwnerTestimonial[];
  offers: Offer[];
  types: ProjectType[];
  host: string;
  timeZone: string;
  /** Visitors see the page about Dayline while this page is off. */
  hasLanding: boolean;
  open?: Part;
  openItem?: string;
  failed?: FailedPart;
}

export const HomeSettings = (props: SettingsProps) => {
  const { home, projects, others, testimonials, offers, types, timeZone, open, openItem } = props;
  const failedIn = (part: Part) => (props.failed?.part === part ? props.failed : undefined);
  const failedShort = failedIn('testimonials');
  return (
    <>
      <h1>Your home page</h1>
      <Status home={home} host={props.host} hasLanding={props.hasLanding} />
      <div class="stack">
        <p>A part that is empty does not show on your page.</p>
        <PartOf
          id="about"
          title="About you"
          sum={home.title ? 'Title, photo and text' : 'Empty'}
          isOpen={open === 'about'}
        >
          <About home={home} failed={failedIn('about')} />
        </PartOf>
        <PartOf
          id="projects"
          title="Projects"
          sum={onPage(projects.filter(({ isShown }) => isShown))}
          isOpen={open === 'projects'}
        >
          <Projects
            projects={projects}
            others={others}
            today={todayIn(timeZone)}
            openItem={openItem}
            failed={failedIn('projects')}
          />
        </PartOf>
        <PartOf
          id="testimonials"
          title="Testimonials"
          sum={onPage(testimonials.filter(isPublicTestimonial))}
          isOpen={open === 'testimonials'}
        >
          <TestimonialList
            testimonials={testimonials}
            timeZone={timeZone}
            failed={
              failedShort && {
                id: failedShort.id ?? '',
                value: failedShort.values?.short ?? '',
                error: failedShort.error ?? '',
              }
            }
          />
        </PartOf>
        <PartOf
          id="services"
          title="Services and skills"
          sum={count(home.services.length, 'service', 'services')}
          isOpen={open === 'services'}
        >
          <Services home={home} failed={failedIn('services')} />
        </PartOf>
        <PartOf
          id="offers"
          title="Standard offers"
          sum={onPage(offers.filter(({ isShown }) => isShown))}
          isOpen={open === 'offers'}
        >
          <Offers offers={offers} types={types} openItem={openItem} failed={failedIn('offers')} />
        </PartOf>
        <PartOf
          id="experience"
          title="Experience"
          sum={count(home.experience.length, 'step', 'steps')}
          isOpen={open === 'experience'}
        >
          <Experience home={home} failed={failedIn('experience')} />
        </PartOf>
        <PartOf
          id="contact"
          title="Contact, languages and working hours"
          sum={home.contact || 'Empty'}
          isOpen={open === 'contact'}
        >
          <Contact home={home} timeZone={timeZone} failed={failedIn('contact')} />
        </PartOf>
      </div>
      <script type="module" src="/upload.js" />
      <script type="module" src="/open.js" />
    </>
  );
};
