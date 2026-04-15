# Basement Next WebGL Starter

Minimal Next.js starter with Tailwind CSS, WebGL helpers, TypeScript, and Basement defaults.

## Quick Start

```bash
bun install
bun dev
```

## Scripts

| Command | Description |
|---------|-------------|
| `bun dev` | Start the development server |
| `bun dev:https` | Start the development server with HTTPS |
| `bun build` | Build for production |
| `bun start` | Start the production server |
| `bun lint` | Run Biome |
| `bun lint:fix` | Run Biome with fixes |
| `bun format` | Format the codebase |
| `bun typecheck` | Run TypeScript |
| `bun analyze` | Analyze the Next.js bundle |

## Project Structure

```txt
app/
components/
  webgl/
lib/
  hooks/
  integrations/
  scripts/
  store/
  styles/
    global.css
    cn.ts
  utils/
    metadata.ts
    portable-text-to-markdown.ts
    json-ld.ts
```

## Styling

- Import `@/lib/styles/global.css` once in `app/layout.tsx`.
- `lib/styles/global.css` includes Tailwind utilities, theme tokens, and app-wide global styles.
- `lib/styles/cn.ts` is the shared class merge helper.
