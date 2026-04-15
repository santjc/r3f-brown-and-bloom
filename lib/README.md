# Lib

Non-UI code: hooks, integrations, styles, and utilities.

> **Rule**: Renders UI → `components/` · Everything else → `lib/`

## Quick Imports

```tsx
import { generatePageMetadata } from '@/lib/utils/metadata'
import { createJsonLd, serializeJsonLd } from '@/lib/utils/json-ld'
```

## Directories

| Directory | Purpose | Optional? |
|-----------|---------|-----------|
| [hooks/](hooks/README.md) | React hooks + Zustand store | ❌ Core |
| `styles/` | Global styles and class utilities | ❌ Core |
| `utils/` | Metadata and content serialization helpers | ❌ Core |

## Scripts

```bash
bun dev              # Start dev server
bun build            # Create production build
bun lint:fix         # Fix lint issues
bun typecheck        # Run type checks
```
