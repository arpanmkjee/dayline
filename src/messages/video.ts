export const VIDEO_PROVIDERS = { youtube: 'YouTube', loom: 'Loom' } as const;

export type VideoProvider = keyof typeof VIDEO_PROVIDERS;

export interface Video {
  provider: VideoProvider;
  id: string;
}

const YOUTUBE_ID = /^[\w-]{11}$/;
const LOOM_ID = /^[0-9a-f]{32}$/;

export const isVideo = (provider: string, id: string): boolean =>
  (provider === 'youtube' && YOUTUBE_ID.test(id)) || (provider === 'loom' && LOOM_ID.test(id));

/** Finds the video in a link that people copy from YouTube or Loom. */
export function videoIn(url: string): Video | null {
  if (!URL.canParse(url)) return null;
  const { hostname, pathname, searchParams } = new URL(url);
  const host = hostname.replace(/^(www|m)\./, '');
  const [first = '', second = ''] = pathname.split('/').filter(Boolean);
  if (host === 'youtu.be' || host === 'youtube.com') {
    const id =
      host === 'youtu.be'
        ? first
        : first === 'watch'
          ? (searchParams.get('v') ?? '')
          : ['shorts', 'live', 'embed'].includes(first)
            ? second
            : '';
    return YOUTUBE_ID.test(id) ? { provider: 'youtube', id } : null;
  }
  if (host === 'loom.com' && ['share', 'embed'].includes(first)) {
    // Loom can put the title of the video before the id.
    const id = second.slice(-32);
    return LOOM_ID.test(id) ? { provider: 'loom', id } : null;
  }
  return null;
}

/** The player, without cookies before the video starts. */
export const playerOf = ({ provider, id }: Video) =>
  provider === 'youtube'
    ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`
    : `https://www.loom.com/embed/${id}?autoplay=1`;

/** The hosts of the players, for the security policy of the pages. */
export const PLAYER_HOSTS = ['https://www.youtube-nocookie.com', 'https://www.loom.com'];

const DAY = 24 * 60 * 60;
const cached = { cf: { cacheEverything: true, cacheTtl: DAY } } as const;

async function pictureAddress({ provider, id }: Video): Promise<string | null> {
  if (provider === 'youtube') return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  const share = encodeURIComponent(`https://www.loom.com/share/${id}`);
  const answer = await fetch(`https://www.loom.com/v1/oembed?url=${share}`, cached);
  if (!answer.ok) return null;
  const { thumbnail_url: address } = await answer.json<{ thumbnail_url?: unknown }>();
  if (typeof address !== 'string' || !URL.canParse(address)) return null;
  const { protocol, hostname } = new URL(address);
  return protocol === 'https:' && hostname.endsWith('.loom.com') ? address : null;
}

/**
 * Gets the picture of a video for the visitor. The provider sees only the
 * server of Dayline, so it learns nothing about the visitor before a click.
 */
export async function fetchPicture(video: Video): Promise<Response | null> {
  const address = await pictureAddress(video);
  if (!address) return null;
  const picture = await fetch(address, { ...cached, redirect: 'manual' });
  const type = picture.headers.get('Content-Type') ?? '';
  return picture.ok && /^image\/(jpeg|png|gif|webp)$/.test(type) ? picture : null;
}
