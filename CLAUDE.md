# visuals-by-rh.github.io

Portfolio of Regula Huber (graphic, digital, photo, video work).
Design proposal: https://claude.ai/artifact/Hv2pcb1JzeR6Cdmju54PZf

## Stack

- Plain HTML, CSS and vanilla JS. No framework, no build step, no npm.
- Hosted on GitHub Pages from the repo root: pushing to the default branch deploys.
- `.nojekyll` keeps GitHub Pages from running Jekyll.
- Fonts from Google Fonts: Space Grotesk (headings), Inter (body).

## Layout

- `index.html` – the homepage. English copy lives here.
- `graphic/`, `digital/`, `photo/`, `video/` – one `index.html` per category: filters and gallery. Their header and footer are copies of the homepage's; keep all pages in sync.
  - Graphic filters: `branding print`
  - Digital filters: `websites social-media animations games`
  - Photo filters: `portraits branding events wedding sport fashion`
  - Video filters: `portraits branding events wedding sport`
- `<category>/<project>/index.html` – one page per project (e.g. `photo/beauty-meets-nature/`). Same header and footer copy; paths start with `../../`.
- `digital/wenurse/` – the game WeNurse (standalone, German; own `style.css` and `js/`). Three.js and MediaPipe Pose are copied into `vendor/`; the camera image never leaves the browser. Levels and difficulty: `js/levels.js`, body-tracking thresholds: `js/motion.js`.
- `assets/` – images, one folder per category and one subfolder per project:
  - `assets/photography/<project_name>/` – photos, e.g. `assets/photography/liquids_atelier/photography_branding_liquids_atelier_01.jpg`
  - `assets/graphic/`, `assets/digital/`, `assets/video/` – same pattern, files named `<category>_<tag>_<project_name>_NN.jpg` (video: cover images only, videos stay on Vimeo). Each has a README with its tags.
- `css/style.css` – all styles; colors and sizes as variables on `:root`.
- `js/main.js` – shared by all pages: carousel (homepage only), filters (category pages), lightbox (Graphic page: `.gallery-zoom` images open big on click), EN/DE toggle (German strings live here).

The homepage shows one card per category in an arched row (2×2 on phones); each card links to its category page and is labelled with a corner tab in the hero colour (`.tab.tab-br`, `--tab-bg: var(--hero)`). One card is highlighted (raised) and described below; drag/swipe, hover and Tab move the highlight.

Below it, **Highlights** shows one tile per category in four sizes on a staggered grid (`.hl-1`…`.hl-4`); a tile's image goes in `<img class="work-img">` and should match that tile's shape (in order: Photo 1:1, Video 16:9, Graphic 1:1, Digital 4:5).

Elements with `data-i18n="key"` get their text swapped; `data-i18n-aria="key"` swaps `aria-label`.
Add a key to both the HTML (English) and the `de` dictionary in `js/main.js`.

When changing `css/style.css` or `js/main.js`, bump the `?v=` number on their links in every page's `index.html` so browsers don't keep the old file.

## Adding a photo

1. Resize to about 1600px on the long side, JPEG, under 400 KB.
2. Upload it to its project folder, e.g. `assets/photography/summer_wedding/photography_wedding_summer_wedding_01.jpg`.
3. In `photo/index.html`, copy a `<figure class="shot">` block inside `.gallery` and set `src`, `alt`, `width` and `height` (the image's real pixel size).
4. Set `data-tags` to one or more of that page's filter keys (listed above), separated by spaces. A photo with several tags shows under each of those filters.

Photos appear in the order they're listed. A new filter needs a button in `.filters` (`data-filter` + `data-i18n`) and a German label in `js/main.js`.

## Adding a Vimeo video

On a category page, add a figure at the top of `.gallery` (see the logo animation on `graphic/index.html`):
`<figure class="shot shot-video" data-tags="…"><div class="video-frame"><iframe src="https://player.vimeo.com/video/<ID>?dnt=1&amp;title=0&amp;byline=0&amp;portrait=0" title="…" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div></figure>`.
Add `<figcaption>Title</figcaption>` after the `.video-frame` to show a title below the video (see `video/index.html`). Videos span the full gallery width; `.video-frame` is 16:9 (give it another `aspect-ratio` for square or vertical videos). `dnt=1` keeps Vimeo from setting tracking cookies.
On the Graphic page videos sit in one gallery column like the images: add `is-small` to the figure (`shot shot-video is-small`).
On the Video page the gallery is a collage (`.gallery.video-grid`, 12 columns): give each video figure a position class — `v-left`, `v-left-in`, `v-mid`, `v-right` for wide videos, `v-tall` (plus `is-tall` on its `.video-frame`) for upright 9:16 videos.

## Adding a project page

1. Copy the folder `photo/beauty-meets-nature/` into the right category and rename it (lowercase with dashes, e.g. `photo/summer-wedding/`).
2. In the copy, change `<title>`, the `<h1>`, the tag list (each tag is a link to `../#<filter>`, so it opens the category page with that filter), the intro text, year, location and the `<figure>` photos. Photos sit in a 2-column grid (1 on phones); add `is-wide` to a figure to make it span both columns.
3. On the category page, wrap that photo's `<img>` in `<a href="summer-wedding/" class="shot-link">` and add the "More" tab and hidden title, as on the first photo.

Project titles get a German version (`data-i18n="title…"` on the `<h1>` and on the hidden title on the category page) unless they're names (e.g. Liquids Atelier, Ama, Inala). Intro text needs a `data-i18n` key with a German version in `js/main.js`. For several paragraphs, wrap them in `<div class="project-text">` (see `photo/massage/`); keep links outside the translated `<span>` so switching language doesn't remove them.

## Preview locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Branches

- Clean, readable branch names that say what the branch does, e.g. `add-homepage`, `fix-mobile-nav`.

## Commits

- Concise and atomic: one logical change per commit.
- Subject line only: no description/body.
- No attribution: no `Co-Authored-By`, no session links or other trailers.

## Plans

Every plan must include:

- Success criteria.
- Failure criteria.
- An estimate of expected changed lines of code (per file and total).
