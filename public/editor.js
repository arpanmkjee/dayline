// The buttons below a text field, and the upload of images. A message can still
// be written without this script, but then it cannot get new images.
const MAX_SIDE = 2000;
const SMALL = 1024 * 1024;

/**
 * Makes large pictures smaller before the upload. A photo is always written
 * again, because the original can contain the place where it was taken.
 */
async function shrink(file) {
  if (file.type === 'image/gif') return file;
  let picture;
  try {
    picture = await createImageBitmap(file);
  } catch {
    return file; // The server explains which kinds it accepts.
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const isSmall = scale === 1 && file.size <= SMALL;
  if (isSmall && ['image/png', 'image/webp'].includes(file.type)) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  const type = ['image/png', 'image/webp'].includes(file.type) ? 'image/webp' : 'image/jpeg';
  return (await new Promise((done) => canvas.toBlob(done, type, 0.85))) ?? file;
}

for (const editor of document.querySelectorAll('[data-editor]')) {
  const address = editor.dataset.editor;
  const maxImages = Number(editor.dataset.maxImages);
  const form = editor.closest('form');
  const text = editor.querySelector('textarea');
  const list = editor.querySelector('.attachments');
  const message = editor.querySelector('[role="alert"]');
  const chooser = editor.querySelector('input[type="file"]');
  let uploads = 0;

  const changed = () => {
    text.required = list.children.length === 0;
    text.dispatchEvent(new Event('input', { bubbles: true }));
  };

  function addRemoveButton(item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Remove';
    button.setAttribute('aria-label', `Remove ${item.querySelector('img').alt}`);
    button.addEventListener('click', () => {
      item.remove();
      changed();
      text.focus();
    });
    item.append(button);
  }

  function show({ id, name }) {
    const item = document.createElement('li');
    const field = Object.assign(document.createElement('input'), {
      type: 'hidden',
      name: 'image',
      value: id,
    });
    const picture = Object.assign(document.createElement('img'), {
      src: `${address}/${id}`,
      alt: name,
    });
    item.append(field, picture);
    addRemoveButton(item);
    list.append(item);
    changed();
  }

  // While an image is on its way, the message cannot be sent without it.
  function setBusy(change) {
    uploads += change;
    for (const button of form.querySelectorAll('button[type="submit"]')) {
      button.disabled = uploads > 0;
    }
    editor.toggleAttribute('data-busy', uploads > 0);
  }

  async function upload(file) {
    const name = file.name || 'image.png';
    const response = await fetch(address, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(name),
      },
      body: await shrink(file),
    });
    if (response.status === 201) {
      show(await response.json());
      return;
    }
    message.textContent = response.headers.get('Content-Type')?.startsWith('text/plain')
      ? await response.text()
      : 'The image was not added. Load the page again and retry.';
  }

  async function addImages(files) {
    message.textContent = '';
    setBusy(1);
    try {
      for (const file of files) {
        if (list.children.length >= maxImages) {
          message.textContent = `Use ${maxImages} images or fewer.`;
          break;
        }
        await upload(file);
      }
    } catch {
      message.textContent = 'The image was not added. Check your connection and try again.';
    }
    setBusy(-1);
  }

  const imagesIn = (data) =>
    [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));

  const marks = {
    bold() {
      const { selectionStart: start, selectionEnd: end } = text;
      const words = text.value.slice(start, end).trim() || 'bold text';
      text.setRangeText(`**${words}**`, start, end, 'end');
      text.setSelectionRange(start + 2, start + 2 + words.length);
    },
    list() {
      const start = text.value.lastIndexOf('\n', text.selectionStart - 1) + 1;
      const lines = text.value.slice(start, text.selectionEnd).split('\n');
      text.setRangeText(
        lines.map((line) => `- ${line}`).join('\n'),
        start,
        text.selectionEnd,
        'end',
      );
    },
    link() {
      const { selectionStart: start, selectionEnd: end } = text;
      const words = text.value.slice(start, end).trim() || 'words';
      text.setRangeText(`[${words}](https://)`, start, end, 'end');
      text.setSelectionRange(text.selectionEnd - 1, text.selectionEnd - 1);
    },
    image() {
      chooser.click();
    },
  };

  editor.querySelector('.toolbar').hidden = false;
  for (const button of editor.querySelectorAll('[data-mark]')) {
    button.addEventListener('click', () => {
      marks[button.dataset.mark]();
      if (button.dataset.mark === 'image') return;
      text.focus();
      changed();
    });
  }
  for (const item of list.children) addRemoveButton(item);
  chooser.addEventListener('change', async () => {
    const files = [...chooser.files];
    chooser.value = '';
    await addImages(files);
  });
  text.addEventListener('paste', (event) => {
    const files = imagesIn(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    addImages(files);
  });
  editor.addEventListener('dragover', (event) => event.preventDefault());
  editor.addEventListener('drop', (event) => {
    event.preventDefault();
    addImages(imagesIn(event.dataTransfer));
  });
}
