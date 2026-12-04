# Brand Variant Studio

Brand Variant Studio is a bilingual, browser-based workspace for exploring visual directions for a brand. Create projects, generate typography and color combinations, save favorites, and compare two variants side by side. Projects stay in the browser's IndexedDB unless you export a JSON backup.

**Languages:** Türkçe and English · **Runtime:** Next.js App Router · **Storage:** browser-local IndexedDB

[Open Brand Variant Studio](https://brand.beydahsaglam.com)

![Brand Variant Studio with brand controls and typography previews](docs/studio-preview.webp)

## Features

- Generate batches of 100 visual variants using font category, color tone, and text transformation controls.
- Create, rename, open, and delete brand projects; projects keep their settings, variants, and saved variant IDs.
- Save and unsave variants and compare two selected variants.
- Edit and swap foreground and background colors, inspect contrast, and copy HEX values.
- Switch between English and Turkish and use the responsive light/dark interface.
- Export all projects to a versioned JSON backup and restore from a validated backup. Restore adds projects as new records; if an imported project ID is already in use, the studio assigns a fresh ID to preserve existing projects.

## Agent access

In a WebMCP-capable browser, an agent can inspect filter options, search variants, compare two variants, preview combinations, and add a favorite to the active project. Adding a favorite is idempotent. The visitor's instruction is sufficient.

Remote MCP clients can connect to `https://brand.beydahsaglam.com/api/mcp` over Streamable HTTP. Use `tools/list` to discover the four stateless operations and their input schemas. Remote calls use only data the caller supplies. Browser projects and favorites remain local.

## Data and privacy

Project data is stored in IndexedDB in the current browser profile and origin. It is not synchronized between devices or sent to an application server. Clearing browser site data can remove projects, so export a backup when you need a portable copy. A JSON export contains project names and all project data. See [Security](docs/SECURITY.MD).

## Local development

Requires Node.js 24 and npm.

```sh
npm ci
npm run dev
```

For production checks:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Project map

```text
src/app/                 Next.js App Router entry points and metadata
src/features/studio/     Studio model, browser storage, and main experience
src/components/          Shared application and Radix-based UI components
src/i18n/                Turkish and English interface copy
tests/                   Node test-runner regression tests
docs/                    Design, contribution, and security guidance
```

See [Design system](docs/design-system.md) and [Contributing](docs/CONTRIBUTING.md).

## Deployment

GitHub is the source of truth. Vercel builds pull requests as previews and deploys the `main` branch to production. The project uses the Next.js preset and Node.js 24. No application environment variables are required.

Before merging, verify the preview in a fresh browser profile. Generate a batch, create a project, compare two variants, and restore a JSON backup. After deployment, confirm the same flow on the custom domain and check `/variants`, `/likes`, `/robots.txt`, and `/sitemap.xml`.

## License

MIT; see [LICENSE](LICENSE).
