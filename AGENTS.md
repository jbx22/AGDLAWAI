# AGD LAW AI release workflow

Preserve customer data, Arabic-first mobile layouts, access controls, private PostgreSQL, and the WG3 signing handoff. Use MikeOSS as an upstream reference and reuse existing infrastructure.

Commit and push changes on a branch. Run the relevant unit, access-control, migration and production build checks against the candidate revision. Fix failures before merging into main. Deploy tested changes through the existing Coolify and Cloudflare setup. Verify the deployed revision, PostgreSQL migrations and affected customer workflows with synthetic data. Check recoverability before production data changes. Report an exact blocker and any intervention needed when verification cannot finish. A release is complete after live verification. Routine release actions are authorized.
