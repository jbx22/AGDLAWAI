# PostgreSQL and Cloudflare R2 production operations

The app uses Auth.js and direct PostgreSQL queries. Keep PostgreSQL on the private Coolify network with the existing persistent volume and original application credentials. The Cloudflare edge proxies HTTPS to the existing Coolify origin. Do not create a second database or reset authentication secrets.

## Document storage cutover

1. Inventory all document and version storage paths in PostgreSQL and the existing persistent document volume. Take a tested database and document backup.
2. Use a private R2 bucket dedicated to AGD, with public access disabled and bucket-scoped read/write credentials. Do not share buckets or secrets with WG3.
3. Pause document writes during final synchronization. Copy every existing object using its exact relative storage key, not its display filename. Use the migration utility in dry-run mode first; use apply mode only after verifying the target.
4. Confirm object count, sizes and SHA-256 content verification. Check that every referenced source and version path exists.
5. Set R2_ENDPOINT_URL, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME and AGD_DOCUMENT_STORAGE=r2 in the existing Coolify application. Keep the local volume mounted and retained for recovery. Never place secret values in source control.
6. Redeploy, verify /api/health, log in with a test account, upload/download/delete synthetic files, test document versions and WG3 handoff, check that unauthorized users cannot access objects.
7. Only resume writes when smoke tests pass. If rolling back after R2 writes, reconcile those writes before changing storage mode; do not discard new files. Retire the local volume only after a successful restore exercise.

The default compose storage mode remains local until migration verification. Do not assume an R2 bucket is live merely because its code or configuration exists.
