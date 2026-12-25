// The time of the freelancer now, and the hours when both people work. Without
// this script, the page shows the time at which it was opened.
const VISITOR = [9, 17];

/** The hours of a day as bars. They can go past midnight. */
function split(start, end) {
  const from = ((start % 24) + 24) % 24;
  const to = from + end - start;
  return to > 24
    ? [
        [from, 24],
        [0, to - 24],
      ]
    : [[from, to]];
}

function draw(bar, parts) {
  bar.replaceChildren(
    ...parts.map(([from, to]) => {
      const part = document.createElement('span');
      part.style.left = `${(from / 24) * 100}%`;
      part.style.width = `${((to - from) / 24) * 100}%`;
      return part;
    }),
  );
}

const hoursOf = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours + minutes / 60;
};

/** Hours from the clock of the visitor to the clock of the freelancer. */
function difference(now, zone) {
  const at = (options) => new Date(now.toLocaleString('en-US', options)).getTime();
  return Math.round((at({ timeZone: zone }) - at({})) / 900_000) / 4;
}

const place = document.querySelector('[data-zone]');
const { zone, from, to, locale } = place.dataset;

function showTime() {
  const time = new Date().toLocaleTimeString('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
  });
  place.querySelector('[data-time]').textContent = place.dataset.now.replace('{time}', time);
}
showTime();
setInterval(showTime, 20_000);

if (from) {
  const shift = difference(new Date(), zone);
  const owner = split(hoursOf(from) - shift, hoursOf(to) - shift);
  const shared = owner.reduce(
    (sum, [start, end]) =>
      sum + Math.max(0, Math.min(end, VISITOR[1]) - Math.max(start, VISITOR[0])),
    0,
  );
  const [none, one, many, same] = JSON.parse(place.dataset.words);
  const words =
    shared === 0 ? none : shared === 1 ? one : shared >= VISITOR[1] - VISITOR[0] ? same : many;
  const hours = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(shared);
  place.querySelector('[data-overlap]').textContent = words.replace('{hours}', hours);
  draw(place.querySelector('[data-bar="visitor"]'), [VISITOR]);
  draw(place.querySelector('[data-bar="owner"]'), owner);
  place.querySelector('[data-bars]').hidden = false;
}
