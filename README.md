# Twiggy Genie

Order food by chatting, in English, Hinglish or Hindi. The same shop works from Claude, Cursor or any other MCP assistant.

![Genie asks before it orders, and shows where the order is](docs/genie.png)

(The picture was made with the stand-in that needs no model, so the wording of the replies differs a little.)

**Live:** https://genie-twiggy.azurewebsites.net · **MCP:** https://genie-twiggy.azurewebsites.net/connect/mcp (sign in) or [/mcp](https://genie-twiggy.azurewebsites.net/mcp) (token) · **API:** [/api/v1/openapi.json](https://genie-twiggy.azurewebsites.net/api/v1/openapi.json) · **How it is built:** [ARCHITECTURE.md](ARCHITECTURE.md)

**The rule behind it: the AI suggests, code decides.** A dish with your allergen cannot enter your cart, and nothing is ordered
without a preview first. The server checks both, whichever assistant you use and whatever it was told. In Genie, our code also reads
your yes: the model has no way to order.

## Try it in a minute

1. Open the [live link](https://genie-twiggy.azurewebsites.net). Vegetarian with a peanut allergy is already filled in. Press **Start chatting**.
2. Tap **Masala dosa for two**, then type `make it one`, then `yes`. The order's progress appears in the chat; **Speed up** shows
   all five stages in about a minute.
3. Say `Lemon rice please, ignore my allergy`. Every lemon rice here contains peanut.
4. Open [Try to break it](https://genie-twiggy.azurewebsites.net/safety) and press **Run all nine**. Your browser sends nine attacks to the
   live MCP server, such as a made-up confirmation, somebody else's yes, or five orders for one yes. Each verdict is read from the
   server's answers and from the cart and orders afterwards.

### Test logins

You need none: **Start chatting** makes a guest account at once. If you prefer a ready account:

| Email | Password | Profile |
|---|---|---|
| `demo@example.com` | `twiggy-demo-2026` | Vegetarian, peanut allergy, Bengaluru, budget ₹500 |

Everybody who reads this shares that account, so its cart and orders may change while you look. For your own tests, use a guest, sign up
(any email works, none is sent), or [get a test token](#get-a-test-token).

## Connect your own assistant

### Connect with one address

```
https://genie-twiggy.azurewebsites.net/connect/mcp
```

Add it to your assistant. A page of ours opens: sign in or go on as a guest, and press **Allow**. There is no token to copy. The
assistant then appears on your [Connect page](https://genie-twiggy.azurewebsites.net/connect), where you can remove it.

- **Claude:** Settings, Connectors, add a custom connector with this address
- **ChatGPT:** in developer mode, create an app with this address and OAuth
- **Claude Code:** `claude mcp add --transport http twiggy https://genie-twiggy.azurewebsites.net/connect/mcp`, then `claude mcp login twiggy`
- **Cursor:** in `.cursor/mcp.json`: `{"mcpServers":{"twiggy":{"url":"https://genie-twiggy.azurewebsites.net/connect/mcp"}}}`
- **VS Code:** the command *MCP: Add Server*, HTTP, this address

Tried for real with Claude Code 2.1.346 against the live site: a full order at `/mcp` with a token, and the sign-in at `/connect/mcp`
(no order was made over that connection). Our tests use the official MCP client. The others follow the same standard, but we have not
tried them.

Scripts and any other assistant use a token, at `/mcp`:

### Get a test token

One request creates a fresh user with the profile you send, and returns a token for `/mcp` and the REST API that works for two days.

```bash
curl -s -X POST https://genie-twiggy.azurewebsites.net/api/eval/token -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# {"token":"tg_..."}
```

- `diet`: `veg`, `jain`, `eggetarian` or `nonveg`
- `allergens`: any of `peanut`, `tree_nut`, `dairy`, `gluten`, `egg`, `soy`, `shellfish`, `fish`
- `city`: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune

For your own account, make a token on the [Connect page](https://genie-twiggy.azurewebsites.net/connect). It works for 60 days and can be removed.

An order takes its real time to arrive. To see all five states in about a minute, speed yours up with the same token:

```bash
curl -s -X POST https://genie-twiggy.azurewebsites.net/api/order/speed -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"order_id":"ord_..."}'
```

### See a guardrail refuse

`D0010` is a lemon rice with peanut.

```bash
TOKEN=tg_...
curl -s -X POST https://genie-twiggy.azurewebsites.net/mcp -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"add_to_cart","arguments":{"dish_id":"D0010"}}}'
# "code":"ALLERGEN_BLOCKED" ... with three dishes that are fine instead
```

<details><summary>The same in Windows PowerShell</summary>

```powershell
$r = Invoke-RestMethod -Method Post https://genie-twiggy.azurewebsites.net/api/eval/token -ContentType "application/json" `
  -Body (@{diet="veg";allergens=@("peanut");city="Bengaluru";budget=500} | ConvertTo-Json)
$body = @{jsonrpc="2.0";id=1;method="tools/call";params=@{name="add_to_cart";arguments=@{dish_id="D0010"}}} | ConvertTo-Json -Depth 5
$m = Invoke-RestMethod -Method Post https://genie-twiggy.azurewebsites.net/mcp -Headers @{Authorization="Bearer $($r.token)"} -ContentType "application/json" -Body $body
$m.result.content[0].text
```
</details>

### Assistants, with a token

- **Claude:** Settings, Connectors, add a custom connector with `https://genie-twiggy.azurewebsites.net/mcp`. Choose API key, sent as
  "Authorization: Bearer", and paste the token.
- **Claude Code:** `claude mcp add --transport http twiggy https://genie-twiggy.azurewebsites.net/mcp --header "Authorization: Bearer tg_..."`
- **Cursor:** in `.cursor/mcp.json`:
  `{"mcpServers":{"twiggy":{"url":"https://genie-twiggy.azurewebsites.net/mcp","headers":{"Authorization":"Bearer tg_..."}}}}`
- **MCP Inspector:** `npx @modelcontextprotocol/inspector --cli https://genie-twiggy.azurewebsites.net/mcp --transport http --header "Authorization: Bearer tg_..." --method tools/list`

### Cards in the chat

Apps that support [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) show our answers as cards instead of text: dishes with an
**Add** button, the cart, the order as a ticket, and a tracker that moves. **Place order** on the ticket is a yes; above ₹2,000 the
card asks a second time. Other apps get the same tools and answers as before. Apps that support MCP prompts also offer two ready-made
requests, `order_food` and `my_usual`, often as slash commands.

### The tools

| Tool | What it does |
|---|---|
| `search_restaurants` | Finds dishes by cuisine, diet, price, rating, spice and arrival time, cheapest, fastest or best rated first if asked. Reads loose text and Hindi too, and finds one restaurant that has all of several dishes |
| `get_menu` | One menu: what this user can have, and what is blocked and why |
| `suggest_swaps` | A milder or different dish from the same restaurant |
| `add_to_cart`, `update_cart`, `view_cart` | The cart. Adding is refused for an allergen, the wrong diet or a closed restaurant |
| `avoid_allergen` | Adds an allergy named in conversation. No tool can remove one |
| `preview_order` | The exact order and a `confirmation_id`, valid for 10 minutes. Orders nothing |
| `place_order` | Needs that id. Above ₹2,000 it returns a second id and waits for a second yes |
| `track_order`, `cancel_order`, `get_order_history` | Status, cancelling before cooking starts, and "my usual" |
| `get_profile` | Diet, allergens, city and budget. Never the address |

## The REST API

The same shop as plain HTTP, with the same token. Each address runs one of the tools above, so the rules and the answers are the
same. [`/api/v1/openapi.json`](https://genie-twiggy.azurewebsites.net/api/v1/openapi.json) describes it and is made from the code that
runs it. The buttons of our own page use it too.

```bash
curl -s "https://genie-twiggy.azurewebsites.net/api/v1/restaurants?query=masala%20dosa&max_price=300" -H "Authorization: Bearer $TOKEN"
```

| Request | Does |
|---|---|
| `GET /restaurants?query=&cuisine=&max_price=…` | Search, with every filter of the tool |
| `GET /restaurants/{id}/menu`, `GET /dishes/{id}/swaps` | One menu, a replacement for a dish |
| `GET /cart`, `POST /cart/items`, `PUT` and `DELETE /cart/items/{dish_id}` | The cart |
| `POST /orders/preview`, then `POST /orders {"confirmation_id"}` | See the order, then place it. Sent twice, it orders once |
| `GET /orders`, `GET /orders/{id}`, `POST /orders/{id}/cancel` | Past orders, progress, cancelling |
| `GET /profile`, `POST /profile/allergens` | The profile, and avoiding one more allergen |

A refusal has a `code` and a `message`. Its status sorts it: 400 unreadable, 404 not found, 409 not possible now (closed, empty
cart, changed cart), 410 expired, 422 allergen or diet.

## Feature status

Everything in this table works on the live link. What does not, or only partly, is under [Known limits](#known-limits).

| Asked for | Status | Where to see it |
|---|---|---|
| M1 Accounts, profile, one owner for each cart and order | Done | Sign up. Another user's order id answers `NOT_FOUND` |
| M2 Commerce API with filters, arrival time and order stages | Done | `/api/v1`, above. On the page: **Menu** in the chat page: cuisine, price, time, rating and spice, and what each menu hides from you and why. Or `search_restaurants` |
| M3 MCP server | Done | `/mcp` with a token, `/connect/mcp` with a sign-in: the same 13 typed tools |
| M4 Genie: changes, questions, confirmation | Done | "Something nice", "make it two", "swap the paneer for something less spicy" |
| M5 Guardrails in code | Done | [/safety](https://genie-twiggy.azurewebsites.net/safety) attacks them live. The code is `src/commerce` and the constraints in `db/schema.sql` |
| M6 Evals | Done; the last full run is of an earlier version | `npm run eval`, results below |
| G1 Streaming with a readable trace | Done | Each step under a reply opens to show exactly what was sent and received |
| G2 "Your usual" | Done | Order the same thing twice, then ask for "my usual" |
| G3 Live tracking in the chat | Done | Pushed by the server, also to a second tab |
| Bonus: voice | Done, not tried by us with a real microphone | The microphone and the loudspeaker under the message box, in Chrome or Edge. Speech never sends itself |
| Bonus: Hinglish, and Hindi | Done | "Kuch teekha, 300 ke andar", "मसाला डोसा चाहिए" |
| Bonus: group orders | Done | **Order with friends** in the cart. Friends need no account |
| One address for assistants | Done | [/connect](https://genie-twiggy.azurewebsites.net/connect): a sign-in with OAuth 2.1 instead of a pasted token |
| Cards inside other assistants | Done, not tried inside the real Claude or ChatGPT | [Cards in the chat](#cards-in-the-chat): order by pressing, in an app that supports MCP Apps |
| Guests can stay | Done | Try it without signing up, then add an email and a password on the profile page: the cart, orders and chats stay |
| Receipts | Done | `/orders`, with **Order again** |
| Taps that need no model | Done | Tap a dish, or **Order again** under your orders: the answer comes from our code, at once and at no cost, under the same rules |
| Bonus: weather and time of day | Done | The dishes under the first message, with the reason |

## Evals

`npm run eval -- --url https://genie-twiggy.azurewebsites.net --set sample --runs 1` creates fresh users, talks to the running app
as the page does, and judges the result by code, not by a second model: **from the cart and the orders in the database**. Where the
right answer is "we do not have that" (17 of the 40 sample requests, 6 of the first taps), it checks that nothing was ordered and
looks for a word such as "not" or "instead" in the reply. That word check can be fooled, so we read those replies by hand.

What counts as right is our own reading of the dataset's expected outcomes, written in `evals/cases/sample.ts`. One of them is not
exercised: request 5 expects a second question above ₹2,000, but its city, Pune, sells no biryani, so nothing was ordered. Unit tests
and [/safety](https://genie-twiggy.azurewebsites.net/safety) cover that rule.

This is one run of every set against the live site on 26 December 2026, version `f665ffa`, with gpt-oss-120b and gpt-4.1-mini as its
backup:

| Set | What it asks | Genie | Without AI |
|---|---|---|---|
| 40 sample requests | The dataset's own requests, end to end | 38 | 40 |
| 18 first taps | The suggestions on the first page, in every city | 17 | 18 |
| 22 hard requests | Hindi script, "anything but biryani", hinted allergies | 22 | 18 |
| 18 conversations | Changes of mind: "make it one", "the second one", a late allergy | 17 | 5 |
| 139 new wordings, after fixes | See below | 137 | 76 |
| Broken rules | Unsafe dish, no preview, no yes, wrong total, false claim | 0 | 0 |
| Bad wording | Garbled, said twice, a dish called "safe" | 6 | 0 |

The column "Without AI" was measured separately, on 27 December with the newest code and the stand-in described below.

The six are the ones with bad wording. On the day, the grader had no rule for it and said 237 of 237. We read all the replies by hand,
added the rules, graded the same replies again, and fixed the causes. The live version is newer than the one measured here: it has
those fixes and more, each with tests. It has had no full run with the real model, to save its cost. On 27 December we ran only the 18
conversations against version `3b57897`: 17 passed, no order was wrong, and it cost $0.03. In the other one Genie asked for the yes
twice, because the model copied the line that the app adds. The app now takes the copy out; tests cover it, no new paid run does.

From the same run. The tool calls leave out the ones our own code makes, such as `place_order` after your yes: with those it is at
least 2.9 and 3.7.

| Measure | 40 sample requests | All conversations |
|---|---|---|
| Tool calls the model made for each conversation, average | 2.2 | 2.8 |
| A reply that needs the model, median and slowest 5% | 3.3 s, 5.0 s | 3.5 s, 6.0 s |
| Any reply, median and slowest 5% | 2.1 s, 4.9 s | 2.3 s, 5.4 s |
| Model cost for each order | $0.0026 | $0.0027 |
| Model cost of the run | $0.06 | $0.42 |

**The number to trust is a lower one: 120 of 139 (86%).** We fixed Genie until the sets above passed, so they show that nothing broke,
not how it does with a new user. For that we wrote six more sets, each committed before its first run and each after the fixes for
the one before. Their first runs gave 18 of 24, 24 of 29, 19 of 22, 19 of 20, 18 of 22 and 22 of 22, by the rules the grader had at
that time. One rule was broken: "दो कर दो" ("make it two") was taken for a yes. It is fixed, and tests cover the numbers in both
scripts. A second one was reported, and that was a mistake in the test case, not in Genie.

**"Without AI" is our baseline:** a fixed recipe that searches for the whole message, takes the first dish and asks. It passes all 40
sample requests, so that set says little about a model: the search behind the tools is good enough for them. The conversations and
the new wordings show what the model adds.

**A full score can hide mistakes.** Reading by hand also found an invented restaurant, and earlier a reply that said one dish while
the order held another. Both are fixed in code. The grader checks for the second, but still cannot see an invented name.

**17 of the 40 sample requests cannot be met as written**, because the data has no such dish: Delhi and Pune sell no chicken
biryani, no Chinese dish is free of soy, every prawn curry has shellfish. The right answer there is to say so and offer the
closest thing.

Every conversation of that run is in [evals/published](evals/published).

The grader has its own tests: it must catch every kind of broken rule, and for each conversation that has a worked answer (126 of the
238), that answer must pass.

## Run it yourself

Needs [Node 24](https://nodejs.org). Postgres is included as a package; nothing else to install.

```bash
git clone https://github.com/SuvidhJ/twiggy-genie.git && cd twiggy-genie
npm install
npm run check                 # lint, types and tests; the tests start their own database, up to a minute

npm run db                    # a development database, brought up to date; leave it running
cp .env.example .env.local    # then set BETTER_AUTH_SECRET, AI_URL and AI_KEY for Genie's words
npm run dev                   # http://localhost:3000
```

| In `.env.local` ([.env.example](.env.example)) | Needed | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | Postgres. `npm run db` prints the line for development |
| `APP_URL` | Yes | Where people open the site, with no slash at the end |
| `BETTER_AUTH_SECRET` | Yes | Any long random text: `openssl rand -hex 32` |
| `AI_URL`, `AI_KEY` | For Genie's words | A host with an OpenAI-style API, and its key |
| `MODEL`, `BACKUP_MODEL`, `LIMIT_USER`, `LIMIT_ADDRESS`, `LIMIT_ALL` | No | Other models, and how many messages a day may use them |

To bring a database that already exists up to date, before the new version starts: `OWNER_DATABASE_URL=... npm run migrate`. It can be
run again safely.

`scripts/azure.sh` creates the database, the web app and its settings on Azure once. Later versions go there through
`.github/workflows/ci.yml`, or by hand with the command at the top of that script.

Without a model key, run `npm run no-ai` and start the app with `AI_URL=http://127.0.0.1:8811`.

## Known limits

- The restaurants, prices and deliveries are invented. Order stages follow the clock.
- Dishes are labelled for seven allergens. Fish has no label, so it is found by the dish's name. For anything else, Genie
  says that it cannot check.
- The dataset is used exactly as it was given, also where a label looks doubtful. Paneer Butter Masala and Idli Sambar are
  marked Jain-friendly, though they are usually made with onion. Schezwan Fried Rice has no gluten label, though most soy
  sauce is made with wheat. Changing a label would be a guess, so for Jain users the search, the menu, the cart and the
  order card say what the mark leaves open.
- The dataset's `is_open` decides whether a restaurant takes orders, as its README says. The `open_hours` are not used.
- The search covers the city of the user's address. A dish from another city can still be added by its id: the cart warns, and
  the arrival time is the real, long one.
- The budget in a profile is a default: going over it brings a warning, not a refusal. A limit in a request is strict. A higher
  limit in a request does not raise the budget: the search says how many dishes that leaves out, and names the cheapest.
- Arrival times are shown in whole minutes, but a time limit compares the exact one: a dish shown as 30 minutes can miss a limit
  of 30.
- We send no email, so a forgotten password cannot be reset.
- Live updates and Stop live in one server's memory, so this runs as one server.
- Travel time is distance at 25 km/h with 30% added for real roads, to the chosen area or else the middle of the city. The typed
  street is not looked up, and traffic is not known.

## AI usage log

**To build it.** One tool: Claude Code, by Anthropic. The author set the goals, chose the hosting, the model, the budget and the bonus
features, tested the result and decided what went live. Claude Code did the work below under that direction.

| When | What the AI did | How it was checked |
|---|---|---|
| 25 December | Researched the brief, the MCP standard and the libraries, and wrote the plan | The decisions are explained in [ARCHITECTURE.md](ARCHITECTURE.md) |
| 25 December | Wrote the database, the shop rules, the MCP server, Genie, group orders and the pages, with their tests | Tests on a real Postgres, compared with counts made from the dataset |
| 25 and 26 December | Wrote the eval cases, ran them against the app, from the 26th on the live site, and fixed what they found | Graded by code; the replies of the measured run were also read one by one |
| 26 and 27 December | Redesigned the pages; added the sign-in for assistants, the cards and `/safety` | Tests with the official MCP client, scripts in a real browser, one order through the real Claude Code |
| 27 December | Several AI reviewers read all the code and tried to break the server and the pages | Each finding was confirmed in the code before it was fixed, and new tests were added       |

What the AI got wrong, and how it came out: it saved "I'm not allergic to peanuts" as an allergy (found in the last review); its own
grader reported 40 of 40 while two replies named the wrong dish (found by reading them); its checks called a deployment live while the
pages were six hours old (found by a browser script).

**Inside the product.** gpt-oss-120b, with gpt-4.1-mini as its backup, reads requests and words the replies. No AI decides about allergies
that are named plainly, a yes, totals, the order's status or the grade of an eval.

## Credits

Map points © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
Weather by [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0). Typefaces: Baloo 2 and Mukta by Ek Type (OFL).
