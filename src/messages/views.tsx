import type { Image } from '../images/repository';
import { MAX_IMAGES } from '../images/rules';
import { Field } from '../ui/field';
import type { Message } from './form';
import { type Block, type Inline, readText } from './text';
import { playerOf, VIDEO_PROVIDERS } from './video';

const Parts = ({ parts }: { parts: Inline[] }) => (
  <>
    {parts.map((part) => {
      if (part.kind === 'bold') {
        return (
          <strong>
            <Parts parts={part.parts} />
          </strong>
        );
      }
      if (part.kind === 'link') {
        return (
          <a href={part.url} target="_blank" rel="noopener noreferrer nofollow">
            {part.text}
          </a>
        );
      }
      return part.text;
    })}
  </>
);

const BlockView = ({ block, videoPath }: { block: Block; videoPath: string }) => {
  if (block.kind === 'paragraph') {
    return (
      <p class="prose">
        <Parts parts={block.parts} />
      </p>
    );
  }
  if (block.kind === 'list') {
    const items = block.items.map((parts) => (
      <li>
        <Parts parts={parts} />
      </li>
    ));
    return block.ordered ? <ol class="prose">{items}</ol> : <ul class="prose">{items}</ul>;
  }
  const { video, url } = block;
  // Without scripts, this is a link to the video.
  return (
    <a
      href={url}
      class="video"
      target="_blank"
      rel="noopener noreferrer nofollow"
      data-player={playerOf(video)}
    >
      <img src={`${videoPath}/${video.provider}/${video.id}`} alt="" loading="lazy" />
      <span class="video-play">Play video from {VIDEO_PROVIDERS[video.provider]}</span>
    </a>
  );
};

const imagePath = (projectPath: string, { id }: Image) => `${projectPath}/images/${id}`;

interface ContentProps {
  projectPath: string;
  /** Where the pictures of the videos are. The public link has its own address for them. */
  videoPath?: string;
  message: Message;
}

/** The text of an update or a comment, with its videos and pictures. */
export const MessageContent = ({ projectPath, videoPath = '/videos', message }: ContentProps) => (
  <div class="message-content">
    {readText(message.body).map((block) => (
      <BlockView block={block} videoPath={videoPath} />
    ))}
    {message.images.length > 0 && (
      <div class={message.images.length === 1 ? 'pictures' : 'pictures pictures-many'}>
        {message.images.map((image) => (
          <a href={imagePath(projectPath, image)} target="_blank" rel="noopener">
            <img src={imagePath(projectPath, image)} alt={image.name} loading="lazy" />
          </a>
        ))}
      </div>
    )}
  </div>
);

interface EditorProps {
  projectPath: string;
  label: string;
  name: string;
  value?: string;
  images?: Image[];
  error?: string;
  rows: number;
  maxlength: number;
}

/** A text field with buttons for bold, lists, links and images. */
export const Editor = ({ projectPath, images = [], ...field }: EditorProps) => (
  <div class="editor" data-editor={`${projectPath}/images`} data-max-images={MAX_IMAGES}>
    <Field {...field} required={images.length === 0} />
    <ul class="attachments" aria-label="Images">
      {images.map((image) => (
        <li>
          <input type="hidden" name="image" value={image.id} />
          <img src={imagePath(projectPath, image)} alt={image.name} />
        </li>
      ))}
    </ul>
    <p class="error" role="alert" />
    <div class="toolbar" hidden>
      <button type="button" data-mark="bold">
        Bold
      </button>
      <button type="button" data-mark="list">
        List
      </button>
      <button type="button" data-mark="link">
        Link
      </button>
      <button type="button" data-mark="image">
        Add image
      </button>
      <input type="file" accept="image/*" multiple hidden />
    </div>
  </div>
);

/** The scripts for pages with messages. Each page needs them once. */
export const MessageScripts = ({ canWrite }: { canWrite: boolean }) => (
  <>
    <script type="module" src="/video.js" />
    {canWrite && <script type="module" src="/editor.js" />}
  </>
);
