# Hidden Gem Dental

The website for Hidden Gem Dental, 4403 W Hillsboro Blvd, Coconut Creek, FL.

It is a static site: plain HTML, CSS and JavaScript, no build step. The top of the page is a
scroll-driven 3D tour of the practice's services, rendered live with three.js. Below it are the
usual sections: services, technology, story, team, insurance, reviews, visit and booking.

## Run it locally

    python3 tools/serve.py 8741

Then open http://localhost:8741/. It has to be served over HTTP (ES modules), so opening
`index.html` from disk will not work. three.js r169 and the two Google Fonts load from CDNs.

## The 3D tour

Scrolling moves a single number, `c`, from 0 (hero) through 6 (emergency). Every pose in the scene
is a function of `c`, so scrolling backwards works without any extra state.

| chapter | what happens |
| --- | --- |
| open | The crystal logo breaks apart and leaves a real tooth turning in the light |
| 1 Exams & cleanings | Plaque builds along the gum line; a polishing ring wipes it away |
| 2 Crowns | The crown lifts off a prepared tooth, is scanned, milled and seated |
| 3 Implants | Roots dissolve; implant, abutment and crown assemble with labels |
| 4 Orthodontics | Crooked teeth in gums, a clear aligner drops on, they straighten |
| 5 Whitening | A band of light crosses the smile and the shade lifts |
| 6 Emergency | The tooth returns with a pulse and the phone number |

Useful while editing:

- `?c=3` holds the tour on one frame (any value from 0 to 6.4).
- `?capture`, then `await HG_CAPTURE()` in the console, re-renders the link-preview image
  `assets/og/share.jpg` from the live scene.

Nothing 3D is downloaded. The teeth are signed-distance models turned into meshes with marching
cubes when the page loads (about a second), so there are no model files to host or license.

## Files

| path | what |
| --- | --- |
| `index.html` | All the page content and copy |
| `css/style.css` | Design system and layout |
| `js/main.js` | Boot, scroll position, render loop, chapter cards, callouts |
| `js/story.js` | The scroll choreography: lights, cameras, what each chapter does |
| `js/sculpt.js` | The realistic teeth (distance fields, marching cubes) and the enamel material |
| `js/tooth.js` | The crystal logo shell and its gem shader, arch layout, implant, gums and aligner bands |
| `js/stage.js` | Renderer, studio environment, backdrop, dust, bloom, resolution budget |
| `js/site.js` | Nav, reveals, service filter, bios, reviews, opening hours, map, contact form |
| `js/capture.js` | Dev only: renders the link-preview image |
| `tools/serve.py` | Dev server (no caching) |

## Things to set before going live

1. **Contact form.** With no backend, the form opens the visitor's email app with the message
   filled in. To have it send directly, set `CONTACT.FORM_ENDPOINT` at the top of `js/site.js` to
   a form service URL (Formspree, Basin, or your own endpoint). It posts JSON.
2. **Hours.** Edit the `HOURS` table at the top of `js/site.js`, the table in `index.html`
   (`#hours`), the footer, and the JSON-LD block in the `<head>`. The "open now" pill uses the
   office's time zone (America/New_York).
3. **Domain.** The site is live at https://hiddengem-dental.onrender.com/. In `index.html` the
   link-preview tags (`og:url`, `og:image`, `twitter:image`, the JSON-LD `image`) point there, while
   the canonical URL already points at `https://www.hiddengemdental.com/`. When the real domain is
   moved to this site, change the four link-preview URLs to match it.

## Where the content came from

All copy, the team bios, the two patient reviews, the office photos, the team photos and the logo
were taken from the practice's existing site. The stock photos on the old site were not carried
over, since their licence is tied to the old website builder.

## Performance and accessibility

- The canvas never renders more than about 2.5 million pixels (1.4 million on phones), and steps
  its resolution down automatically if a device cannot hold the frame rate.
- With "reduce motion" turned on, the tour still follows the scroll but nothing spins, drifts or
  plays by itself, and page reveals are instant.
- Without WebGL or JavaScript, the tour becomes a normal page of chapter cards and everything
  below it works as usual.
- The map is only requested from Google when the visitor asks for it.

## Deploying

Any static host works. `render.yaml` describes a Render static site that serves the repo root.
