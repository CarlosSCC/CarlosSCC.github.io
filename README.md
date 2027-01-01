# Carlos S. Castañeda — Portfolio and Writing

Source for [carlosscc.github.io](https://carlosscc.github.io), a static personal engineering portfolio and technical blog.

## Stack

- **Astro 7** with static output and Markdown content collections
- **Shiki** syntax highlighting at build time
- **Mermaid** rendered in the browser only on article pages
- Plain CSS with light/dark themes and system fonts, with no UI framework
- **GitHub Actions** deployment to GitHub Pages
- **Lighthouse CI** (including axe-core accessibility audits) for scheduled checks

## Requirements

- Node.js `>=22.23.4` (`.nvmrc` pins Node 24)
- npm `>=9.6.5` (`packageManager` is set to `npm@11.21.3`)

These constraints are declared in `package.json` and enforced by `.npmrc` (`engine-strict=true`), so npm fails fast with an unsupported-engine error instead of letting Astro fail later.

## Local development

```bash
nvm install
nvm use
npm ci
npm run dev
```

If you use another version manager, activate Node 24 and npm 11 before running `npm ci`. The dev server runs at `http://localhost:4321`.

```bash
npm run check     # Astro and TypeScript diagnostics
npm run build     # Production build to dist/
npm run preview   # Preview the production build
npm run audit     # Lighthouse CI against an existing dist/ build
```

To run the audit locally, build first and have Chrome/Chromium installed:

```bash
npm run build && npm run audit
```

## Project layout

```text
.github/workflows/deploy.yml   GitHub Pages build and deployment
.github/workflows/audit.yml    Weekly and manual Lighthouse CI audit
.github/dependabot.yml         Weekly npm and GitHub Actions updates
.lighthouserc.json             Lighthouse CI URLs, assertions, and report output
public/                        Static assets such as the favicon
src/
  components/                  Header, theme toggle, Mermaid loader
  content/writing/             Markdown articles
  content.config.ts            Writing collection schema
  data/profile.ts              Public name, title, location, email, social links
  data/experience.ts           Roles, skills, education, and certification
  layouts/BaseLayout.astro     Shared head metadata, JSON-LD, header, footer
  pages/                       Landing, experience, writing, and 404 pages
  pages/sitemap.xml.ts         Static sitemap endpoint
  pages/robots.txt.ts          Static robots.txt endpoint
  pages/rss.xml.ts             Static RSS feed for /writing/
  plugins/remark-mermaid.mjs   Mermaid code fence to accessible figure
  scripts/mermaid.client.ts    Lazy Mermaid rendering and theme updates
  styles/global.css            Site-wide styles
```

## Editing content

- **Profile and contact details:** edit `src/data/profile.ts`. This feeds the header, footer, landing page, structured data, and feeds.
- **Roles, skills, and credentials:** edit `src/data/experience.ts`.
- **Landing, Experience, and Writing page copy:** edit the corresponding files under `src/pages/`.
- **Articles:** add a Markdown file under `src/content/writing/` with `title`, `description`, and `pubDate` frontmatter. A file named `contextstudio.md` becomes the route `/writing/contextstudio/`; listing, sitemap, and RSS update automatically. Use a fenced `mermaid` code block for diagrams; an optional `title="..."` becomes the figure caption.
- **Public contact:** email and LinkedIn are intentionally public. Do not add a phone number or host a downloadable CV.

## Generated files and metadata

- `/sitemap.xml` lists the landing page, Experience, Writing, and every article. `404.html` is excluded.
- `/robots.txt` allows crawling and points to the sitemap.
- `/rss.xml` carries the Writing feed; the layout links it with `<link rel="alternate" type="application/rss+xml">` and the Writing page links to it visibly.
- The landing page emits `Person` JSON-LD; article pages emit `BlogPosting` JSON-LD from frontmatter. No client-side JavaScript is used for either.

## Deployment

Push to `main` (or run the **Deploy GitHub Pages** workflow manually). The workflow installs with `npm ci`, runs `npm run check`, builds `dist/`, and deploys it through GitHub Pages. The repository's Pages source must be set to **GitHub Actions**.

## Maintenance

- Dependabot checks npm dependencies and GitHub Actions weekly (`.github/dependabot.yml`). npm minor and patch updates are grouped; major updates open separately.
- The **Site audit** workflow runs every Monday at 06:00 UTC and on manual dispatch (`.github/workflows/audit.yml`). It builds `dist/`, runs Lighthouse CI against the production build, and uploads the HTML/JSON reports as a workflow artifact.
- Lighthouse CI assertions live in `.lighthouserc.json`: accessibility and SEO are errors, while performance and best-practices are warnings. Add new routes to that file's `url` list so the scheduled audit covers them.
