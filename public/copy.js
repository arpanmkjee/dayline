// Without this script, people select the link and copy it by hand.
for (const button of document.querySelectorAll('[data-copy]')) {
  const panel = button.closest('section');
  const input = panel.querySelector('input');
  const message = panel.querySelector('[data-copied]');
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      message.textContent = 'Link copied.';
    } catch {
      input.select();
      message.textContent = 'The link is selected. Copy it with your keyboard.';
    }
  });
}
