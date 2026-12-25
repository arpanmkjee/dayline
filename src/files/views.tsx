import { useWords } from '../i18n';
import type { StoredFile } from './repository';
import { describeSize, isPdf, MAX_FILE_SIZE } from './rules';

interface RowProps {
  projectPath: string;
  file: StoredFile;
}

export const FileRow = ({ projectPath, file }: RowProps) => {
  const t = useWords();
  const path = `${projectPath}/files/${file.id}`;
  return (
    <div class="row">
      <span>
        {isPdf(file) ? (
          <a href={`${path}/view`} class="file-name" target="_blank" rel="noopener">
            <bdi>{file.name}</bdi>
            <span class="visually-hidden"> {t.plan.newTab}</span>
          </a>
        ) : (
          <bdi class="file-name">{file.name}</bdi>
        )}
        <small dir="ltr">{describeSize(file.size)}</small>
      </span>
      <a href={path} class="row-end">
        {t.plan.download}
        <span class="visually-hidden"> {file.name}</span>
      </a>
    </div>
  );
};

/** The script sends the file, because a plain form costs too much computing time. */
export const UploadForm = ({ projectPath }: { projectPath: string }) => (
  <details>
    <summary>Upload a file</summary>
    <form
      method="post"
      action={`${projectPath}/files`}
      class="stack"
      data-upload={`${projectPath}/files`}
      data-max-size={MAX_FILE_SIZE}
    >
      <div class="field">
        <label>
          <span>File, up to 20 MB</span>
          <input type="file" name="file" class="input" aria-describedby="upload-message" required />
        </label>
        <p id="upload-message" class="error" role="alert" />
      </div>
      <p class="small">Your customer can open and download it.</p>
      <button type="submit" class="button button-light" disabled>
        Upload file
      </button>
      <noscript>Turn on JavaScript to upload a file.</noscript>
    </form>
    <script type="module" src="/upload.js" />
  </details>
);
