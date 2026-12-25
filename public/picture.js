// Draws the line of days as a picture, and saves or shares it. The picture has
// the size that social networks use for a link: 1200 by 630, drawn twice as large.
const WIDTH = 1200;
const HEIGHT = 630;
const EDGE = 72;
const HORIZON = 452;
const SUN = 78;
const INK = '#1b2140';
const SERIF = 'Fraunces, Georgia, serif';
const SANS = 'Figtree, "Segoe UI", system-ui, sans-serif';

const panel = document.querySelector('[data-picture]');
const facts = JSON.parse(panel.dataset.picture);
const canvas = panel.querySelector('canvas');
const message = panel.querySelector('[data-picture-message]');
const context = canvas.getContext('2d');

const isChecked = (name) => panel.querySelector(`[name="${name}"]`)?.checked === true;

function circle(x, y, radius, fill) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = fill;
  context.fill();
}

function setFont(weight, size, family) {
  context.font = `${weight} ${size}px ${family}`;
}

/** Shortens a text that is too wide for one line. */
function fit(text, width) {
  if (context.measureText(text).width <= width) return text;
  const letters = [...text];
  while (letters.length > 1 && context.measureText(`${letters.join('')}…`).width > width) {
    letters.pop();
  }
  return `${letters.join('').trimEnd()}…`;
}

function drawSky(sunX) {
  const sky = context.createLinearGradient(0, 0, 0, HORIZON);
  for (const [at, color] of facts.sky) sky.addColorStop(at, color);
  context.fillStyle = sky;
  context.fillRect(0, 0, WIDTH, HORIZON);
  for (const [x, y, radius] of facts.stars) {
    const alpha = facts.starLight;
    circle((x / 100) * WIDTH, (y / 200) * HORIZON, radius, `rgb(255 255 255 / ${alpha})`);
  }

  // Everything below the horizon is hidden, so the sun rises behind the line.
  context.save();
  context.beginPath();
  context.rect(0, 0, WIDTH, HORIZON);
  context.clip();
  const sunY = HORIZON * (1.07 - 0.34 * facts.progress ** 3);
  circle(sunX, sunY, SUN * 2.64, 'rgb(255 217 168 / 20%)');
  circle(sunX, sunY, SUN * 1.74, 'rgb(255 217 168 / 40%)');
  circle(sunX, sunY, SUN, '#fff1d6');
  context.translate(0, HORIZON - 76);
  context.scale(WIDTH / 1200, 76 / 90);
  for (const [path, color] of facts.hills) {
    context.fillStyle = color;
    context.fill(new Path2D(path));
  }
  context.restore();

  const water = context.createLinearGradient(0, HORIZON, 0, HEIGHT);
  water.addColorStop(0, facts.water);
  water.addColorStop(1, INK);
  context.fillStyle = water;
  context.fillRect(0, HORIZON, WIDTH, HEIGHT - HORIZON);
}

function drawLine(xOf) {
  context.fillStyle = '#fff';
  context.fillRect(0, HORIZON - 2, WIDTH, 4);
  const radius = Math.min(8, ((WIDTH - 2 * EDGE) / facts.dots) * 0.36);
  for (let dot = 0; dot < facts.dots; dot++) {
    if (facts.isTodayLit && dot === facts.past) continue;
    circle(xOf(dot), HORIZON, radius, '#fff');
    if (dot >= facts.past) circle(xOf(dot), HORIZON, radius * 0.7, '#3b3158');
  }
  if (!facts.isTodayLit) return;
  circle(xOf(facts.past), HORIZON, 27, 'rgb(255 122 61 / 35%)');
  circle(xOf(facts.past), HORIZON, 17, '#fff');
  circle(xOf(facts.past), HORIZON, 13, '#ff7a3d');
}

function drawWords() {
  const width = WIDTH - 2 * EDGE;
  context.fillStyle = '#fff';
  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';

  // The names stay out of the picture until the agency selects them.
  setFont(700, 28, SANS);
  const agency = fit(facts.agency, width);
  context.fillText(agency, EDGE, 88);
  if (isChecked('showCustomer') && facts.customer) {
    const agencyWidth = context.measureText(`${agency} `).width;
    setFont(400, 28, SANS);
    context.fillText(fit(`for ${facts.customer}`, width - agencyWidth), EDGE + agencyWidth, 88);
  }
  if (isChecked('showProject')) {
    setFont(500, 40, SANS);
    context.fillText(fit(facts.project, width), EDGE, 166);
  }

  let size = 140;
  let titleWidth;
  let detailWidth;
  do {
    size -= 4;
    setFont(600, size, SERIF);
    titleWidth = context.measureText(`${facts.title} `).width;
    setFont(600, size / 2, SERIF);
    detailWidth = context.measureText(facts.detail).width;
  } while (titleWidth + detailWidth > width && size > 40);
  setFont(600, size, SERIF);
  context.fillText(facts.title, EDGE, 296);
  setFont(600, size / 2, SERIF);
  context.fillText(facts.detail, EDGE + titleWidth, 296);

  setFont(400, 24, SANS);
  context.fillText(facts.note, EDGE, 566);
}

