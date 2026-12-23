// The line of days works without this script: each day is a link that loads the
// page again with that day picked. The script picks the day without a reload.
for (const panel of document.querySelectorAll('.line-panel')) {
  const line = panel.querySelector('.line');
  const [title, text] = panel.querySelector('.line-detail').children;

  // On small screens the line scrolls. Start with the picked day in the middle.
  const picked = line.querySelector('[aria-current]')?.closest('li');
  if (picked) {
    line.scrollLeft = picked.offsetLeft + picked.offsetWidth / 2 - line.clientWidth / 2;
  }

  line.addEventListener('click', (event) => {
    const day = event.target.closest('a');
    if (!day || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    line.querySelector('[aria-current]')?.removeAttribute('aria-current');
    day.setAttribute('aria-current', 'true');
    title.textContent = day.dataset.title;
    text.textContent = day.dataset.text;
  });
}
