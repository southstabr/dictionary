# Development

Requires Node.js 20 or later.

```sh
cd PersonalDictionary
npm install
npm run dev
```

## Verification

```sh
cd PersonalDictionary
npm run typecheck
npm test
npm run build
```

## Technical documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Module boundaries](docs/MODULE_BOUNDARIES.md)

All changes and publication use the `main` branch.


## Identity and storage boundary

Personal Dictionary is a local-first area. Its dictionary entries, collections and settings use the local-storage port and are not an identity database. The application must not implement password verification, create sessions, manage recovery, read account records or connect to a database.

Any protected-area access decision belongs to Obsidian and is made through the shared Core ingress before the area is opened. Local theme, language and interface preferences may be retained locally; credentials, session tokens, recovery codes, MFA data and sensitive account information must not be stored in JavaScript-readable cookies or localStorage. Run the authority-boundary checks with `npm test`.
