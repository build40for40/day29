# data

Raw inputs live here: WhatsApp chat exports, CSV dumps, generated evidence packs and pitches. Everything in this folder except this README is gitignored, because this repo is public and these files hold real names and messages.

Use the fake fixtures in `packages/evidence/fixtures/` for tests and demos.

What the code and the `pitch-brain` skill look for here:

- `pack.json`: the evidence pack the collectors build, in the shape of `packages/evidence`.
- `founders/<first-name>.md`: one profile per founder, in the shape of `.claude/skills/pitch-brain/references/founder-profile.md`.
- `north-stars.md`: the private North Star briefs dataset, in the shape of `.claude/skills/pitch-brain/references/north-stars.md`.
- `ideas/<YYYY-MM-DD>.md`: the pitch brain's ranked idea cards.

None of these are shared through git. Pass them between the team some other way (the private `kit` repo or a shared drive).
