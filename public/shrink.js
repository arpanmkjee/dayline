const MAX_SIDE = 2000;
const SMALL = 1024 * 1024;

/**
 * Makes large pictures smaller before the upload. A photo is always written
 * again, because the original can contain the place where it was taken.
 */
export async function shrink(file) {
  if (file.type === 'image/gif') return file;
  let picture;
  try {
    picture = await createImageBitmap(file);
  } catch {
    return file; // The server explains which kinds it accepts.
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const isSmall = scale === 1 && file.size <= SMALL;
  if (isSmall && ['image/png', 'image/webp'].includes(file.type)) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  const type = ['image/png', 'image/webp'].includes(file.type) ? 'image/webp' : 'image/jpeg';
  return (await new Promise((done) => canvas.toBlob(done, type, 0.85))) ?? file;
}
