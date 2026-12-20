@AGENTS.md

## Claude Code notes

- Use the `dev` server in `.claude/launch.json` for previews.
- After scene or UI changes, run the `/play-check` skill
  (`.claude/skills/play-check/SKILL.md`): it plays a seeded game in the preview
  through `window.__chiqui` and reports what it saw.
- A Stop hook runs `npm run check:fast`; if it fails, fix the errors it prints.
