# PackPass Cloud: development plan

Last updated: 2026-12-24
Status: Phase 2 in progress

Cost and limit figures were checked against vendor pricing on 2026-12-23.

PackPass is a mobile-first web app where students find campus events on a map, hold seats, check out and get a QR ticket. Clubs run their own pages, door staff check people in, and admins approve clubs and events.

This is the portfolio version, built with TypeScript on AWS. It is separate from the course version in `../packpass/` (PHP and MySQL), which stays unchanged. We reuse its designs, campus map, page flows and business rules, but not its PHP code.

## 1. Goals

1. **No seat is ever sold twice.** 200 buyers going for 10 seats must give exactly 10 winners, and every loser gets an answer within 5 seconds. An answer is a clear "seat taken" response, or a `429` with a `Retry-After` header. A timeout, a dropped connection or a `5xx` is a failure.
2. **Very low cost.** About $0-2 a month for under 50 users, with the app idle most of the time.
3. **Production habits.** Automated tests, infrastructure as code, automatic deployment, rollback, monitoring and backups.
4. **Easy to explain.** Every main decision is written down, ready for interviews.

### Not in the first version

Real payments, boosted events, heat map, waitlist and reminder emails.

## 2. Stack and monthly cost

Prices are in USD. Main prices and free limits were checked on 2026-12-23. Cents-level amounts and the domain price are estimates.

| Layer | Technology | Cost per month |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, React Router, Tailwind CSS | $0 |
| Website hosting | S3 and the CloudFront flat-rate Free plan: 100 GB transfer, 1M requests, 5 firewall rules, one distribution, Route 53 DNS, TLS certificate, no overage charges | $0 |
| API | Node, TypeScript, Express, Zod | $0 |
| API hosting | AWS Lambda (Docker image) and API Gateway | $0 to a few cents |
| Database | PostgreSQL on Neon Free, with Drizzle | $0 |
| Login | Our own cookie sessions, two-step login for admins and club owners | $0 |
| Photos and backups | S3 | a few cents |
| Email | Amazon SES | a few cents |
| Docker images | Amazon ECR | about $0.10 |
| Passwords and keys | AWS Parameter Store | $0 |
| Logs and alerts | CloudWatch (14-day logs), $5 budget alert | $0 to a few cents |
| Infrastructure | Terraform | $0 |
| CI/CD | GitHub Actions with OIDC, public repo | $0 |
| Tests | Vitest, Playwright, 200-buyers test | $0 |
| Payments | Simulated checkout | $0 |
| **Running total** | | **about $0-2** |
| Domain (optional) | About $10-20 a year | about $1-2 |

CloudFront has two pricing models, and only one can be used for a distribution:

- **Flat-rate Free (chosen):** $0, 100 GB and 1M requests a month, firewall and DNS included.
- **Pay-as-you-go free tier:** 1 TB and 10M requests a month, but no firewall or DNS included.

A demo with under 50 users stays far below 100 GB, so the included firewall and DNS matter more than the extra traffic.

### Rules that keep the bill low

- No load balancer, NAT gateway or always-on database.
- No every-minute jobs, because they keep the database awake. Expired seat holds are checked when someone opens or books seats.
- Limit the API to 250 copies at once (Lambda reserved concurrency). This bounds a runaway bill but stays above the 200 buyers in Goal 1, so buyers are not refused by the cap itself. Neon's pooled address accepts up to 10,000 client connections, so the limits that matter are this cap and Neon's 100 compute hours a month.
- Delete logs after 14 days and old Docker images automatically.
- A $5 budget alert sends an email. It does not stop spending.

## 3. Architecture

```
Browser
  |
CloudFront (HTTPS, firewall, caching)
  |-- /*        --> S3 (React app)
  |-- /photos/* --> S3 (event and club photos)
  |-- /api/*    --> API Gateway --> Lambda (Express API) --> Neon PostgreSQL
                                      |--> SES (email)
                                      |--> S3 (photo uploads)

GitHub Actions --> tests --> Terraform and deploy --> AWS
```

