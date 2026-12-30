# BriefReady

Turns a vague client message into a brief both sides agree on.

Paste a message like *"I need a modern website for my bakery. 5 pages. Need it quickly."* BriefReady shows what the client really said, which words can mean different things, what nobody mentioned, and the questions to send back. Then it builds an editable brief from the answers.

**No quote, no Confirmed.** An AI reads the message, but it never decides what is agreed. Ordinary code looks for the client's exact words behind every point. If the words are not in the message, the point is blocked, and you can see that it was.

Built for HackTheFuture, problem statement "BriefReady: Project Brief Review". Open it at **[briefready-aica.vercel.app](https://briefready-aica.vercel.app)**, no login needed.

## Try it in two minutes

1. Press **Review a message**, then the example **A vague one**. Or paste your own.
2. **Check the review:** Confirmed, Unclear and Missing, with the client's own words as proof.
3. **Ask the client:** press **Make a client link** and scan the code with your phone. Tap the answers there and watch the brief on your laptop fill itself in, while 81 possible projects fall to 1. No phone at hand? Press **Open it as the client**, or tap the answers on the page.
4. **Copy the brief:** change any line, then copy, download or print it.
5. **Try to break it:** on the home page, scroll to **One rule the AI can't break** and play an AI that lies.

| Round 2 is scored on | Where to look |
|---|---|
| Core workflow, end to end | The four steps above |
| Technical depth and reliability | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/TESTING.md](docs/TESTING.md) with everything that failed on the way |
| Progress against the plan | [Our Round 1 plan, and where it stands](#our-round-1-plan-and-where-it-stands) |
| The three improvements | [Next: the three improvements for Round 3](#next-the-three-improvements-for-round-3) |
| Usability | Three numbered steps that are always in view, with a button to the next one |

## What works in this version

- Paste one message, up to 8,000 characters, in English or Hinglish. The original stays next to the review.
- Deliverables, features, constraints, dates and responsibilities, each marked Confirmed, Unclear or Missing.
- Every Confirmed and Unclear point shows the client's own words. Click a quote to find it in the message, and the other way round.
- Vague words such as "modern", "ASAP" or "user-friendly" are explained and can never be Confirmed.
- Contradictions such as "single page" and "5 pages" are shown together and become the first question.
- Questions sorted as Critical, Important or Optional, with three likely answers each. Copy one or all of them.
- **A link for the client, with a QR code.** The client taps the answers on their own phone, one question at a time, with no app and no account. They can write their own words, say "not sure yet" and change an answer later. Each answer appears in the open brief within about two seconds, with the time it came. A phone without a signal keeps the answer and sends it again.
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
- Save a brief to a private link, open it on another device, and delete it. Making a client link saves the brief too, so the answers always have a place to arrive.
- If the AI is busy, slow or offline, built-in rules read the message instead, and the page says so.

What does not work yet is listed under [Known limits](#known-limits).

## Our Round 1 plan, and where it stands

| What we planned | Status |
|---|---|
| **For Round 2:** paste a message, pull out points, quote each one | Done |
| Labels, vague words, contradictions, sorted questions | Done |
| Editable brief, checklist, copy | Done |
| Run the 30 test requests, zero invented Confirmed points | Done. 0 invented, then 30 more messages with the live AI |
| **For Round 3:** no quote, no Confirmed, as a strict code check | Done early |
| The live client link | Done early |
| 81 to 1, as a count and then as a wall | The count is done, also as sheets on a sea. Opening and comparing the projects comes in Round 3 |
| A history of who decided what | Partly. The brief says where every line came from, and when an answer came in on the link. The full history comes in Round 3 |
| Test with 5 people who build websites | Not done yet. It is planned for Round 3 |

**What we changed, and why.** The quote check came first, because everything else rests on it. If the AI fails, built-in rules read the message instead of showing only an error, because a freelancer still needs an answer. A second check on meaning was added, because the real AI sometimes used real words to prove the wrong thing. And the client link came early, because without it the workflow stopped at "copy the questions".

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
| `DATABASE_URL` | Saved briefs and client links. Any hosted PostgreSQL, the live site uses Neon. The tables are created on first use, see `db/schema.sql`. |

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
- The client can answer the questions on the link, but cannot approve the finished brief there yet.
- There are no accounts. Anyone with a saved link can open and edit that brief, and anyone with a client link can see the message and answer.
- Without a database (`DATABASE_URL`), the limit on requests per visitor is kept in memory, so on a serverless host it counts separately per server copy. With Postgres configured, the limit is shared across server copies using a hashed visitor ID.
- It does not suggest a price. That would be a guess.

## Next: the three improvements for Round 3

1. **The live project wall: every possible project, written out.** Today BriefReady only counts the projects that still fit a message. You can't open one. The wall works each of them out for the client's own message: what gets built, what is left out, and which open question separates it from the others. Compare any two, or pick one and it fills in the brief. Every answer removes the ones that no longer fit.
2. **The agreed version, signed by both sides.** The client opens the finished brief on the same link, line by line, beside what they wrote or tapped. They accept a line or ask for a change, and a change comes back as an open question. When every line is accepted, the brief is locked as version 1, and a history shows who decided what, and when.
3. **A scope change check.** Paste the client's next message after the brief is agreed, and see what is new, what changed and what contradicts it.

After that: a Hindi interface, then other Indian languages.

## Privacy and security

- Pasted text goes to Google's Gemini when AI reading is on. Google says free-tier text may be used to improve its products, and the page tells people to leave out private details.
- Nothing from a message is stored on the server unless someone saves the brief or makes a client link. For rate limiting, a hashed visitor ID (HMAC of the IP, never the raw IP) is kept in Postgres. IDs older than 10 minutes are deleted at the next review. Saved briefs use long random links, can be deleted at any time, and are removed after 90 days without changes. A client link holds the message, the questions and the answers. It can be turned off at any time, and is deleted after 30 days.
- Text inside a message is data, never an order. Attempts to steer the AI are crossed out, and nothing next to them can be Confirmed.
- Keys stay on the server. Logs say whether the AI answered, never what was pasted.
- No accounts, ads or trackers.

## AI, libraries and templates we used

- **In the product:** Google Gemini, only to suggest points, questions and conflicts.
- **To make the product:** Claude, by Anthropic, was used heavily. It helped plan the work and wrote a large part of the code, tests and documents, directed by the team. Eldo used Google Gemini for the request limit in the database, and Ambuj used Freebuff, an AI coding tool, for the print button.
- **Libraries:** Next.js, React, TypeScript, Tailwind CSS, Zod, node-postgres and uqr (for the QR code). For testing: Vitest, Playwright and axe-core.
- **Fonts:** Unbounded and Hanken Grotesk, both under the SIL Open Font License.
- **Templates:** none.
