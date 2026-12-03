# Security policy

## Scope

The application stores projects in IndexedDB for the current browser profile and origin. There is no application account or server-side project store. Browser storage is not a substitute for a backup, and exported JSON files contain complete project data.

## Reporting a vulnerability

Please report suspected vulnerabilities privately through GitHub's **Report a vulnerability** feature for this repository, if enabled. Include the affected version or commit, impact, and a concise reproduction. Avoid including real project backup data or other personal information. Please allow time for investigation and a fix before public disclosure.

If private vulnerability reporting is unavailable, contact the repository maintainer through a verified GitHub profile contact route and ask for a private security channel; do not post exploit details publicly.

## Dependency and release hygiene

Keep `package-lock.json` in sync with dependency changes. CI runs lint, tests, type checking, and a production build on Node.js 24. Security reports should identify the affected dependency and demonstrated impact; client-side execution does not eliminate security risk.
