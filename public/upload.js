import { shrink } from '/shrink.js';

// Sends the chosen file as it is, and only a picture for everyone gets smaller. The server can then store it without reading
// it, which keeps the work within the limits of the free plan.
function prepare(form) {
  const input = form.elements.file;
  const button = form.querySelector('button');
  const message = form.querySelector('[role="alert"]');
  const label = button.textContent;
  const maxSize = Number(form.dataset.maxSize);

  button.disabled = false;
  input.addEventListener('change', () => {
    message.textContent = '';
  });

  form.addEventListener('submit', async (event) => {
    let [file] = input.files;
    // Without a file, the form has a link, and the browser sends it.
    if (!file) return;
    event.preventDefault();
    message.textContent = '';
    if ('picture' in form.dataset) file = await shrink(file);
    if (file.size > maxSize) {
      message.textContent = `This file is too large. The limit is ${maxSize / 1024 / 1024} MB.`;
      return;
    }
    button.disabled = true;
    button.textContent = 'Uploading…';
    try {
      const headers = {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name),
      };
      const { number } = form.elements;
      if (number) headers['X-Invoice-Number'] = encodeURIComponent(number.value);
      const response = await fetch(form.dataset.upload, { method: 'POST', headers, body: file });
      if (response.status === 201) {
        const next = new URL(response.headers.get('Location'), location.href);
        // With the same address and a "#", the browser would only scroll.
        const isSame = next.pathname + next.search === location.pathname + location.search;
        location.assign(next);
        if (isSame && next.hash) location.reload();
        return;
      }
      message.textContent = response.headers.get('Content-Type')?.startsWith('text/plain')
        ? await response.text()
        : 'The file was not uploaded. Load the page again and retry.';
    } catch {
      message.textContent = 'The file was not uploaded. Check your connection and try again.';
    }
    button.disabled = false;
    button.textContent = label;
  });
}

for (const form of document.querySelectorAll('form[data-upload]')) prepare(form);
