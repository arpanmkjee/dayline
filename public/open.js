// A link to an update, or to its question form, also opens the parts around it.
// Most browsers do this on their own.
function openTarget() {
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  let part = target?.closest('details');
  if (!part) return;
  for (; part; part = part.parentElement.closest('details')) part.open = true;
  target.scrollIntoView();
}
addEventListener('hashchange', openTarget);
openTarget();
