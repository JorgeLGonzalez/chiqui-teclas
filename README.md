# Chiqui Teclas

A browser typing game that teaches young kids where the letters are on a
keyboard. Letters fall from the top of the screen; type each one before it
reaches the bottom. Spanish first, with English too.

Play it at https://jorgelgonzalez.github.io/chiqui-teclas/.

The full behavior is in [`SPEC.md`](SPEC.md). How to work on the code, for
people and AI agents alike, is in [`AGENTS.md`](AGENTS.md).

## Development

Requires Node 24 (see `.nvmrc`).

```bash
npm install
npx playwright install chromium   # once, for the smoke test
npm run dev        # http://localhost:5173/
npm run check      # everything CI runs
```

Add `?seed=123` to replay the same game, `?speed=10` to speed it up, and
`?debug=1` for the debug hook (`window.__chiqui`) and the `[chiqui]` event log.

A guide for parents (kid mode, Guided Access on iPad) and the manual device
checklist arrive with v1.
