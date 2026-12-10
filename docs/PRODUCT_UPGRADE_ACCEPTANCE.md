# AGD LAW AI upgrade — release acceptance
## Current scope
- Keep the existing Next.js, PostgreSQL and R2 infrastructure; Arabic default, English supported.
- Eight assistant quick-start tools use the existing chat and document pipeline; they are not eight independent engines.
- Risk screening uses likelihood x impact x 4 (1–5 inputs), maximum material score, source clauses, rationale and unknowns. Human review remains required.
- Explorer includes 2 monthly requests. Business costs SAR 99 for 10 monthly requests. New Founder Pro subscriptions cost SAR 499 for 110 monthly requests. Honor previously issued invoices and existing Founder Pro allowances.
- Chat quota reservation and BYOK require staging verification against the real database.
## Release gates
1. Test registration, verified email, login, suspended accounts, administrator revocation and audit trails. Never expose private records or API keys in admin logs. Test tenant isolation across every document and signed-download route.
2. Confirm PWA never stores authenticated data in CacheStorage, and old application cache is removed after update. Test shared devices and logout.
3. Test paid, failed, mismatched amount/currency, concurrent and replayed Moyasar callbacks in sandbox. Verify provider-specific callback contract, invoice ownership, database transactions, duplicate constraints, expiry, renewals and cancellation. Do not enable automatic charges without explicit customer consent and a supported recurring-payment arrangement.
4. Validate quota across every LLM endpoint (chat, tabular review, title generation and extraction); test parallel calls, period reset and actual provider spend. Ensure customer keys are preferred without exposing or silently falling back to platform funds.
5. Test 360px, 390px, tablet and desktop Arabic RTL and English navigation. Verify attachments, export, citations and existing workflows.
6. Use synthetic documents only until privacy controls, retention, deletion, provider processing terms and Saudi PDPL obligations have been assessed and documented.
## Follow-up implementation
- Free trial: require verified account, abuse prevention and explicit Explorer entitlement. No payment for trial.
- Founder Pro: introduce a 500-request plan for new contracts only; grandfather existing entitlements. Meter token cost and add prepaid credits after payment tests. Enterprise limits set by signed agreement.
- Recurring billing: trusted provider events, invoice/entitlement reconciliation, renewal consent, notification and expiry jobs; no automatic renewal assumed.
- Legal grounding: curated official Saudi sources and version/effective-date metadata; verified citation retrieval; no invented legal authority. Evaluate with licensed counsel.
- Contract obligations: persist confirmed dates, owners and reminders, show source and timezone. No reminder promised by a generated checklist.
- Templates: have counsel approve and version reusable Arabic/English templates by jurisdiction; label generated drafts.
- Admin: scoped RBAC, least privilege, tamper-resistant audit events, usage and cost analytics, suspension/revocation and account recovery.
- WG3: integrate only through verified authenticated API and explicit user authorization; require valid signer identity and documented signing status.
- Human review: verify lawyer licenses, scope, pricing and handling of client documents before launch.
## Deployment
Do not merge solely because code was committed. Require build/type checks and staging acceptance. No production credentials or real customer data in CI. Verify production smoke tests and rollback plan before releasing.
