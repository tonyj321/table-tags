# @tonyj321/table-tags

Reusable Lit-based table web components:

- `<table-component>`
- `<table-column>`
- `<table-group>`

These components provide configurable table rendering with support for:

- Declarative columns
- Optional grouped headers
- Row predicates / row class callbacks
- Column/group visibility toggles
- Visibility persistence via `persist-key` + `localStorage`

## Installation

Add the GitHub Packages registry for this scope to your project's `.npmrc`.

```ini
@tonyj321:registry=https://npm.pkg.github.com
```

Sign in with your GitHub username and use a classic personal access token with `read:packages` as the password. Your GitHub account also needs read access to the package.

```bash
npm login --scope=@tonyj321 --registry=https://npm.pkg.github.com --auth-type=legacy
npm install @tonyj321/table-tags lit
```
