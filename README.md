# Day 29

A 40 for 40 app: measuring ad success, beyond graphs and charts. Day 29 of [40 for 40](https://build40for40.com), built live on Twitch from London.

## Use it on your own company

The quick way is the website: https://build40for40.com/day29/ has the chat, the positioning and the big idea button, with a daily cap. The steps below run the same thing on your own machine with your own key and no cap.

Two parts make a loop. The chat is the critic: it interviews you the way Paul Graham and Lenny Rachitsky would, scores what you say on 14 dimensions and cites its sources. The pitch brain is the planner: it turns that evidence into a ranked list of what your company could be, each with a one-line pitch. You need Node 24, pnpm, a Claude API key and, for the pitch brain, [Claude Code](https://claude.com/claude-code).

1. **Get it.** Clone this repo, run `pnpm install`, copy `.env.example` to `.env` and put your key in it.
2. **Bring what you have.** Drop any notes into `data/evidence/` as Markdown: retros, customer emails, a transcript. Numbers can be pasted into the chat or read in with `/file`. Nothing in `data/` is ever committed.
3. **Talk.** `pnpm chat` and answer for about 15 minutes. "Don't know" is a fine answer. Paste a link and it reads the page. `/position` ends on how you could position yourselves. Your answers are kept in `data/chat-pack.json` as you go.
4. **Get the ideas.** Open Claude Code in this folder and type `/pitch-brain`. It reads the chat's pack, your notes and your founder profiles (it interviews you if there are none) and writes ranked idea cards to `data/ideas/`.
5. **Put the ideas back through the critic.** `pnpm chat --idea "<name>" --project "<your company>"` for the top three, then `pnpm chat --compare` to see them side by side.

No key? `pnpm chat --fake` runs a short scripted chat so you can see the shape. `data/README.md` lists every file the two parts read and write, and how to collect your own numbers.

## Develop

```sh
pnpm install
pnpm dev        # the landing page, at http://localhost:8787/day29/
pnpm test       # every package
pnpm story packages/evidence/fixtures/fake-pack.json --fake   # a pitch from fake evidence
pnpm chat --fake   # a scripted chat, no key needed
```

## Deploy

Live at https://build40for40.com/day29/. Merging to `main` deploys it, and every pull request gets a preview link in a comment.

## Licence

[MIT](LICENSE). Use it, fork it, ship it.
