# Retype landing page

A dependency-free static marketing page for the Retype VS Code extension. It is designed to be deployed on Vercel with **Root Directory** set to `landing`.

Live site: **https://retype-landing.vercel.app**

## Files

```text
landing/
  index.html          Page markup and copy
  styles.css          Responsive dark theme
  main.js             Mobile navigation, copy button, animated arena preview
  vercel.json         Clean URLs and security headers
  robots.txt
  assets/             Icon, favicon, arena/social image, stats screenshot
  downloads/          Packaged retype-0.2.0.vsix (served as a download)
  LICENSE.txt         MIT license copy for the footer link
```

## Preview locally

From the repository root:

```bash
npx serve landing
```

Or from this directory:

```bash
python -m http.server 4173
```

Open `http://localhost:4173` (the Python command) or the URL printed by `serve`.

The page has no build step and no external CDN requests. The animated preview uses a small vanilla JavaScript loop and respects `prefers-reduced-motion`.

## Deploy to Vercel

1. Import the repository into Vercel.
2. Set **Root Directory** to `landing`.
3. Framework preset: **Other**.
4. Build command: leave empty.
5. Output directory: `.` (or leave the default).
6. Deploy.

`vercel.json` inside `landing/` adds clean URLs, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and a strict Content Security Policy.

## Updating the download

When the extension version changes:

```powershell
Copy-Item ..\retype-0.2.0.vsix .\downloads\retype-0.2.0.vsix
```

Then update the file name and size references in `index.html`, `README.md`, and `package.json` as needed. Do not add build tooling to this directory; it is intentionally static.

## Notes

- The screenshots in `assets/` are copies of files from `../media/` so the landing directory stays self-contained when used as a Vercel root.
- The download is a copy of the packaged VSIX in the repository root. The root `*.vsix` is gitignored, but `landing/downloads/*.vsix` is intentionally kept so Vercel can serve the file. Replace it whenever the extension is rebuilt.
- If you add analytics or a form, update the Content Security Policy in `vercel.json` and keep the page's privacy claims accurate.
