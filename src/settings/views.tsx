import { LANGUAGES, useWords } from '../i18n';
import { Checkbox, Field } from '../ui/field';
import { EMAIL_EVENTS } from './emails';
import type { Settings } from './repository';

/** For a customer: their language, and how often they get emails. */
export const SettingsForm = ({ settings, action }: { settings: Settings; action: string }) => {
  const t = useWords().settings;
  return (
    <>
      <div class="stack-small">
        <h1>{t.title}</h1>
        <p>{t.for(settings.email)}</p>
      </div>
      <form method="post" action={action} class="card stack narrow">
        <Field label={t.language} name="language">
          {Object.entries(LANGUAGES).map(([value, name]) => (
            <option value={value} lang={value} selected={value === (settings.language ?? 'en')}>
              {name}
            </option>
          ))}
        </Field>
        <fieldset class="choices">
          <legend>{t.emails}</legend>
          {EMAIL_EVENTS.map((event) => (
            <Checkbox label={t.events[event]} name={event} checked={settings.emails[event]} />
          ))}
          <p class="small">{t.hint}</p>
        </fieldset>
        <div class="actions">
          <button type="submit" class="button">
            {t.save}
          </button>
        </div>
      </form>
    </>
  );
};

/** On a phone, the top of the page has no space for this. */
export const SignOut = ({ name }: { name: string }) => (
  <form method="post" action="/sign-out" class="actions phone-only">
    <bdi>{name}</bdi>
    <button type="submit" class="link-button">
      {useWords().frame.signOut}
    </button>
  </form>
);
