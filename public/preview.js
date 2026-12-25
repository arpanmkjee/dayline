// Shows the update as the customer sees it, while the agency writes it. The
// server makes the preview, so it always looks like the real update.
const form = document.querySelector('form[data-preview]');
const title = document.querySelector('[data-preview-title]');
const body = document.querySelector('[data-preview-body]');
const { empty } = title.dataset;

function showTitle() {
  title.textContent = form.elements.title.value.trim() || empty;
}
form.elements.title.addEventListener('input', showTitle);

let timer;
let latest = 0;
async function showBody() {
  latest += 1;
  const turn = latest;
  try {
    const fields = new URLSearchParams(new FormData(form));
    const response = await fetch(form.dataset.preview, { method: 'POST', body: fields });
    // An answer that arrives late must not replace a newer one.
    if (response.ok && turn === latest) body.innerHTML = await response.text();
  } catch {
    // The last preview stays. The text itself is safe in the form.
  }
}
form.addEventListener('input', (event) => {
  if (event.target.name !== 'body') return;
  clearTimeout(timer);
  timer = setTimeout(showBody, 300);
});

// Someone can type before this script is ready.
showTitle();
if (form.elements.body.value !== form.elements.body.defaultValue) showBody();
