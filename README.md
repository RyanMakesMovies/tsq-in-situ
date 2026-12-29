# Times Square corner preview

An embeddable 3D wireframe of W 45th St and Broadway, with one video playing in
sync across two LED screens. There is no build step.

## Add your video

Needs Node and ffmpeg. Export the panels at any size with the right shape
(left 2352x1142, right 1630x1142), as mp4 or mov, then run:

    node tools/prepare-video.mjs path/to/left.mp4 path/to/right.mp4

A single combined clip (3982x1142, or 1992x572) also works. The tool writes
`media/clip.bin` (encrypted), updates `media/manifest.json`, and saves your
embed code to `PRIVATE-embed.html`. Running it again keeps the same key, so the
embed code does not change.

## Put it online

1. Push this folder to a GitHub repository.
2. In Settings > Pages, deploy from the `main` branch, root folder.
3. In `PRIVATE-embed.html`, replace YOUR-NAME and YOUR-REPO.
4. Paste the iframe into a Code Block on the password-protected Squarespace page.

## How privacy works

The site and its code are public, but the video is AES-256 encrypted. The key is
only in the embed code (after the `#`, which is never sent to a server).

- Never commit `PRIVATE-embed.html` or the original clips. `.gitignore` blocks them.
- Anyone who can open the page can share the full-page link, which has the key.
- To revoke old links, delete `PRIVATE-embed.html`, run the tool again and paste
  the new embed code. Clips already in git history still open with the old key.

## Adjust the scene

Viewpoints, screen size and walking speed are at the top of `app.js`, in feet
from the building corner. Add `?dev` before the `#` in the URL to see your
current position while you walk; copy those numbers to move the sweet spot.

`tools/make_test_pattern.py` made the test clip (needs Pillow).
three.js is bundled in `vendor/` under its MIT licence.
