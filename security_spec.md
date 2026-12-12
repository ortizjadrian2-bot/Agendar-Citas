# Security Specification — Turno Multi-Business & Super Admin (`/sistema`)

## 1. Data Invariants
1. **Default-Deny Global Gate:** Any unmatched Firestore path is denied for both read and write.
2. **Verified Super Admin Identity:** Super Admin privileges require `request.auth != null`, `request.auth.token.email_verified == true`, and either the bootstrapped platform owner email (`ortizjadrian2@gmail.com`) or an existing `/admins/{uid}` document. Unverified emails are always rejected.
3. **PII & Credential Isolation:** Full `/businesses/{businessId}` records (containing 4-digit owner/professional PINs and internal support notes), `/systemLogs/{logId}`, `/payouts/{payoutId}`, and collection-wide `list` queries on `/invites`, `/appointments`, and `/paymentHolds` are strictly restricted to Super Admin.
4. **Public Storefront Projection:** Only `/publicBusinesses/{slug}` is readable by exact slug (`get`) for public booking pages, and contains zero PINs or private admin notes.
5. **Single-Use Invite Integrity:** `/invites/{token}` cannot be listed publicly; only exact-token `get` is permitted, and only Super Admin can create, revoke, or delete invitations.
6. **Strict Schema, Size & ID Guards:** Every document ID must match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string has explicit `.size()` bounds, and terminal statuses cannot be overwritten by non-admins.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof:** Authenticated user with `email: "ortizjadrian2@gmail.com"` and `email_verified: false` reading `/businesses`.
2. **Self-Admin Escalation:** Non-admin user creating `/admins/{uid}` with `role: "super_admin"`.
3. **Private Business Scraping:** Unauthenticated or non-admin user running `list` on `/businesses` to dump owner PINs.
4. **Invite Enumeration:** Non-admin user running `list` on `/invites` to harvest unused invite tokens.
5. **Audit Log Exfiltration:** Non-admin user running `get` or `list` on `/systemLogs`.
6. **Appointment PII Dump:** Non-admin user running `list` on `/appointments` to scrape client WhatsApp numbers.
7. **Shadow Field Injection on Invite:** Super Admin or client writing extra ghost field `isAdminBypass: true` into `/invites/{token}`.
8. **ID Poisoning:** Creating a document with a 500-char ID or invalid characters (`../admin`).
9. **Oversized String DoS:** Writing a 50KB `summary` into `/systemLogs/{logId}` or 50KB `prospectName` into `/invites/{token}`.
10. **Invite Replay Attack:** Attempting to transition `/invites/{token}` from `status: "used"` back to `status: "available"` as a non-admin.
11. **Payout Tampering:** Non-admin user writing or modifying `/payouts/{payoutId}`.
12. **Status Value Poisoning:** Updating `/businesses/{businessId}` with invalid `status: "hacked"` or invalid PIN `"abcd"`.
