# 4. How a seat is never sold twice

Date: 2026-12-23
Status: accepted. The database rules exist, and the booking code comes in Phase 3

## Situation

When 200 people go for 10 seats at the same moment, exactly 10 must win, and everyone else needs an answer within 5 seconds. Checking that a seat is free and then saving it is not enough, because two people can check at the same time.

## Decision

Two layers protect every seat.

**The booking code (Phase 3)**

1. Holding and buying each run in one short transaction.
2. The seat rows are locked with `SELECT ... FOR UPDATE`, always in the same order, so two buyers cannot block each other forever.
3. Waiting for a lock is limited, so losers quickly see that the seat was taken.
4. Deadlocks and serialization errors are retried a few times.
5. Emails are sent after the transaction, never inside it.

**The database (done in Phase 1)**

- A unique index allows only one ticket per seat that is not cancelled.
- A ticket's seat must belong to the same event as the ticket.
- A held seat must have an expiry time, and no other seat may have one.

## Why

- The locks give people a clear answer. The database rules still hold if the code has a bug.
- PostgreSQL does all of this, so there is no extra queue or lock service to run and pay for.
- Expired holds are checked when someone opens or books seats, so no timer keeps the database awake.

## What it costs us

- Buyers of the same seat wait for each other for a moment.
- An expired hold can stay in the table until someone looks at that event, so every query must check the expiry time and not only the status.
