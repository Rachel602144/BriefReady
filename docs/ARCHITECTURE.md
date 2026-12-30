# How BriefReady works

## The path of a message

```
message
  ├─ AI reads it          src/lib/ai            suggests points, each with an exact quote
  └─ rules read it        rulesReader.ts        a second reader, and the only one if the AI fails
        ↓
  evidence check          evidenceGate.ts       is the quote really in the message? is it vague, negated or cut short?
        ↓
  join both readers       reviewRequest.ts      when they disagree, the more careful label wins
        ↓
  find the gaps           topics.ts             a checklist for each type of project
        ↓
  find contradictions     conflicts.ts          neither side of a contradiction stays Confirmed
        ↓
  write questions         questions.ts          Critical, Important or Optional
        ↓
  review  →  answers and edits  →  brief        src/lib/brief
```

Everything after the readers is plain code with no randomness: the same input always gives the same result, so it can be tested.

## The rule that matters: no quote, no Confirmed

`checkSuggestion` in `src/lib/review/evidenceGate.ts` sees every suggestion, from either reader. A point becomes Confirmed only if all of this holds:

1. Its quote is in the message, word for word. Only letter case, quote marks, dashes and spaces may differ.
2. Its label has no number that the quote does not have.
3. The client did not say the opposite, as in "we don't want online orders".
4. The quote does not rest on a vague word. "modern website for my bakery" is cut down to "website for my bakery".
5. Dates, amounts and counts contain a real date or number, and not "around" or "next month".
6. The quote does not mislead by leaving words out (`quoteMeaning.ts`). "budget 10" grows to "budget 10 lakh", "maybe a blog" is a wish, "our wedding is on 14 February" is not a deadline, and "2 rounds of changes included?" is a question, not an agreement.
7. It does not follow text that gives orders to the AI (`instructionGuard.ts`).
8. The quote is about the right thing (`claimCheck.ts`). "5 pages" cannot prove a deadline or a budget. And if the AI names a point "Home delivery" but quotes "5 pages", the name is thrown away and the client's words are used instead.

If rule 1, 2 or 3 fails, or a quote is about something else, the point is blocked. If another one fails, it is Unclear, with the reason. A name that the quote does not back is replaced, never trusted.

The panel "One rule the AI can't break." (`FoolTheCheck.tsx`) runs this same function in the browser. So does the story on "How it works" (`MessageDive.tsx`). Its seven claims are written by us in `src/lib/review/example.ts`, with three lies among them, and everything that happens to them comes from the real check.

**What this cannot do:** it proves that the client wrote the words. It cannot fully prove that the AI gave them the right label.

## When the AI fails

`readWithAi.ts` asks one model first. If it fails, or has not answered after 2.5 seconds, the next one is asked as well, and the first usable answer wins. There are four, the first two get a second turn, and all of them share 14 seconds. It asks again after a broken reply, and falls back to asking for JSON in words if Google refuses the schema setting. If nothing works, the built-in rules read the message and the page says why. A failure is never dressed up as an AI result.

## Original, review, changes

A saved brief has three parts that never mix:

| Part | Contains | Changes later? |
|---|---|---|
| `request` | the client's message | never |
| `review` | points, quotes, questions, conflicts | never |
| `changes` | answers, corrections, edits, added and removed lines, and what the client answered on a link with the time | yes |

The brief is worked out from `review` and `changes` each time (`buildBrief.ts`). So an edit can never overwrite what the client said, and every line can say where its words came from: the client's words, the client's answer, or an edit.

The "81" comes from the four biggest questions the message left open, with three likely answers each. 3 × 3 × 3 × 3 = 81. The four are fixed when the message is read, so each answer to one of them divides the count by three.

## The client link

```
freelancer's page                    server and PostgreSQL                 client's phone
make a link      ── questions ──▶   client_links: a long random id
show QR code                         and a separate owner key        ◀──  open /c/:id
look every 2 s   ◀── answers ───    each tap added in one step      ◀──  tap an answer
put it into the brief
```

