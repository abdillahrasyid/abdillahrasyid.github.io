# Academic site — Rosyid Abdillah

Static site (no build step). Edit `assets/data.js` to change content.

## Publish to GitHub Pages
1. Create a repo named `<username>.github.io` (or any repo, then Settings → Pages).
2. `git init && git add . && git commit -m "Initial site" && git branch -M main`
3. `git remote add origin https://github.com/<username>/<repo>.git && git push -u origin main`
4. Settings → Pages → Deploy from branch → `main` / root.

## TODO (data not found online)
- `email`, `orcid`, `scopus`, `sinta` in `assets/data.js`
- LinkedIn blocks scraping: add education, positions, awards, courses manually
- Scholar "Show more" may hide extra papers; add them to `PUBLICATIONS`
- Verify the type (journal/conference/service) of each entry and the "Research" list

## Photos
The right panel uses generated tiles. To use your own photos, put files in `assets/img/` and set
`image: "assets/img/name.jpg"` on each item of `window.SELECTED` in `assets/data.js`
(portrait 4:5 works best for thumbnails; the main panel crops to fill).

## Local preview
Open via a server (fonts are blocked on `file://`): `python3 -m http.server` then http://localhost:8000

## Credits
Liquid hover effect (assets/fluid.js) is ported from the Framer "Liquid Hover Effect" component used by the reference template (a WebGL fluid simulation). Check the template's license before publishing commercially.

## Pages
`research.html`, `publications.html`, `freelance.html`, `ip-rights.html`, `lecturers.html`, `students.html`.
Menu items live in `window.NAV`; page content comes from `RESEARCH`, `PUBLICATIONS`, `FREELANCE`, `IP`, `COURSES`, `STUDENTS` in `assets/data.js`.
Empty lists (`COURSES`, `STUDENTS`) show "Coming soon."

## Beyond Work (photo gallery)
Menu "Beyond Work" -> `beyond-work.html`. Put photos in `assets/img/gallery/` and list them in `window.GALLERY` in `assets/data.js`.

## Updates
`updates.html` lists what you are working on. Edit `window.UPDATES` in `assets/data.js` (date, category, status, title, text, optional link). Filter buttons are built from the categories.
