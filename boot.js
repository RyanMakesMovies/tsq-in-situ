// Small on purpose: the 3D code and the video are only fetched after Launch.
const $ = id => document.getElementById(id);
const launch = $('launch'), msg = $('msg'), prog = $('prog');
const intro = msg.textContent;

const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function download(url, onProgress) {
  const res = await fetch(url).catch(() => { throw new Error('The video could not be loaded. Check your connection and try again.'); });
  if (!res.ok) throw new Error(`The video could not be loaded (${res.status}).`);
  const total = +res.headers.get('content-length') || 0;
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (total) onProgress(Math.min(got / total, 1));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

// Encrypted clips are [12-byte IV][AES-GCM data]. The key lives after the # in
// the embed URL, which browsers never send to the server.
async function decrypt(data) {
  const k = new URLSearchParams(location.hash.slice(1)).get('k');
  const denied = new Error('This preview is private. Please open it from the portfolio page.');
  if (!k) throw denied;
  try {
    const key = await crypto.subtle.importKey('raw', fromB64(k), 'AES-GCM', false, ['decrypt']);
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
  } catch { throw denied; }
}

launch.onclick = async () => {
  launch.hidden = true; prog.hidden = false; prog.value = 0;
  msg.textContent = 'Loading the scene and video.';
  try {
    const { clips, start } = await (await fetch('media/manifest.json', { cache: 'no-cache' })).json();
    const cache = {};
    const load = (i, onProgress = () => {}) => cache[i] ??= (async () => {
      const c = clips[i], raw = await download(`media/${c.file}?v=${c.version}`, onProgress);
      return URL.createObjectURL(new Blob([c.encrypted ? await decrypt(raw) : raw], { type: 'video/mp4' }));
    })().catch(e => { delete cache[i]; throw e; });
    // ?clip=<id> in the URL overrides the opening clip set in the manifest.
    const find = id => clips.findIndex(c => c.id === id);
    const asked = find(new URLSearchParams(location.search).get('clip'));
    const first = asked >= 0 ? asked : Math.max(0, find(start));
    const [app, url] = await Promise.all([import(`./app.js${new URL(import.meta.url).search}`), load(first, p => { prog.value = p; })]);
    await app.start({ clips, first, url, load });
    $('splash').hidden = true; $('ui').hidden = false;
  } catch (e) {
    console.error(e);
    msg.textContent = e.message || 'Something went wrong while loading.';
    launch.textContent = 'Try again';
    launch.hidden = false; prog.hidden = true;
    return;
  }
  msg.textContent = intro;
};