/** The lines of a text in the font that is set now. */
function wrap(text, width) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const line = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && context.measureText(line).width > width) lines.push(word);
    else lines[lines.length - 1] = line;
  }
  return lines.map((line) => fit(line, width));
}

/** The words of a customer, on a card like the one on the page. */
function drawQuote() {
  const top = 48;
  const height = 350;
  const inner = WIDTH - 2 * EDGE - 96;
  context.save();
  context.shadowColor = 'rgb(27 33 64 / 25%)';
  context.shadowBlur = 80;
  context.shadowOffsetY = 24;
  context.fillStyle = '#fff';
  context.beginPath();
  context.roundRect(EDGE, top, WIDTH - 2 * EDGE, height, 24);
  context.fill();
  context.restore();

  let size = 60;
  let lines;
  do {
    size -= 2;
    setFont(600, size, SERIF);
    lines = wrap(facts.quote, inner);
  } while (lines.length * size * 1.2 > height - 140 && size > 18);
  context.fillStyle = INK;
  context.textBaseline = 'alphabetic';
  // Arabic starts at the right side.
  const isRightToLeft = facts.quote.startsWith('«');
  context.direction = isRightToLeft ? 'rtl' : 'ltr';
  context.textAlign = 'start';
  const start = isRightToLeft ? EDGE + 48 + inner : EDGE + 48;
  lines.forEach((line, index) => {
    context.fillText(line, start, top + 40 + size + index * size * 1.2);
  });
  context.direction = 'ltr';
  setFont(700, 26, SANS);
  const person = fit(facts.person, inner);
  context.fillText(person, EDGE + 48, top + height - 40);
  const personWidth = context.measureText(`${person}  `).width;
  setFont(400, 26, SANS);
  if (facts.company && inner - personWidth > 40) {
    context.fillText(
      fit(facts.company, inner - personWidth),
      EDGE + 48 + personWidth,
      top + height - 40,
    );
  }

  context.fillStyle = '#fff';
  setFont(700, 28, SANS);
  context.fillText(fit(facts.agency, 760), EDGE, 528);
  setFont(400, 26, SANS);
  context.fillText(facts.facts, EDGE, 568);
}

function drawName() {
  context.textAlign = 'right';
  setFont(600, 32, SERIF);
  context.fillStyle = '#ff7a3d';
  context.fillText('.', WIDTH - EDGE, 566);
  const period = context.measureText('.').width;
  context.fillStyle = '#fff';
  context.fillText('Dayline', WIDTH - EDGE - period, 566);
}

function draw() {
  context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  const xOf = (dot) => EDGE + ((dot + 0.5) / facts.dots) * (WIDTH - 2 * EDGE);
  drawSky(xOf(Math.min(facts.past, facts.dots - 1)));
  drawLine(xOf);
  if (facts.quote) drawQuote();
  else drawWords();
  drawName();
}

// The name of the file says nothing about the customer either.
const fileName = `${`${facts.title} ${facts.detail}`
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')}.png`;

const makeFile = async () => {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return new File([blob], fileName, { type: 'image/png' });
};

panel.querySelector('[data-save]').addEventListener('click', async () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await makeFile());
  link.download = fileName;
  link.click();
  // Some browsers read the picture only after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  message.textContent = 'Picture saved.';
});

const share = panel.querySelector('[data-share]');
const sample = new File([], fileName, { type: 'image/png' });
share.hidden = !navigator.canShare?.({ files: [sample] });
share.addEventListener('click', async () => {
  try {
    await navigator.share({ files: [await makeFile()] });
  } catch (error) {
    if (error.name !== 'AbortError') {
      message.textContent = 'The picture was not shared. Save it, and share the file.';
    }
  }
});

panel.addEventListener('change', draw);
// A canvas does not wait for fonts on its own.
const words = Object.values(facts).filter((value) => typeof value === 'string');
await Promise.allSettled([
  document.fonts.load(`600 100px Fraunces`, words.join('')),
  ...[400, 500, 700].map((weight) => document.fonts.load(`${weight} 28px Figtree`, words.join(''))),
]);
draw();
panel.hidden = false;
