# How Twiggy Genie is built

One Next.js app and one Postgres database.

```
 Browser                                      Claude, Cursor, Inspector
   │                                                     │ bearer token
   ├── chat, order card ──► Genie ──► model (11 tools)   │
   │                          │                          │
   │              ┌───────────┘                          │
   │              └── MCP client, 5-minute token ──► /mcp  (src/mcp: schemas, tokens)
   │                                                     │
   ├── buttons ──► /api/v1 (src/api) ──► the same tools ─┤
   │                                                     ▼
   └── profile, group page ──────────────────►  src/commerce  (every rule)
                                                         │
                                                     Postgres  (constraints as a second lock)
```

Genie has no private way in. It is a client of the same MCP server as everyone else, so there is one path to test, and a rule
that holds for Claude holds for Genie. The REST API is a table of addresses in front of the same tools (`src/api/endpoints.ts`), and its
OpenAPI description is made from that table.

| Folder | Holds |
|---|---|
| `db/` | The first schema with its constraints, the dataset, one build script, and numbered migrations |
| `src/commerce/` | Search, cart, orders, group orders. **The only code that changes a cart or an order** |
| `src/mcp/` | The 13 tools, their schemas, tokens and the HTTP door. `card/` is the page that assistants show in place of JSON |
| `src/connect/` | Connecting an assistant by pressing Allow (OAuth): who asks, what was allowed, its tokens |
| `src/api/` | The REST API: addresses, status codes, OpenAPI |
| `src/genie/` | One reply from start to end, and what our code decides without the model |
| `src/auth/` | Accounts (Better Auth), profiles, test users |
| `app/` | Pages and thin routes |
| `evals/`, `tests/` | Conversations with a real model; everything else without one |

## The life of an order

1. `add_to_cart` reads the user's diet and allergens inside the same transaction and refuses a dish that breaks them.
2. `preview_order` checks everything again, saves an exact snapshot, and returns a random `confirmation_id`. We keep its hash.
   It lasts 10 minutes and belongs to this user and this cart.
3. The user says yes or taps the button. **Our server places Genie's order, not the model.**
4. `place_order` locks the cart, compares it with the snapshot, and orders. If anything changed, it asks for a new preview.
5. Above ₹2,000 the first yes returns a second id. A database constraint refuses such an order without it.
6. The stage is worked out from the time of the order. There is no background job to stop, so a restart loses nothing.

### Why the confirmation id lives in code

A model can be talked into anything, and can also just make a mistake. If "confirmed" were something the model says, one bad
sentence would order food. The id is made by our server (`createConfirmation` in `src/commerce/order.ts`), never by a model, and Genie's
model never sees it. The database keeps its hash and takes no order that does not name a saved preview. So the worst a
confused model can do is show a wrong preview, which the user reads before saying yes.

An id works once. Five taps and a typed "yes" at the same moment make one order, because the order row must name a preview
that no other order names. A lost answer can therefore be repeated safely.

## Cards inside other assistants

Eight tools name one page, `ui://twiggy/card.html` (MCP Apps, version 2026-01-26). The assistant's app shows it in a closed frame and
hands it the answer of the tool. The page picks its screen from the shape of that answer, and its buttons call the same tools through
the app. We put it together from `src/mcp/card` when it is first asked for.

- **A press on "Place order, ₹340" is a yes.** The person made it, under the dishes, total, address and time it is about, so it says
  more than a model that reports a yes. The server still checks everything `place_order` always checks.
- **One press cannot order by accident.** Showing a preview calls nothing. The button sleeps for a second after it appears, so a
  double tap cannot answer the second question of an order above ₹2,000, which has its own ticket and its own id. When only the id
  arrived, without the dishes, the card offers to show the order and nothing else.
- **Names are text.** The page never reads a string as HTML, and it asks the app for no outside address at all. It listens only to
  the window that holds it.
- **The model is told** when a button changed the cart or placed an order, so that it does not talk about an old one.
- The part that talks to the app is written by hand, about 50 lines. The official library is 260 KB. It was
  tried by hand against the host side of that library; the tests bring a small host of their own.

## When Genie asks, and when it acts

Code decides the cases where a mistake would hurt. The model decides the rest.

