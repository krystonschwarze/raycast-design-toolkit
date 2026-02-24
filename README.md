# Design Toolkit

A Raycast extension with two commands for working with design tokens: search icons from Figma and browse CSS custom properties.

## Commands

### Search Icons

Browse and copy icons from a Figma file. Icons are displayed in a grid and can be searched by name or description. SVG code is automatically converted to use `currentColor` so icons adapt to whatever context you paste them into.

**Actions:**
- Copy SVG code (`Enter`)
- Copy as data URL (`Cmd + D`)
- Copy icon name (`Cmd + Shift + C`)
- View details (`Cmd + I`)
- Reload from Figma (`Cmd + R`)

**Setup:**
1. Create a personal access token at [figma.com/settings](https://www.figma.com/settings)
2. Open the command settings and enter your API key, file ID (from the Figma URL), and the exact name of the frame containing your icons

Icons are cached locally — they only need to be fetched once until you reload or change your config.

### Search CSS Variables

Search and copy CSS custom properties from a local file or a remote URL. Variables are automatically grouped by prefix (e.g. `--enc-background-primary` goes into the "Background" category). Color values get a preview swatch next to them.

**Actions:**
- Copy variable name (`Enter`)
- Copy with `var()` wrapper (`Shift + Enter`)
- Copy raw value (`Cmd + Shift + Enter`)

**Setup:**
- Point it at a local CSS file or a URL — at least one is required
- Optionally configure the prefix used for grouping (defaults to `--enc-`)

## Development

```bash
npm install
npm run dev
```
