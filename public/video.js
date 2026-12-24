// A video loads from YouTube or Loom only after a click. Without this script,
// the picture is a link to the video.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[data-player]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const player = document.createElement('iframe');
  player.className = 'video';
  player.title = link.textContent.trim().replace(/^Play video/, 'Video');
  player.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
  // YouTube refuses to play when it does not know which website shows the video.
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  player.src = link.dataset.player;
  link.replaceWith(player);
  player.focus();
});

// Without a picture from the provider, the plain background is enough.
const hideBroken = (picture) => {
  if (picture.matches?.('.video img')) picture.hidden = true;
};
document.addEventListener('error', (event) => hideBroken(event.target), true);
for (const picture of document.images) {
  if (picture.complete && picture.naturalWidth === 0) hideBroken(picture);
}