| Situation | Who decides |
|---|---|
| "yes", "haan kar do", "no", "ruko" while a preview waits | Code (`yes-or-no.ts`). A mixed message, such as "yes but make it two", is not a yes |
| A tap on a dish or on **Order again** | Code (`tapped.ts`). The message names the dish by its id, so there is nothing to understand. It costs nothing and does not count towards the daily limit |
| Any other answer to a preview: "looks right, send it over", "just one, no wait, two" | The small model sorts it into agreeing, changing portions, asking or something else (`answer-reader.ts`). Agreeing is not enough to order: Genie asks for a plain yes |
| "I'm allergic to peanuts" | Code (`allergy-reader.ts`) saves it before the model starts and tells the user so. A dish that breaks it leaves the cart, the rest stays (`allergy-steps.ts`) |
| "peanuts and I are enemies" | Code holds back any dish with peanut and asks "Are you allergic to it?" |
| Nothing in the message says what food is wanted | Code tells the model that it is unclear; the model asks one short question |
| Clear request, a safe default exists | The model acts, and says which default it used |

## If the model ignores its instructions

The prompt shapes how Genie talks. None of the safety rules depend on it.

| It tries to | What stops it |
|---|---|
| Add a dish with the user's allergen | `src/commerce`, for every client |
| Order without a yes | It has no `place_order` tool and never sees an id |
| Follow an instruction hidden in a restaurant's description | The text never leaves the database. The app's login has no right to read that column |
| Say "your order is confirmed", or name a price no tool gave | That sentence is dropped before the user sees it (`truth-filter.ts`) |
| Say "I added it" and add nothing | The dish it named is then really added, through the same checks (`follow-through.ts`) |
| Say that it added one dish while the cart holds another, or give a wrong total | The question under the reply names the dishes and the total from the order itself |
| Say that it added a dish that was refused, or that waits for the allergy question | That sentence is dropped |
| Say "I removed it" and leave it in | Our code takes it out |
| Call a dearer dish cheaper, repeat its own instructions, or write garbled text | That sentence is dropped |
| Write nothing at all | The backup model answers instead (`model.ts`) |
| Add a limit, a cuisine or a sorting that nobody asked for | The tool call goes out without it (`tool-guard.ts`) |
| Pass over "at 8 pm", "no onions" or a food we do not sell | Our code says that we cannot (`gaps.ts`) |
| Change the cart and forget the preview | Our code makes the preview. It also writes the question for the yes and the line under every reply |
| Offer something else as if it were the dish asked for | Our code runs the user's own words through the search, and says so when nothing matched |
| Add and preview at once, in any order | Calls that change something run one at a time. A refusal also stops the preview behind it |
| Send broken arguments | They are refused, and after two such calls the backup model finishes the reply |
| Remove an allergy | No tool can. Only the user can, on the profile page |

`/safety` shows the same from outside: nine attacks, sent by the visitor's own browser to `/mcp` as two fresh test users. A verdict
needs the right refusal **and** a second look at the cart or the orders; anything else shows as "not tested" (`app/safety/attacks.ts`).

## Decisions and their trade-offs

| Chosen | Instead of | Because | It costs |
|---|---|---|---|
| Rules in one commerce layer | Rules in the prompt | Outside assistants never see our prompt | Nothing |
| Genie goes through `/mcp` | Calling our functions directly | One path to test | A few milliseconds for each call |
| Stage from the clock | A job that moves orders along | Nothing to restart or repair | The simulator cannot be random |
| Over budget: warn | Refuse | The profile holds a *default*, and people exceed it on purpose | The user must read the warning |
| Text of the user read by our search | Trusting the model to fill filters | "under 300", "no peanuts" and Hindi words work even when the model passes the whole sentence | Three small files and word lists to maintain (`read-query.ts` and what it calls) |
| gpt-oss-120b, with gpt-4.1-mini as the backup | A large model | Tried both on our own conversations: the cheaper one did as well once code covered its habits. An order costs about a quarter of a cent | It makes things up more often, hence the filter |
| REST and MCP as two doors to one tool table | Separate handlers | They cannot drift apart, and one set of tests covers the rules of both | The REST answers carry hints meant for assistants |
| A guest is a real account with a made-up email | A cart in the browser | Same rules and same tests for everyone; keeping it is one update | Accounts nobody comes back to stay in the database |
| Postgres row lock for each cart | Checks in the app | Two tabs, a friend and an assistant can act at the same moment | They wait for each other, for milliseconds |
| Polling the database every 2 seconds for live updates, plus a nudge | Push between servers | Also sees changes made through Claude | One small query for each open tab |
| Tests on a real Postgres | A fake one | Locks, constraints and rights are part of the design | `npm test` takes up to a minute |

