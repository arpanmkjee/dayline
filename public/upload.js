// Sends the chosen file as it is. The server can then store it without reading
// it, which keeps the work within the limits of the free plan.
const form = document.querySelector('form[data-upload]');
const input = form.elements.file;
const button = form.querySelector('button');
const message = form.querySelector('[role="alert"]');

button.disabled = false;
input.addEventListener('change', () => {
  message.textContent = '';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const [file] = input.files;
  message.textContent = '';
  if (file.size > Number(form.dataset.maxSize)) {
    message.textContent = 'This file is too large. The limit is 20 MB.';
    return;
  }
  button.disabled = true;
  button.textContent = 'Uploading…';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name),
      },
      body: file,
    });
    if (response.status === 201) {
      location.assign(response.headers.get('Location'));
      return;
    }
    message.textContent = response.headers.get('Content-Type')?.startsWith('text/plain')
      ? await response.text()
      : 'The file was not uploaded. Load the page again and retry.';
  } catch {
    message.textContent = 'The file was not uploaded. Check your connection and try again.';
  }
  button.disabled = false;
  button.textContent = 'Upload file';
});
