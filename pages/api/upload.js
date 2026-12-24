import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { IncomingForm } from 'formidable';
import { MAX_FILE_BYTES, createLimiter, imageType, isSameSite } from '@/lib/uploadRules.mjs';

export const config = {
  api: {
    bodyParser: false,
  },
};

const s3 = new S3Client({
  region: process.env.AWS_REGION,
  // Use only these two settings. Hosts such as Vercel can set their own AWS_SESSION_TOKEN,
  // which must not be mixed with this app's keys.
  ...(process.env.AWS_ACCESS_KEY_ID && {
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  }),
});

const allowUpload = createLimiter({
  perMinute: Number(process.env.UPLOADS_PER_MINUTE) || 5,
  perDay: Number(process.env.UPLOADS_PER_DAY) || 200,
});

// Behind a proxy, the visitor's address is the last one the proxy added.
// Only trust it if a proxy is really there, because the header can be faked.
// Vercel sets VERCEL=1 by itself.
const behindProxy = process.env.TRUST_PROXY === 'true' || process.env.VERCEL === '1';

function visitorAddress(req) {
  if (behindProxy) {
    const last = String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim();
    if (last) return last;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!isSameSite(req)) {
    return res.status(403).json({ error: 'Uploads are only allowed from this website.' });
  }
  if (!allowUpload(visitorAddress(req))) {
    return res.status(429).json({ error: 'Too many uploads. Please try again later.' });
  }

  const form = new IncomingForm({
    uploadDir: os.tmpdir(),
    maxFiles: 1,
    maxFileSize: MAX_FILE_BYTES,
    maxFields: 5,
    maxFieldsSize: 16 * 1024,
  });
  const saved = [];
  form.on('fileBegin', (_name, file) => saved.push(file.filepath));

  try {
    let file;
    try {
      const [, files] = await form.parse(req);
      file = files.file?.[0];
    } catch (err) {
      console.error('Upload could not be read:', err.message);
      return err.httpCode === 413
        ? res.status(413).json({ error: 'The photo is too large. The limit is 10 MB.' })
        : res.status(400).json({ error: 'The upload could not be read.' });
    }
    if (!file) return res.status(400).json({ error: 'No photo was uploaded.' });

    const body = await readFile(file.filepath);
    const type = imageType(body);
    if (!type) return res.status(415).json({ error: 'Please upload a JPEG or PNG photo.' });

    // A random name: it can't be guessed, and it doesn't reveal the original file name
    const key = `${randomUUID()}.${type.ext}`;
    await s3.send(new PutObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: type.mime,
    }));
    return res.status(200).json({ originalname: file.originalFilename, key });
  } catch (err) {
    console.error('Upload failed:', err);
    return res.status(500).json({ error: 'The photo could not be saved. Please try again.' });
  } finally {
    await Promise.all(saved.map((path) => rm(path, { force: true })));
  }
}
