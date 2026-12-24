import { LANGUAGES, useWords } from '../i18n';
import { Field } from '../ui/field';
import type { Settings } from './repository';

/** For a customer: their language, and how often they get emails. */
export const SettingsForm = ({ settings, action }: { settings: Settings; action: string }) => {
  const t = useWords().settings;
  const choice = (value: string, label: string, checked: boolean) => (
    <label class="check">
      <input type="radio" name="emails" value={value} checked={checked} />
      <strong>{label}</strong>
    </label>
  );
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
          {choice('each', t.each, !settings.weekly)}
          {choice('weekly', t.weekly, settings.weekly)}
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
