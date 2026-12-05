# Agent guidance

## Project purpose

Brand Variant Studio is a Turkish/English brand-identity exploration studio. Read the [README](docs/README.md), [design system](docs/design-system.md), and relevant feature implementation before changing behavior. Preserve user-facing behavior and persisted data semantics.

## Stack and boundaries

- Next.js 16 App Router, TypeScript, React, Tailwind CSS 4, and shadcn-style components built on Radix UI primitives.
- Persistence is browser-only through IndexedDB. Do not add a server database, account system, remote sync, analytics, or telemetry without an explicit product decision.
- Keep localization in `src/i18n/studio.ts`; user-facing additions need both translations.
- Keep domain types and backup parsing aligned in `src/features/studio/model.ts` and `src/features/studio/storage.ts`.
- Follow existing component and styling patterns. Avoid dependencies where current tools suffice.

## Data safety

- Validate imported JSON completely before writing records.
- Restore adds imported projects as new records. Resolve ID collisions with fresh IDs; never overwrite an existing project.
- Preserve the backup format/version contract unless deliberately implementing a compatible migration.
- Never log, transmit, or copy user project contents outside the browser-local application flow.
- Do not introduce secrets, credentials, or environment-specific values into tracked files.

## Change workflow

Use existing npm scripts: `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Tests use Node's built-in test runner. Update documentation when commands, behavior, or data handling changes.

Do not claim deployment or domain availability based on repository configuration alone. The intended URL is in README; live status must be independently verified.
