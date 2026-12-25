// The line of days works without this script: each day is a link that loads the
// page again with that day picked. The script picks the day without a reload,
// also when a finger or the mouse slides along the line.
for (const panel of document.querySelectorAll('.line-panel')) {
  const line = panel.querySelector('.line ol');
  const detail = panel.querySelector('.line-detail');
  const [title, text] = detail.children;

  function pick(day) {
    detail.hidden = false;
    const picked = line.querySelector('[aria-current]');
    if (day === picked) return;
    picked?.removeAttribute('aria-current');
    day.setAttribute('aria-current', 'true');
    title.textContent = day.dataset.title;
    text.textContent = day.dataset.text;
  }

  line.addEventListener('click', (event) => {
    const day = event.target.closest('a');
    if (!day || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    pick(day);
  });

  line.addEventListener('pointermove', (event) => {
    if (event.buttons !== 1) return;
    const { left, width } = line.getBoundingClientRect();
    const share = (event.clientX - left) / width;
    const days = line.querySelectorAll('a');
    const index = Math.floor(
      (getComputedStyle(line).direction === 'rtl' ? 1 - share : share) * days.length,
    );
    pick(days[Math.min(Math.max(index, 0), days.length - 1)]);
  });
  // A mouse would drag the link of the day instead.
  line.addEventListener('dragstart', (event) => event.preventDefault());
}
