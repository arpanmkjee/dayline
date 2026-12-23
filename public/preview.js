// Shows the update as the customer sees it, while the agency writes it.
const form = document.querySelector('form[data-preview]');

for (const target of document.querySelectorAll('[data-preview-of]')) {
  const field = form.elements[target.dataset.previewOf];
  const show = () => {
    target.textContent = field.value.trim() || target.dataset.empty;
  };
  field.addEventListener('input', show);
  show();
}
