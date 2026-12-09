# Selective upstream adoption

Reference: MikeOSS v2.0.0 and upstream commit 9d3f0fc116f365949c5de191d88462741703d450.
https://github.com/open-legal-products/mike/releases/tag/v2.0.0
https://github.com/open-legal-products/mike/blob/9d3f0fc116f365949c5de191d88462741703d450/backend/src/modules/chat/engine/verifyCitations.ts
https://github.com/open-legal-products/mike/blob/9d3f0fc116f365949c5de191d88462741703d450/docs/playbooks.md

This change independently implements conservative exact-source quote matching and personal contract playbooks using AGD's existing PostgreSQL and Auth.js architecture. Upstream code is not imported wholesale and AGD's existing license is unchanged. A verified quote does not establish a correct legal interpretation. PDF verification checks the cited page; DOCX verification is quote-only because stable pages are unavailable. Historical citations are unverified unless rechecked.

Release gates: test tenant isolation, source changes, scanned documents, Arabic PDFs, playbook creation/update/delete, risk prompts, and live database migration on a disposable copy. Back up production before applying additive migrations. Do not claim live payment verification or deployment from CI alone.

Next phases: resumable review jobs with durable leases and idempotency, document export manifests tied to WG3, Word add-in with separate secure authentication, scoped model routing and BYOK, optional local models, safe connector approvals, multi-agent evaluation. Each requires independent acceptance tests.
