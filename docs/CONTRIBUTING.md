# Contributing

Thanks for considering a contribution. For a substantial feature or a change to project data behavior, open an issue or discussion first so the intended direction can be agreed before implementation.

## Development

Use Node.js 24 and npm. Install from the lockfile and run the app:

```sh
npm ci
npm run dev
```

Before submitting, run the checks relevant to your change:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Deployment verification

The Vercel setup uses Node.js 24 and the Next.js preset. The application requires no environment variables. Use the pull request preview to check project creation, variant generation, favorites, comparison, and JSON restoration in a fresh browser profile. Import the same backup twice to confirm that both project copies remain available.

The configured production URL is [brand.beydahsaglam.com](https://brand.beydahsaglam.com). After a deployment, verify the studio and `/api/mcp` on that host. Check `/robots.txt`, `/sitemap.xml`, and the legacy redirects from `/variants` to `/` and from `/likes` to `/?view=saved`.

## Expectations

- Keep interface changes available in both English and Turkish.
- Follow the current App Router, TypeScript, Tailwind 4, and Radix-based UI patterns in the [design system](design-system.md).
- Keep project data browser-local. Do not add telemetry, remote storage, or account flows without an explicit product decision.
- Validate a complete backup before writing. Restore projects as new records and preserve existing projects on ID collisions.
- Include or update regression coverage when behavior changes.
- Keep changes focused and describe what changed and which checks were run.

## Security issues

Do not publish exploitable details in a public issue. See [Security](SECURITY.MD) for private reporting guidance.

## License

By contributing, you agree that your contribution is offered under the project's [MIT License](../LICENSE).
