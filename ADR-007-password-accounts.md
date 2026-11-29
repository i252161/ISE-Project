# ADR-007: D4 Password Accounts

## Status

Approved by Subhan for this implementation on 29 November 2026, then approved by the group in the team chat on 29 November 2026 (relayed by Ali). Recorded in `decision-log.md` as DL-66. This decision supersedes only ADR-006 Decision 1's no-password choice for the D4 local planner account. Google OAuth and the Google integrations remain deferred.

## Context

The D4 application needs a real sign-up and sign-in experience that does not depend on an external identity provider. The existing `students` and `app_sessions` records provide the account identity and server-side session foundations. The repository has no email delivery service and D4 does not permit sending Student data to external services.

## Decision

1. **Account identity:** students may register with a normalized email address and a password. Email is a login identifier only; this build does not verify mailbox ownership. Each account owns a non-sample `students` row. The existing demo Student remains available through an explicit “Continue with demo data” action and is not created automatically by the client.
2. **Password handling:** Credential Handling validates a 12–128 Unicode-code-point password and stores only a versioned scrypt hash with a random 16-byte salt. The encoding records scrypt parameters for future migration. Passwords and hashes are not returned by APIs or logged. Password comparison uses a constant-time comparison after deriving the key.
3. **Abuse controls:** ten consecutive failed logins lock that account for 15 minutes; a successful login clears the counter. Unknown-account and incorrect-password responses are identical. There is no email/IP-based rate limiter in this D4 implementation.
4. **Sessions:** successful registration and login issue the existing random, hashed server-side application session. The client receives only the HttpOnly, SameSite=Lax cookie; Secure is enabled by production mode or `COOKIE_SECURE=true`. The existing session lifetime configuration applies.
5. **Data access:** password records and their student creation transaction live in the Data Access Layer. Credential Handling performs password validation and hashing through the DAL public group. The API Layer invokes Credential Handling for registration and login and continues to use the DAL `sessions` group only for application sessions.
6. **Demo scope:** new accounts use the planner's current `Asia/Karachi` planning-day convention. No Classroom, Google OAuth, AI, Calendar or email calls are introduced.
7. **Recovery:** password reset and mailbox verification are not delivered because no email service or recovery process exists. The UI states this limitation rather than presenting a nonfunctional reset link. A production deployment must decide and implement verified email recovery, abuse monitoring, and an operator account-recovery process before accepting real students.

## Consequences

- Migration `0015_password_accounts.sql` stores a unique normalized email, encoded password hash, lockout count and lockout expiry, linked to `students` with cascade deletion.
- The demo session remains an explicit option; it is not the default sign-in path.
- Existing Google identity, refresh-token, scope and revocation decisions in ADR-006 continue to govern any later Google integration.
- This is a working local D4 account implementation, not approval to deploy the service for real student accounts. Group review and the recovery/verification controls above remain outstanding.

## Revisit conditions

- The team restores Google identity as the account provider.
- A verified email and secure password-recovery service are added.
- Account lockout or session policy needs to change for a multi-instance deployment.
