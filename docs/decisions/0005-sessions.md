# 5. Log in with our own cookie sessions

Date: 2026-12-24
Status: accepted

## Situation

People need to stay logged in, and an admin must be able to lock someone out at once. The website and the API share one address.

## Decision

- After a login, the browser gets a cookie with 256 random bits. The `sessions` table stores only a SHA-256 hash of it.
- People stay logged in for 30 days after their last visit, because this is an event app and not a bank. Each visit starts the count again.
- JavaScript cannot read the cookie (`HttpOnly`). In production it is named `__Host-packpass`, which browsers only accept over HTTPS and only from our exact address.
- Every request that needs a login looks up the session and the account, so a suspension or password reset works on the next request.
- Other websites cannot act for a logged in person: the cookie is `SameSite=Lax`, and changes are refused when `Sec-Fetch-Site` or `Origin` shows another website.

## Why

- Signed tokens (JWT) avoid the database lookup, but stay valid until they expire. Cancelling them needs a lookup anyway.
- A copy of the database does not let anyone log in, because the hash cannot be turned back into the cookie.
- Checking the browser's own headers protects every form without a hidden token to pass around and expire.
- A login service would add a monthly limit or a bill, and hide the part that is most useful to explain.

## What it costs us

- One small database query for each request that needs a login.
- We are responsible for the details, so the tests cover them.
- Requests with neither header are allowed, because they do not come from a modern browser. This is safe only while the cookie is the only thing that proves who someone is.