- **Asking every two seconds instead of an open connection.** It is simple, works on a serverless host, and recovers by itself when the wifi drops. The page rests in a hidden tab and asks less often when nothing happens.
- **No lost taps.** The phone keeps every answer until the server has confirmed it. In the database, each answer is added in a single statement, so two quick taps can't overwrite each other.
- **The client sees less.** They get the question and its likely answers. The priorities and our notes on why it matters stay with the freelancer.
- **Only the page that made the link can turn it off.** The link itself is enough to answer, but not to delete.
- **The newest word counts.** If the freelancer changes an answer, that stays until the client answers the same question again (`clientLink.ts`).

## API

All replies are JSON. Errors look like `{ "error": "a sentence for people" }`.

| Call | Body | Reply |
|---|---|---|
| `POST /api/review` | `{ "message": "...", "useAi": true }` | the review. 400 if empty, 413 over 8,000 characters, 429 if used too often |
| `POST /api/briefs` | `{ "review": {...}, "changes": {...} }` | 201 `{ "id": "..." }`. 400 if a Confirmed point does not match the message, 503 without a database |
| `GET /api/briefs/:id` | | the saved brief, or 404 |
| `PUT /api/briefs/:id` | the changes | `{ "saved": true }` |
| `DELETE /api/briefs/:id` | | `{ "deleted": true }` |
| `POST /api/links` | `{ "request": "...", "questions": [...] }` | 201 `{ "id": "...", "ownerKey": "..." }` |
| `GET /api/links/:id` | | the answers so far, and whether the client has opened the link. 404 once it is off or older than 30 days |
| `PUT /api/links/:id` | `{ "questionId": "...", "text": "..." }` | `{ "saved": true }`. Only questions on the link can be answered |
| `DELETE /api/links/:id` | `{ "ownerKey": "..." }` | `{ "deleted": true }` |
| `GET /api/health` | | which parts are set up |

Limits per visitor in 10 minutes: 60 reviews, 12 of them with the AI, 20 new saved briefs, 20 client links and 300 answers. After 12 AI reviews the built-in rules take over. When Postgres is configured, these limits are counted in the database using a hashed visitor ID (`HMAC-SHA256` of the IP) and expired rows are deleted as windows pass; if the database is unset or takes over 1 second, it falls back to memory.

## Where things are

```
src/lib/review    reading, evidence check, conflicts, questions. No network, no framework
src/lib/ai        talking to Gemini and checking the shape of its reply
src/lib/brief     the brief, the verdict, the count, copying
src/lib/server    database, request limits, responses
src/lib/sky       the stars and the sea: our own drawing code, no library
src/components    the screens
src/app           pages and API
tests             unit, browser and message tests
```

## The stars and the sea

`src/lib/sky/engine.ts` moves the stars behind every page. `StarText` cuts any word or number into points and stars gather there. The real text always stays in the page, so screen readers, copying and tests work as normal, and it becomes visible again if the sky is off. The engine never decides anything. It draws what the review already says:

| Movement | Meaning |
|---|---|
| solid | the client really wrote this |
| restless, never settles | a vague word |
| forms, then shatters | a claim without proof |
| bursts and forms a smaller number | projects ruled out by an answer |

The sea shows the same number as the page: one sheet of paper for every project that still fits.

| File | Job |
|---|---|
| `sea.ts` | what the picture means: how many sheets, where they stand, when they sink, where the camera and the sun are, and how much of the screen is under water |
| `seaPainter.ts` | drawing it with WebGL 2 in three steps: the reflection, the water and sky, then sheets and stars in full sharpness |
| `seaShaders.ts` | the programs that run on the graphics card. Water, light, paper and stars are all calculated, there are no image files |
| `breakPage.ts` | the plain first page, and how it breaks into 81 pieces that land on the 81 sheets |

It has to stay fast. The painter measures what the water costs on each graphics card and lowers only the sharpness of the water. If that is not enough, or there is no graphics card, the plain sky takes over and the stars are drawn on a normal canvas. Everything pauses in a hidden tab, and nothing starts for people who ask for less motion.

## Choices we made

- **Two readers instead of several AI agents.** One checked step is easier to trust, test and explain.
- **Rules as a backup.** A free AI plan runs out of quota. A judge or a freelancer should still get a useful review.
- **A verdict in words instead of a score.** "Two critical answers are missing" can be acted on. "62% complete" cannot.
- **No accounts.** The job takes a few minutes, and a sign-up would be the slowest part of it.
