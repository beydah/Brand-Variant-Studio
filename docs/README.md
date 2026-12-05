# Brand Variant Studio

A browser studio for exploring a brand's typography and color. Generate 100 directions, compare two side by side, and save the strongest candidates in a local project.

**[Open the live studio](https://brand.beydahsaglam.com/)** · **[Quick start](#quick-start)** · [Agent tools](agent-tools.md) · [Architecture](design-system.md)

![Studio walkthrough showing a brand name, generated directions, side-by-side comparison, and the saved result](studio-demo.gif)

## From name to direction

| Step | What you can do |
| --- | --- |
| **Explore** | Enter a brand name and generate 100 variations. Narrow the batch by type category, color mood, or text treatment. |
| **Compare** | Put two variants side by side. Adjust colors and check contrast as you refine the pair. |
| **Save** | Keep a shortlist, copy HEX values, and export a JSON backup when you need to move a project. |

The interface supports English and Turkish, light and dark themes, and mobile and desktop layouts.

## Quick start

Use **Node.js 24** and npm. Run these commands from your terminal.

~~~sh
git clone https://github.com/beydah/brand-variant-studio.git
cd brand-variant-studio
npm ci
npm run dev
~~~

Open [localhost:3000](http://localhost:3000). The app runs without environment variables.

<details>
<summary>Run the same checks as CI</summary>

~~~sh
npm run lint
npm test
npm run typecheck
npm run build
~~~

</details>

## Projects and privacy

Projects and favorites live in IndexedDB in the current browser profile and origin. Export a JSON backup before clearing site data or switching browsers. Imports preserve existing projects by assigning fresh IDs to conflicting records. Preview fonts are requested from Google Fonts.

## Build and integrate

| Guide | Where to start |
| --- | --- |
| [Architecture and design](design-system.md) | Next.js runtime, source map, storage contract, and interface conventions |
| [Agent tools](agent-tools.md) | Browser WebMCP, remote MCP discovery, input boundaries, and a runnable request |
| [Contributing](CONTRIBUTING.md) | Development workflow, checks, and deployment verification |
| [Security](SECURITY.MD) | Data handling and private reporting |

[MIT License](../LICENSE)
