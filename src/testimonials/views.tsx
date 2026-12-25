import { useWords } from '../i18n';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import {
  describeFacts,
  type OwnerTestimonial,
  type Testimonial,
  type TestimonialView,
} from './repository';
import { MAX_WORDS, PERMISSIONS, type Permission, publicName, quoted } from './rules';

interface FormProps {
  path: string;
  agencyName: string;
  /** The name and the company of the person who is signed in. */
  person: { personName: string; company: string };
  words?: string;
  permission: Permission;
  error?: string;
  isNew: boolean;
}

const nameFor = (person: FormProps['person'], permission: Permission) => {
  if (permission === 'private') return '';
  const { person: name, company } = publicName(person, permission);
  return [name, company].filter(Boolean).join(', ');
};

const TestimonialForm = (props: FormProps) => {
  const { path, agencyName, person, words, permission, error, isNew } = props;
  const t = useWords().testimonials;
  return (
    <form method="post" action={path} class="testimonial-form">
      <div class="stack-small">
        <Field
          label={isNew ? t.hint : t.yours}
          name="words"
          rows={4}
          maxlength={MAX_WORDS}
          value={words}
          error={error}
        />
      </div>
      <fieldset class="choices">
        <legend>{t.mayPublish(agencyName)}</legend>
        {PERMISSIONS.map((value) => (
          <label class="check">
            <input type="radio" name="use" value={value} checked={value === permission} />
            <span>
              {value === 'private' ? t.private(agencyName) : t[value]}
              {value !== 'private' && (
                <small>
                  <bdi>{nameFor(person, value)}</bdi>
                </small>
              )}
            </span>
          </label>
        ))}
        <p class="small">{t.facts}</p>
      </fieldset>
      <div class="actions">
        <button type="submit" class="button">
          {isNew ? t.send : t.save}
        </button>
        <button type="submit" name="action" value="none" class="link-button">
          {isNew ? t.skip : t.remove}
        </button>
      </div>
    </form>
  );
};

interface GivenProps {
  path: string;
  agencyName: string;
  testimonial: Testimonial;
  failed?: FailedForm;
}

const Given = ({ path, agencyName, testimonial, failed }: GivenProps) => {
  const t = useWords().testimonials;
  const { words, short, proposal, permission } = testimonial;
  const name = nameFor(testimonial, permission);
  return (
    <>
      <h2 id="testimonial-title">{t.yours}</h2>
      <blockquote dir="auto">{quoted(short ?? words)}</blockquote>
      <p>{name ? t.publishedAs(agencyName, name) : t.onlyFor(agencyName)}</p>
      {proposal && permission !== 'private' && (
        <form method="post" action={`${path}/short`} class="card stack-small">
          <p>{t.shorter(agencyName)}</p>
          <blockquote dir="auto">{quoted(proposal)}</blockquote>
          <input type="hidden" name="short" value={proposal} />
          <div class="actions">
            <button type="submit" name="answer" value="yes" class="button">
              {t.useShorter}
            </button>
            <button type="submit" name="answer" value="no" class="button button-light">
              {t.keep}
            </button>
          </div>
        </form>
      )}
      <details open={failed !== undefined}>
        <summary>{t.change}</summary>
        <TestimonialForm
          path={path}
          agencyName={agencyName}
          person={testimonial}
          words={failed?.values.words ?? words}
          permission={(failed?.values.use as Permission | undefined) ?? permission}
          error={failed?.errors.words}
          isNew={false}
        />
      </details>
    </>
  );
};

interface SectionProps {
  view: TestimonialView;
  projectId: string;
  agencyName: string;
  person: { personName: string; company: string };
  failed?: FailedForm;
}

/** For a customer: the one question at the end, or what they answered. */
export const TestimonialSection = (props: SectionProps) => {
  const { view, projectId, agencyName, person } = props;
  const t = useWords().testimonials;
  const path = `/projects/${projectId}/testimonial`;
  const failed = props.failed?.form === 'testimonial' ? props.failed : undefined;
  return (
    <section
      id="testimonial"
      class="card card-tint stack-small testimonial"
      aria-labelledby="testimonial-title"
    >
      {view.kind === 'given' ? (
        <Given path={path} agencyName={agencyName} testimonial={view.testimonial} failed={failed} />
      ) : (
        <>
          <h2 id="testimonial-title">{t.question}</h2>
          {view.kind === 'sign in' ? (
            <a href={path}>{t.signIn}</a>
          ) : (
            <TestimonialForm
              path={path}
              agencyName={agencyName}
              person={person}
              words={failed?.values.words}
              permission={(failed?.values.use as Permission | undefined) ?? 'private'}
              error={failed?.errors.words}
              isNew
            />
          )}
        </>
      )}
    </section>
  );
};

