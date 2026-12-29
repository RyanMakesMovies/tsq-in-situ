# Times Square corner preview

An embeddable 3D wireframe of W 45th St and Broadway, with video playing in sync
across two LED screens. There is no build step.

## Add or replace a video

Needs Node and ffmpeg. Export the panels at any size with the right shape
(left 2352x1142, right 1630x1142), as mp4 or mov, then run:

    node tools/prepare-video.mjs "Video 04 (Name)" path/to/left.mp4 path/to/right.mp4

The first part is the name shown in the Content menu. Reusing a name replaces
that video. A single combined clip (3982x1142, or 1992x572) also works.

The tool writes an encrypted `.bin` file to `media/`, updates
`media/manifest.json`, and saves your embed code to `PRIVATE-embed.html`. All
videos share one key, so the embed code does not change.

In `media/manifest.json` you can reorder or remove menu items, and set `start`
to the `id` of the video that opens first. Adding `?clip=<id>` before the `#` in
the URL opens a specific video.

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
- To revoke old links, delete `PRIVATE-embed.html`, run the tool again for
  every video and paste the new embed code. Clips already in git history still open with the old key.

## Changing the code

After editing any `.js` or `.css` file, raise the two `v=` numbers in
`index.html`. Otherwise browsers may mix cached old files with new ones. Adding
videos does not need this.

## Adjust the scene

Viewpoints, screen size and walking speed are at the top of `app.js`, in feet
from the building corner.

To fine-tune a view, open the debug panel: press the backtick key (left of 1),
or add `?dev` before the `#` in the URL. Pick the view, walk to the better spot
(hold Shift with WASD or the arrow keys to move slowly), then press "Copy view"
and paste the line over the matching one in `VIEWS`.

`tools/make_test_pattern.py` made the test clip (needs Pillow).
three.js is bundled in `vendor/` under its MIT licence.
