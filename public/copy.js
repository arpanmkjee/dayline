// Copies the text of the button, or the link next to it. Without this script,
// people select the text and copy it by hand.
for (const button of document.querySelectorAll('[data-copy]')) {
  const panel = button.closest('section, article');
  const input = button.dataset.copy ? null : panel.querySelector('input');
  const message = panel.querySelector('[data-copied]');
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy || input.value);
      message.textContent = input ? 'Link copied.' : 'Text copied.';
    } catch {
      if (!input) {
        message.textContent = 'The text was not copied. Select it, and copy it with your keyboard.';
        return;
      }
      input.select();
      message.textContent = 'The link is selected. Copy it with your keyboard.';
    }
  });
}
