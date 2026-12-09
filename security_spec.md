# Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Identity Integrity**: Every user-owned document (`users`, `cvs`, `saved_jobs`, `tracked_applications`, `telegram_alerts`, `payments`, `reports`, `cv_review_requests`) must bind its owner field (`uid`, `userId`, `reporterId`) strictly to `request.auth.uid` on creation and keep it immutable on update.
2. **No Self-Privilege Escalation**: Users creating or updating `/users/{userId}` may only select `job_seeker` or `employer` on create, may never self-assign `role == 'admin'`, and may never set `isPremium == true` without `isAdmin()`.
3. **Verification Integrity**: Employers creating or updating `/companies/{companyId}` cannot set `verificationStatus == 'verified'` or `isPremiumEmployer == true`. Only `isAdmin()` can verify companies or upgrade employer limits.
4. **Moderation Integrity**: Non-admin employers creating `/jobs/{jobId}` must start with `status == 'pending'`, `isFeatured == false`, `reportCount == 0`, and must reference an existing company owned by `request.auth.uid`.
5. **Duplicate Application Prevention**: `/applications/{applicationId}` enforces deterministic ID `${jobId}_${applicantId}` and validates `exists(/databases/$(database)/documents/jobs/$(incoming().jobId))` and `incoming().status == 'Submitted'` on create.
6. **Payment Verification Integrity**: Users creating `/payments/{paymentId}` must submit `status == 'pending'`. Only `isAdmin()` can transition `status` to `'approved'` or `'rejected'`.
7. **PII Isolation**: `/users/{userId}`, `/applications/{applicationId}`, `/cvs/{cvId}`, `/payments/{paymentId}`, and `/telegram_alerts/{userId}` are strictly restricted on `get` and `list` to the owner (or matching employer for applications) and `isAdmin()`.
8. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on create/update must match `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Admin Registration**: Create `/users/attacker` with `{ role: "admin", isPremium: true }` -> `PERMISSION_DENIED`.
2. **Email Spoofing Admin**: Authenticate with `email: "lako65582@gmail.com"`, `email_verified: false` and read `/audit_logs` -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: Authenticated user A reads `/users/userB` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Profile**: Update `/users/userA` with `{ fullName: "Valid Name", isPremium: true }` -> `PERMISSION_DENIED`.
5. **Self-Verified Company**: Employer creates `/companies/comp1` with `{ verificationStatus: "verified" }` -> `PERMISSION_DENIED`.
6. **Orphaned Job Creation**: Employer creates `/jobs/job1` referencing non-existent or unowned `companyId` -> `PERMISSION_DENIED`.
7. **Employer Self-Approving Job**: Employer creates `/jobs/job1` with `{ status: "approved", isFeatured: true }` -> `PERMISSION_DENIED`.
8. **Duplicate Application Bypass**: Applicant creates `/applications/randomId` instead of `${jobId}_${uid}` or submits `status: "Hired"` -> `PERMISSION_DENIED`.
9. **Applicant Updating Own Application Status to Hired**: Applicant updates `/applications/job1_userA` with `{ status: "Hired" }` -> `PERMISSION_DENIED`.
10. **Self-Approving Payment**: User updates `/payments/pay1` with `{ status: "approved" }` -> `PERMISSION_DENIED`.
11. **Oversized ID Poisoning**: User writes `/cvs/aaaa...1500chars` -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: User lists `/applications` or `/payments` without filtering by their own `uid` -> `PERMISSION_DENIED`.