/** For the owner: the shorter text that has an error. */
export interface FailedShort {
  id: string;
  value: string;
  error: string;
}

const PERMISSION_TEXT: Record<Permission, string> = {
  full: 'You can publish it with the name and the company',
  first: 'You can publish it only with the first name',
  private: 'Private. Only you can read it',
};

interface ItemProps {
  testimonial: OwnerTestimonial;
  timeZone: string;
  failed?: FailedShort;
}

const TestimonialItem = ({ testimonial, timeZone, failed }: ItemProps) => {
  const { id, words, short, proposal, permission, permissionAt, project } = testimonial;
  const facts = describeFacts(testimonial.facts);
  const path = `/testimonials/${id}`;
  const text = quoted(short ?? words);
  const since = new Date(permissionAt * 1000).toLocaleDateString('en-US', {
    timeZone,
    dateStyle: 'medium',
  });
  return (
    <article class="home-item stack-small testimonial">
      <blockquote dir="auto">{text}</blockquote>
      <p>
        <strong>
          {testimonial.personName}, {testimonial.company}
        </strong>
        <br />
        <a href={`/projects/${project.id}`}>{project.name}</a>
        {facts && `. ${facts}`}
      </p>
      <p class="small">
        {PERMISSION_TEXT[permission]}, since {since}.
      </p>
      {short && <p class="small">Your customer approved this shorter text. In full: {words}</p>}
      {proposal && (
        <p class="small">Your customer has not answered yet about this shorter text: {proposal}</p>
      )}
      {permission !== 'private' && (
        <label class="check">
          <input
            type="checkbox"
            name="testimonial"
            value={id}
            checked={testimonial.isOnHome}
            form={HOME_FORM}
          />
          <strong>On your home page</strong>
        </label>
      )}
      <div class="row-tools">
        {permission !== 'private' && (
          <>
            <button
              type="button"
              class="link-button"
              data-copy={`${text} ${nameFor(testimonial, permission)}`}
              hidden
            >
              Copy text
            </button>
            <a href={`${path}/picture`} class="tool-link">
              Make a picture
            </a>
          </>
        )}
        {permission !== 'private' && testimonial.userId && (
          <details open={failed !== undefined}>
            <summary>Shorten</summary>
            <form method="post" action={`${path}/short`} class="stack-small">
              <Field
                label="Shorter text"
                hint="You can only leave words out. Your customer must approve it before you see it here."
                name="short"
                rows={3}
                value={failed?.value ?? proposal ?? words}
                error={failed?.error}
              />
              <div class="actions">
                <button type="submit" class="button">
                  Ask your customer
                </button>
              </div>
            </form>
          </details>
        )}
        <details>
          <summary>Delete</summary>
          <form method="post" action={`${path}/remove`} class="stack-small">
            <p class="small">Dayline does not ask this person again.</p>
            <div class="actions">
              <button type="submit" class="button button-danger">
                Delete this testimonial
              </button>
            </div>
          </form>
        </details>
      </div>
      <p class="small" aria-live="polite" data-copied />
    </article>
  );
};

/** The checkboxes stand between other forms, so they name their own one. */
const HOME_FORM = 'home-testimonials';

interface ListProps {
  testimonials: OwnerTestimonial[];
  timeZone: string;
  failed?: FailedShort;
}

export const TestimonialList = ({ testimonials, timeZone, failed }: ListProps) => (
  <>
    <p>
      When you mark a project as finished, its page asks your customer one time how it was to work
      with you. They decide if you can publish the answer, and they can take it back.
    </p>
    {testimonials.length === 0 && <p>There are no testimonials yet.</p>}
    {testimonials.map((testimonial) => (
      <TestimonialItem
        testimonial={testimonial}
        timeZone={timeZone}
        failed={failed?.id === testimonial.id ? failed : undefined}
      />
    ))}
    {testimonials.some(({ permission }) => permission !== 'private') && (
      <form method="post" action="/home/testimonials" id={HOME_FORM} class="actions">
        <button type="submit" class="button">
          Save
        </button>
      </form>
    )}
    <script type="module" src="/copy.js" />
  </>
);