The website and API share one address, so login cookies stay simple and secure.

## 4. Project structure

```
packpass-cloud/
  apps/
    web/          React app
    api/          Express API
  packages/
    shared/       Zod rules and types used by both
  db/             schema, migrations, demo data
  infra/          Terraform
  tests/
    e2e/          Playwright browser tests
    concurrency/  200 buyers, 10 seats
  docs/           decisions, diagrams, runbook
  .github/workflows/
  docker-compose.yml
  PLAN.md
```

## 5. Database

The starting point is the course app's 19 tables, rewritten for PostgreSQL.

| Area | Tables |
| --- | --- |
| Accounts | `users`, `user_tokens` |
| Clubs | `clubs`, `club_members`, `club_invites`, `follows` |
| Events | `venues`, `events`, `ticket_types`, `saved_events` |
| Ticketing | `seats`, `orders`, `tickets` |
| Safety and admin | `reports`, `audit_log`, `admin_settings`, `rate_hits` |
| Messages | `notifications`, `mail_outbox` |
| **New** | `sessions`, `two_factor_secrets`, `recovery_codes` |

### How a seat is never sold twice

The API connects with plain `pg` over TCP, using Neon's pooled (`-pooler`) address in production. It never uses Neon's HTTP `neon()` function, which cannot hold a transaction open and so cannot do `SELECT ... FOR UPDATE`. All the points below depend on this.

1. Holding and buying each run in one short transaction.
2. The seat rows are locked with `SELECT ... FOR UPDATE`, always in the same order, to avoid deadlocks.
3. The wait for a lock is limited, so losers get a quick "Seat just taken" message.
4. Deadlocks and serialization errors are retried a few times.
5. A unique index allows only one active ticket per seat, as the last line of defence.
6. Emails are sent after the transaction finishes, never inside it.

## 6. Phases

Phases 1-5 run on the Mac and cost nothing. Each phase is its own pull request, and tests must pass before it is merged.

### Phase 1: Foundation

Detailed steps: [docs/phase-1.md](docs/phase-1.md)

- [x] Create the project folders and GitHub repo
- [x] Set up the React app, Express API and shared package
- [x] Docker Compose with PostgreSQL and a local email inbox
- [x] Database schema, migrations and demo data
- [x] Error handling, logging and a health check page
- [x] GitHub Actions: type check, lint, tests, Docker build, secret scan

**Done when:** one command starts everything, and all checks pass on GitHub.

### Phase 2: Accounts and events (API)

Detailed steps: [docs/phase-2.md](docs/phase-2.md)

- [x] Sign up, email confirmation, login, logout, password reset
- [x] Sessions, CSRF protection, login lockout, rate limits
- [ ] Roles: guest, student, door staff, organizer, club owner, admin
- [ ] Event list, event details, search and filters
- [ ] Tests that try to break the role rules, such as opening another club's data

**Done when:** each role can only do what it is allowed to do.

### Phase 3: Ticketing (API)

- [ ] Seat availability and 10-minute holds
- [ ] General admission and free RSVP
- [ ] Simulated checkout with approve and decline
- [ ] QR tickets with a random token, cancellation, per-person ticket limit
- [ ] Door check-in where the first scan wins
- [ ] 200-buyers test, run on every pull request against PostgreSQL in Docker, never the production database

**Done when:** 200 buyers and 10 seats give exactly 10 winners, no double bookings, and every loser is answered within 5 seconds, as defined in Goal 1.

### Phase 4: Student screens

- [ ] Rebuild the design components in React and Tailwind (the tokens moved in Phase 1)
- [ ] Campus map with event pins and drag-up event list
- [ ] Event, seat map, checkout and ticket screens
- [ ] Login, sign up, password reset, profile and settings
- [ ] Saved events and notifications
- [ ] Loading, empty and error states, keyboard and screen reader support

