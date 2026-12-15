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

## Admin (edit content without touching code)
Open the admin page (its file name is not linked anywhere on the site). It edits `assets/data.js` and uploads photos by committing to this repo through the GitHub API.
1. Create a fine-grained token at github.com/settings/personal-access-tokens/new: only this repository, permission **Contents = Read and write** (Pages = Read-only is optional), expiry 90 days.
2. Paste it into the admin page. It is kept only in that browser (localStorage). Delete it on GitHub if it is lost or leaked.
3. Edit, then press **Simpan & publikasikan**. GitHub Pages republishes in about 1-2 minutes. Every save is a commit, so any change can be reverted from the repo history.
The page has `noindex` and is not linked from the menu. The repository is public, so the file name is findable; real protection is the token, not the URL. Without a token with write access nobody can change anything.
