# Brand Variant Studio

Explore typography and color directions for a brand. Preview your name in 100 combinations, save a shortlist, and compare two variants side by side.

[Open the studio](https://brand.beydahsaglam.com) · [Run locally](#run-locally) · [Connect an agent](agent-tools.md)

![Brand Variant Studio demo from entering a brand name to comparing and saving a favorite variant](studio-demo.gif)

**100 variants per batch** · **Two-up comparison** · **Browser-local projects**

## Explore a brand

1. Create a project and enter the brand name you want to preview.
2. Choose a font category, color tone, and text treatment. Generate a batch of 100 variants.
3. Save promising variants, select two to compare, and refine their foreground and background colors. Copy HEX values from a variant when you need them elsewhere.
4. Export a JSON backup to move your projects to another browser or keep a portable copy.

The interface supports English and Turkish, light and dark themes, and desktop and mobile layouts.

## Run locally

Use Node.js 24 and npm. The app requires no application environment variables.

```sh
git clone https://github.com/beydah/Brand-Variant-Studio.git
cd Brand-Variant-Studio
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run the repository checks before submitting a change.

```sh
npm run lint
npm test
npm run typecheck
npm run build
```

## Data and privacy

Projects and favorites live in IndexedDB in the current browser profile and origin. Clearing site data can remove projects. JSON backups contain complete project records, including names, settings, variants, and favorites. Restoring a valid backup adds projects and gives imported records fresh IDs where an existing ID conflicts.

The studio requests preview font styles from Google Fonts. A compatible browser agent can work with the active project through WebMCP. Remote MCP calls use request-supplied inputs and have no access to browser projects. [Security and disclosure](SECURITY.MD)

## Documentation

| Guide | What it covers |
| --- | --- |
| [Architecture and design system](design-system.md) | Runtime, source map, data contract, and interface conventions |
| [Agent tools](agent-tools.md) | WebMCP, remote MCP, tool discovery, and a runnable example |
| [Contributing](CONTRIBUTING.md) | Development checks and deployment verification |
| [Security](SECURITY.MD) | Data handling and private vulnerability reporting |

## License

[MIT](../LICENSE)