**Done when:** a student can go from the map to a QR ticket on a phone.

### Early launch (recommended, after Phase 4)

Do the main parts of Phase 6 here to get a live link sooner and find deployment problems early. Clubs and admin are then released through the same pipeline.

### Phase 5: Clubs and admin

- [ ] Club list, club pages, follow, apply for a club
- [ ] Club dashboard, members and invitations
- [ ] Event editor with map venue picker and photo upload
- [ ] Door scanner and attendee list with CSV export
- [ ] Admin: approvals, users, reports, settings, buildings, audit log
- [ ] Two-step login, required for admins and club owners

**Done when:** every role's main tasks pass automated browser tests.

### Phase 6: AWS launch

- [ ] Budget alert first, before anything else is created
- [ ] Terraform for S3, CloudFront, API Gateway, Lambda, ECR, SES and Parameter Store
- [ ] Neon project for production, with a separate branch for testing
- [ ] GitHub Actions deploys with OIDC, so no AWS keys are stored in GitHub
- [ ] Smoke test after each deployment, and a one-step rollback
- [ ] Alerts for errors and slow responses
- [ ] Scheduled database backup to S3
- [ ] A production setup with no demo accounts or shared passwords

**Done when:** the live link works, and a bad release can be rolled back.

### Phase 7: Polish and portfolio

- [ ] Security review
- [ ] Speed and accessibility checks
- [ ] Practise restoring a backup
- [ ] README, architecture diagram and decision notes
- [ ] Write the project case study

**Done when:** the app can be demoed and every part can be explained.

## 7. What is needed from Ahsan

| When | What |
| --- | --- |
| Phase 1 | Approve creating a new GitHub repo |
| Before launch | Create a Neon account |
| Before launch | Check the AWS account: free credits, two-step login on the main account |
| Before launch | Buy or choose a domain |
| Early in the launch | Request SES approval to send email to anyone |
| Every phase | Try the result and approve it before the next phase |

## 8. Risks

| Risk | Plan |
| --- | --- |
| Neon Free limits: 100 compute hours a month, 1 GB storage per project, 5 GB egress a month, 10 branches per project | Watch usage, run load tests on local PostgreSQL, avoid background jobs, move to pay-as-you-go if needed |
| First visit after idle time is slower | Show the page immediately from CloudFront while the API and database wake up |
| Bots or a bug run up usage | Rate limits, a cap on API copies, budget alert |
| SES approval is slow or refused | Apply early, and test with verified addresses until then |
| CloudFront Free plan may need a manual step | Write the step in the runbook if Terraform cannot do it |
| Data is stored in the US (Neon has no Canadian region) | Fine for demo data. Check TRU's rules before real students use it |
| Checkout is simulated | Keep public events free, and label the paid demo clearly |

### Verify at launch

- [ ] What the CloudFront Free plan does when it reaches 100 GB or 1M requests. Record the answer in the runbook.
- [ ] Whether Terraform can create and manage the flat-rate plan, or a console step is needed.
- [ ] Whether the AWS account's Lambda concurrency quota allows reserving 250. New accounts can start much lower.
- [ ] SES approval to send email to anyone.

## 9. Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Language | TypeScript for frontend and API | One language, shared rules and types |
| Styling | Tailwind CSS, with the PackPass design tokens as its theme | Widely used, and only our own colors and sizes are available |
| Database | PostgreSQL | Strong row locking, widely used |
| Database host | Neon, over Supabase and Aurora | Free, wakes by itself, no weekly pause to fix by hand |
| Database driver | `pg` over TCP | Holds the row locks Goal 1 needs, and works the same on local PostgreSQL and Neon |
| API hosting | Lambda, over ECS Fargate | No cost while idle, and the Docker image can move to Fargate later |
| Login | Built in the API | Full control, and no paid service |
| Payments | Simulated | No fees or card data in the first version |

## 10. Next step

Finish Phase 2 on the Mac. Nothing is created on AWS or Neon until the launch step is approved.
