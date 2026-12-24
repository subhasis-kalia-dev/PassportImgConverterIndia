export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Identify an image by its own signature, because its name and type can be faked. */
export function imageType(data) {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (data.length > 8 && png.every((byte, i) => data[i] === byte)) {
    return { ext: 'png', mime: 'image/png' };
  }
  return null;
}

/** Simple in-memory upload limits. They are per server process and reset when it restarts. */
export function createLimiter({ perMinute, perDay, now = Date.now }) {
  const clients = new Map();
  let dayStart = now();
  let dayCount = 0;

  return function allow(client) {
    const time = now();
    if (time - dayStart >= 86_400_000) {
      dayStart = time;
      dayCount = 0;
    }
    for (const [key, hits] of clients) {
      const recent = hits.filter((hit) => time - hit < 60_000);
      if (recent.length) clients.set(key, recent);
      else clients.delete(key);
    }
    const hits = clients.get(client) ?? [];
    if (hits.length >= perMinute || dayCount >= perDay) return false;
    clients.set(client, [...hits, time]);
    dayCount += 1;
    return true;
  };
}

/** Browsers send Origin on cross-site posts, so other websites' pages can be refused. */
export function isSameSite(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}