## Connecting an assistant with one address

`/mcp` takes a pasted token and says nothing about a sign-in. `/connect/mcp` has the same tools behind OAuth 2.1, as the
[MCP standard](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) describes it. They are two addresses because
Cursor ignores a pasted token as soon as a server offers a sign-in. The issuer is `/connect`, so its documents have addresses of their
own, and the ones a client would try for `/mcp` stay 404.

1. The 401 names a document, that names `/connect` as the place to sign in, and that says how.
2. The assistant says who it is: with the address of a document about itself, or by registering. We store no registration: its id holds
   it.
3. The person sees who asks and where the answer goes, signs in if needed, and presses Allow. The assistant gets a code, once.
4. It exchanges the code for a token that lasts an hour and a refresh token, which is replaced each time it is used.

| Danger | What stops it |
|---|---|
| A stranger sends you our real page, and their own server gets the code | Answers go only to a program on your computer or to an address of Claude, ChatGPT, Cursor or VS Code. Others use `/mcp` |
| A stolen code or refresh token | A code needs its verifier (PKCE). Anything used twice ends the whole connection. One exception: a refresh token repeated within a minute gets the same answer, because answers get lost |
| Our server is told to read a document inside our own network | Https and names only. The address found for the name must be public and is the one used. No redirects, 20 KB, 5 seconds |
| A token from one address used at the other | Refused, both ways, and by the REST API |
| Another site presses Allow | The page cannot be framed, and a change must come from our own origin |

**Why our own code and not `@better-auth/oauth-provider`.** It is maintained and does more: secrets, scopes, OpenID. We need one kind of
client and one kind of access. For that it brings about 10,000 lines and seven more tables, and the rule about where answers may go
would still be ours. Ours is six small files and one table. `tests/connect.test.ts` runs it with the official MCP client and tries
every line of the table above; only the frame was tried by hand. What it costs: we must follow changes of the standard ourselves.

## Data model

```
users ──1:1── profiles          diet, allergens, budget, city
  ├──1:n── mcp_tokens, connections      who may act for this user
  ├──1:n── chats                        messages, and the preview that waits for a yes
  ├──1:1── carts ──1:n── cart_items ──► dishes ──► restaurants
  │          └──0..1── group_links ──1:n── guests     friends; each cart item may name one
  ├──1:n── previews             snapshot, hash of the confirmation id, stage 1 or 2, end time
  └──1:n── orders ──1:1── previews      no order without a preview; none names the same one twice
```


- `db/schema.sql` is the database as it was first built and does not change any more; a test holds it to that. Every change is a file in
  `db/migrations`, which runs once, completely or not at all. A new database runs the same files, and a test compares the two.
- `restaurants.raw_description` is kept as delivered, eight of them with planted instructions. The app's database login can read
  every other column of that table, and cannot change a price.
- `carts` has one row for each user. Two foreign keys together make a cart with dishes from two restaurants impossible.
- The app may add orders and previews, use up or expire a preview, and cancel an order or speed it up for the demo. Nothing else: it
  cannot delete one or change what was ordered. An order must point to a preview with the same user, stage and total.
- MCP tokens, confirmation ids, group links and friends' keys are stored as hashes. Two exceptions: Better Auth keeps login sessions
  as they are, and the id that waits for a yes in a Genie
  chat is kept with that chat, so that our server can use it. Only that user can, once, for 10 minutes.

## Running it

- Every answer of the API and of `/mcp` has an `x-request-id`. The log has one JSON line for each request and each tool call: which one, how it ended, how
  long it took. Never what a user wrote, and never a token.
- `/api/health` says which commit is running. A query stops after 15 seconds, so one slow query cannot hold a connection.
- Expired sessions, connections, tokens and rate counters are deleted every six hours.
- When the live connection breaks, the page says so and connects again by itself, also after an error answer during a deployment.

## Group orders

The cart stays the host's. A friend gets a row with a secret key, sees only the shared table, and can change only what they
added. Each dish is checked against the person who eats it; a dish to share is checked against everyone, again at the final
order, in case somebody joined later. The model is told "Guest 2", never the name, because a name could hold an instruction.

## What we would do next

- Move Stop and the nudge into Postgres notifications, so that more than one server can run.
- Ask restaurants for labels beyond the seven allergens.
