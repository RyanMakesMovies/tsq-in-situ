// Turns your exported clip(s) into the encrypted file the preview plays.
//   node tools/prepare-video.mjs left.mp4 right.mp4
//   node tools/prepare-video.mjs combined.mp4
// Needs ffmpeg on the PATH. Writes media/clip.bin and media/manifest.json, and
// saves your embed code (with the secret key) to PRIVATE-embed.html.
import { spawnSync } from 'node:child_process';
import { randomBytes, createCipheriv, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const die = m => { console.error(m); process.exit(1); };
if (args.length < 1 || args.length > 2) die('Usage: node tools/prepare-video.mjs left.mp4 right.mp4   (or one combined file)');
for (const f of args) if (!existsSync(f)) die(`File not found: ${f}`);

const probe = f => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', f], { encoding: 'utf8' });
  if (r.error) die('ffprobe was not found. Install ffmpeg first.');
  if (r.status) die(r.stderr);
  const j = JSON.parse(r.stdout), s = j.streams[0]; if (!s) die(`No video in ${f}`);
  return { w: s.width, h: s.height, d: +j.format.duration };
};
const info = args.map(probe);
const ratios = args.length === 2 ? [2352 / 1142, 1630 / 1142] : [3982 / 1142];
info.forEach((i, n) => {
  if (Math.abs(i.w / i.h / ratios[n] - 1) > .01) die(`${args[n]} is ${i.w}x${i.h}, which is the wrong shape for ${args.length === 2 ? ['the left panel (2352x1142)', 'the right panel (1630x1142)'][n] : 'a combined clip (3982x1142)'}.`);
});
if (info[1] && Math.abs(info[0].d - info[1].d) > .05) console.warn(`Warning: lengths differ (${info[0].d}s and ${info[1].d}s). The result stops at the shorter one.`);

const fit = (w, src, out) => `${src}scale=${w}:572:flags=lanczos,setsar=1${out}`;
const graph = args.length === 2
  ? `${fit(1176, '[0:v]fps=60,', '[l]')};${fit(816, '[1:v]fps=60,', '[r]')};[l][r]hstack=shortest=1,format=yuv420p[v]`
  : `[0:v]fps=60,split[a][b];${fit(1176, '[a]crop=iw*2352/3982:ih:0:0,', '[l]')};${fit(816, '[b]crop=iw*1630/3982:ih:iw*2352/3982:0,', '[r]')};[l][r]hstack,format=yuv420p[v]`;

const tmp = mkdtempSync(join(tmpdir(), 'preview-')), mp4 = join(tmp, 'clip.mp4');
try {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args.flatMap(f => ['-i', f]), '-filter_complex', graph, '-map', '[v]', '-an',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '19', '-maxrate', '14M', '-bufsize', '28M', '-g', '30', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
  if (r.status) die('ffmpeg failed.');
  const clip = readFileSync(mp4), privateFile = join(root, 'PRIVATE-embed.html');
  // Reuse the key, so replacing the video does not change the embed code.
  const old = existsSync(privateFile) && readFileSync(privateFile, 'utf8').match(/#k=([\w-]{43})/)?.[1];
  const key = old ? Buffer.from(old, 'base64url') : randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([iv, c.update(clip), c.final(), c.getAuthTag()]);
  if (data.length > 95e6) die('The result is over 95 MB, too big for GitHub. Use a shorter clip.');
  writeFileSync(join(root, 'media/clip.bin'), data);
  writeFileSync(join(root, 'media/manifest.json'), JSON.stringify({ file: 'clip.bin', encrypted: true, version: createHash('sha256').update(data).digest('hex').slice(0, 10) }, null, 2) + '\n');
  if (!old) writeFileSync(privateFile, `<!-- PRIVATE: contains the video key. Never commit this file. -->
<!-- Replace YOUR-NAME and YOUR-REPO, then paste into a Squarespace Code Block. -->
<iframe src="https://YOUR-NAME.github.io/YOUR-REPO/#k=${key.toString('base64url')}"
  title="Times Square corner preview" loading="lazy" allow="autoplay"
  style="width:100%;height:min(75vh,720px);min-height:480px;border:0;display:block"></iframe>
`);
  console.log(`Done: media/clip.bin (${(data.length / 1e6).toFixed(1)} MB). Embed code is in PRIVATE-embed.html${old ? ' (unchanged)' : ''}.`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
