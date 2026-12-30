# BriefReady

Turns a vague client message into a brief both sides agree on.

Paste a message like *"I need a modern website for my bakery. 5 pages. Need it quickly."* BriefReady shows what the client really said, which words can mean different things, what nobody mentioned, and the questions to send back. Then it builds an editable brief from the answers.

**No quote, no Confirmed.** An AI reads the message, but it never decides what is agreed. Ordinary code looks for the client's exact words behind every point. If the words are not in the message, the point is blocked, and you can see that it was.

Built for HackTheFuture, problem statement "BriefReady: Project Brief Review".

## What works in this version

- Paste one message, up to 8,000 characters, in English or Hinglish. The original stays next to the review.
- Deliverables, features, constraints, dates and responsibilities, each marked Confirmed, Unclear or Missing.
- Every Confirmed and Unclear point shows the client's own words. Click a quote to find it in the message, and the other way round.
- Vague words such as "modern", "ASAP" or "user-friendly" are explained and can never be Confirmed.
- Contradictions such as "single page" and "5 pages" are shown together and become the first question.
- Questions sorted as Critical, Important or Optional, with three likely answers each. Copy one or all of them.
- A brief beside the questions that rewrites itself with every answer, and a deliverables checklist. Every line can be edited, added or removed. Open points say "To be confirmed".
- **The finished brief is a page of its own.** The small live sheet grows into it. Every line carries the highlighter of its source: the client's words, the client's answer, your change, or still open.
- Copy as text or Markdown, download, or print just the brief. On paper both sides can sign it.
- A clear verdict, "Don't give a price yet", with a count of the different projects that still fit. It drops with each big answer: 81, 27, 9, 3, 1.
- **"What would you charge?"** The home page lets you make the mistake first: price a 13-word message, then see the 81 projects it could mean.
- **"How it works" follows one message under the sea.** An AI's seven claims come out of it, and three are lies. You can guess which. Then the real check runs in your browser: a real quote is the line that holds a claim up, and a claim without one sinks. No result is written down in advance.
- **"One rule the AI can't break."** Anyone can play a lying AI and watch the false claim shatter, or not. It runs the same code as the real review.
- **Nobody needs a walkthrough.** A bar with three steps, check the review, ask the client, copy the brief, stays in view and says what is still open. Every stage has a button to the next one.
- One question at a time, answered with a tap or the keys 1, 2 and 3, or all of them as a list.
- The first page looks like any plain white page. Pick a price and it breaks into 81 pieces, one for each project the message could mean.
- The pieces become 81 glowing sheets on a night sea. Every answer sinks the ones that no longer fit. When one is left, the sun comes up. It is drawn live with WebGL and our own code, no 3D library. Without a graphics card, on a slow computer or with reduced motion, the page works the same with a plain sky.
- The stars carry meaning: a number breaks apart when projects are ruled out, a vague word never settles, and a lie shatters. With reduced motion switched on, the same page works with plain text.
- Save a brief to a private link, open it on another device, and delete it.
- If the AI is busy, slow or offline, built-in rules read the message instead, and the page says so.

What does not work yet is listed under [Known limits](#known-limits).

## Run it

You need Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # optional, see below
npm run dev                  # http://localhost:3000
```

It runs with no settings at all, using the built-in rules. These settings switch on the rest:

| Setting | What it adds |
|---|---|
| `GEMINI_API_KEY` | AI reading. Create a key in Google AI Studio. It is used only on the server. |
| `GEMINI_MODELS` | Models to try, in order. Optional. |
| `DATABASE_URL` | Saved briefs. Any hosted PostgreSQL, the live site uses Neon. The table is created on first use, see `db/schema.sql`. |

**To publish on Vercel:** import the repository, add the settings above under Environment Variables, and deploy. Then open `/api/health` to see which parts are connected.

## Test it

```bash
npm run typecheck
npm test                                     # unit tests
npm run requests                             # the 30 planned test requests, with the built-in rules
npm run requests -- https://your-site        # the same 30 on a live site, with the AI
npm run requests -- --unseen                 # 34 later messages, see docs/TESTING.md
npm run build && npm run test:e2e            # browser tests, on laptop and phone sizes
```

Results, including what went wrong, are in [docs/TESTING.md](docs/TESTING.md). How the code fits together is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Known limits

- A quote can be real and still be misread. The code proves that the client wrote the words, not that the AI understood them. In our first runs with 30 new messages, 17 of 120 Confirmed labels were wrong. That is why the words always sit next to the point and every label can be corrected.
- The built-in rules know common English and some Hinglish. They miss indirect requests such as "something like Uber for tractors". The AI is there for those.
- One message at a time, text only. No screenshots, voice notes or files.
- The interface is in English.
- The client cannot answer on a page of their own yet. You copy the questions and enter the replies.
- Anyone with a saved link can open and edit that brief. There are no accounts.
- Without a database (`DATABASE_URL`), the limit on requests per visitor is kept in memory, so on a serverless host it counts separately per server copy. With Postgres configured, the limit is shared across server copies using a hashed visitor ID.
- It does not suggest a price. That would be a guess.

## Next: the three improvements for Round 3

1. **The live project wall: every possible project, written out.** Today BriefReady only counts the projects that still fit a message. You can't open one. The wall works each of them out for the client's own message: what gets built, what is left out, and which open question separates it from the others. Compare any two, or pick one and it fills in the brief. Every answer removes the ones that no longer fit.
2. **A live client link.** The client answers by tapping on their own phone, with no app or account, and the brief updates. A history shows who decided what.
3. **A scope change check.** Paste the client's next message after the brief is agreed, and see what is new, what changed and what contradicts it.

After that: a Hindi interface, then other Indian languages.

## Privacy and security

- Pasted text goes to Google's Gemini when AI reading is on. Google says free-tier text may be used to improve its products, and the page tells people to leave out private details.
- Nothing from a message is stored on the server unless someone presses Save. For rate limiting, a hashed visitor ID (HMAC of the IP, never the raw IP) is kept in Postgres. IDs older than 10 minutes are deleted at the next review. Saved briefs use long random links, can be deleted at any time, and are removed after 90 days without changes.
- Text inside a message is data, never an order. Attempts to steer the AI are crossed out, and nothing next to them can be Confirmed.
- Keys stay on the server. Logs say whether the AI answered, never what was pasted.
- No accounts, ads or trackers.

## AI, libraries and templates we used

- **In the product:** Google Gemini, only to suggest points, questions and conflicts.
- **To make the product:** Claude, by Anthropic, was used heavily. It helped plan the work and wrote a large part of the code, tests and documents, directed by the team. Eldo used Google Gemini for the request limit in the database, and Ambuj used Freebuff, an AI coding tool, for the print button.
- **Libraries:** Next.js, React, TypeScript, Tailwind CSS, Zod and node-postgres. For testing: Vitest, Playwright and axe-core.
- **Fonts:** Unbounded and Hanken Grotesk, both under the SIL Open Font License.
- **Templates:** none.
