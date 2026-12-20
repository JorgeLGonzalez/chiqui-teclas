@AGENTS.md

## Claude Code notes

- Use the `dev` server in `.claude/launch.json` for previews.
- After scene or UI changes, play a seeded game in the preview and report what
  you saw (a `/play-check` skill arrives with the debug hook in task 6).
- A Stop hook runs `npm run check:fast`; if it fails, fix the errors it prints.
