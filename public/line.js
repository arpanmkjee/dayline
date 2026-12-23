// On small screens the line of days scrolls. Start with today in the middle.
for (const line of document.querySelectorAll('.line')) {
  const today = line.querySelector('.line-today');
  if (today) line.scrollLeft = today.offsetLeft + today.offsetWidth / 2 - line.clientWidth / 2;
}
