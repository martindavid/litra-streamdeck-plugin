# Litra Control

Stream Deck plugin for controlling Logitech Litra brightness, colour temperature, and power from macOS.

## Runtime Prerequisites

This plugin currently supports macOS only and expects a local `litra` CLI that provides these subcommands:

- `litra devices --json`
- `litra toggle`
- `litra brightness-up --percentage <value>`
- `litra brightness-down --percentage <value>`
- `litra temperature-up --value <value>`
- `litra temperature-down --value <value>`

The current implementation looks for that CLI at `/opt/homebrew/bin/litra`, which matches Apple Silicon Homebrew. It
does not use the npm package's separate `litra-toggle`, `litra-devices`, or `litra-brightness` binaries.

## Development

- `npm install` - install development dependencies.
- `npm run build` - bundle `src/plugin.ts` into `com.martinlabs.litra.sdPlugin/bin/plugin.js`.
- `npm run pack` - build and create `com.martinlabs.litra.streamDeckPlugin`.
- `./node_modules/.bin/streamdeck validate com.martinlabs.litra.sdPlugin` - validate the plugin package.
