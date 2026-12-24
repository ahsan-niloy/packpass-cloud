# Phase 2: Accounts and events (API)

Written: 2026-12-24
Status: in progress
Parent plan: [PLAN.md](../PLAN.md)

**Goal:** people can sign up, log in and look up events through the API, and each role can only do what it is allowed to do.

**Not in this phase:** screens (Phase 4), booking (Phase 3), creating and editing events or clubs (Phase 5), two-step login (Phase 5).

The rules come from the course app. Where this version differs, the reason is written below.

## Pull requests

| Pull request | What it adds |
| --- | --- |
| 1. Accounts | Sign up, email confirmation, login, logout, password reset, sessions, CSRF protection, lockout, rate limits |
| 2. Events | Event list, event details, search and filters |
| 3. Roles | One place that decides who may do what, the first club and admin endpoints, and tests that try to break the rules |

## 1. Accounts

| Endpoint | What it does |
| --- | --- |
| `POST /api/auth/register` | Creates an account and sends a confirmation link |
| `POST /api/auth/verify-email` | Confirms the email with the token from the link |
| `POST /api/auth/resend-verification` | Sends a new confirmation link. Needs a login |
| `POST /api/auth/login` | Starts a session |
| `POST /api/auth/logout` | Ends this session |
| `GET /api/auth/me` | The logged in person, or `null` |
| `POST /api/auth/forgot-password` | Sends a reset link |
| `POST /api/auth/reset-password` | Sets a new password with the token from the link, and logs out every device |

Rules:

- **Sessions.** The cookie holds a random value, and the database keeps only its hash. People stay logged in for 30 days after their last visit (an admin setting), also after closing the browser. The course app's 60 minutes was too strict for an event app. Only three things end a session early: logging out, a forgotten password being reset, or an admin suspending the account. See [decision 5](decisions/0005-sessions.md).
- **CSRF.** The cookie is `SameSite=Lax`, and requests that change something are refused when the browser says they come from another website.
- **Links.** Confirmation links work for 24 hours and reset links for 30 minutes, once. A new link replaces the old one. Only hashes are stored, so links are not copied to `mail_outbox` as they were in the course app.
- **Nothing reveals who has an account.** Sign up, login and "forgot password" answer the same way for known and unknown emails, and take about the same time.
- **Lockout.** After 5 wrong passwords, logins for that email pause for 15 minutes (admin settings). A password reset lifts the pause.
- **Rate limits.** A shared campus network can put many students behind one IP address, so limits per address are higher than in the course app, and limits per email are added.

| Action | Per email or account | Per IP address |
| --- | --- | --- |
| Wrong password | 5 in 15 minutes | 30 in 15 minutes |
| Sign up | 3 in 15 minutes | 30 in 60 minutes |
| Forgot password | 3 in 15 minutes | 20 in 15 minutes |
| Resend confirmation | 3 in 15 minutes | |
| Use a link | | 30 in 15 minutes |

**Check:** tests cover each rule above, including guesses sent at the same moment, and a real email arrives in Mailpit.

## 2. Events

- `GET /api/events`: published events that are not over, soonest first. Search by text, and filter by date, price, category and building. Results come in pages.
- `GET /api/events/:id`: details, host, building, ticket types, places left and why tickets are closed, if they are
- Places left never count an expired hold as taken
- "Today" and "this week" mean Kamloops time
- Drafts and events waiting for approval look like a 404 to everyone who cannot manage them

**Check:** tests cover each filter, odd search text such as `%` and `_`, and hidden events.

## 3. Roles

| Role | How a person gets it |
| --- | --- |
| Guest | Not logged in |
| Student | Any account. A confirmed email is needed to get tickets or host |
| Door staff, organizer, owner | Membership of one club. It gives nothing in other clubs |
| Admin | `users.role` |

- One module answers questions such as "can this person manage this event?", and every endpoint uses it
- First protected endpoints: a club's events and members, and the admin user list
- A table of every role against every protected endpoint, tested in full, so a new endpoint without a rule fails the tests

**Check:** each role gets exactly the answers in the table, and changing an id in the address never opens another club's data.

## Before launch (Phase 6)

- Set `PROXY_HOPS` so that the API sees the visitor's IP address and not CloudFront's. Until then every visitor would share one rate limit. Test it with a forged `X-Forwarded-For` header.
- CloudFront and API Gateway must pass on the `Origin` and `Sec-Fetch-Site` headers and the cookie.
- `APP_URL` must be the public `https` address. This also switches the cookie to its secure form.

## Done when

- [ ] Every endpoint above works and is tested
- [ ] Each role can only do what it is allowed to do
- [ ] All GitHub checks pass on the main branch
- [ ] Ahsan has tried it and approved Phase 3
