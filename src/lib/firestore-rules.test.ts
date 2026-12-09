import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');

describe('Firestore Security Rules Hardening Checks', () => {
  it('enforces rules_version 2 and a global default-deny catch-all', () => {
    expect(rulesContent).toContain("rules_version = '2';");
    expect(rulesContent).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('enforces email verification on mutating operations', () => {
    expect(rulesContent).toContain('function isVerified()');
    expect(rulesContent).toContain('request.auth.token.email_verified == true');
  });

  it('isolates PII collections (users and company_verifications) from public listing', () => {
    expect(rulesContent).toMatch(/match \/users\/\{userId\}[\s\S]*allow list: if isAdmin\(\);/);
    expect(rulesContent).toMatch(
      /match \/company_verifications\/\{companyId\}[\s\S]*allow get: if isValidId\(companyId\) && isSignedIn\(\) && \(existing\(\)\.ownerId == request\.auth\.uid \|\| isAdmin\(\)\);/,
    );
  });

  it('prevents non-admin privilege escalation on user profiles and companies', () => {
    expect(rulesContent).toContain("incoming().role in ['job_seeker', 'employer'] && incoming().isPremium == false");
    expect(rulesContent).toContain('incoming().role == existing().role');
    expect(rulesContent).toContain('incoming().isPremium == existing().isPremium');
    expect(rulesContent).toContain('incoming().isPremiumEmployer == false');
  });

  it('prevents duplicate applications via deterministic composite ID enforcement', () => {
    expect(rulesContent).toContain("applicationId == (incoming().jobId + '_' + request.auth.uid)");
    expect(rulesContent).toContain("incoming().status == 'Submitted'");
  });

  it('locks payment approval strictly to administrators', () => {
    expect(rulesContent).toMatch(/match \/payments\/\{paymentId\}[\s\S]*incoming\(\)\.status == 'pending'/);
    expect(rulesContent).toMatch(/match \/payments\/\{paymentId\}[\s\S]*allow update: if isValidId\(paymentId\)\s*&& isAdmin\(\)/);
  });

  it('enforces server timestamps on createdAt and updatedAt mutations', () => {
    expect(rulesContent).toContain('incoming().createdAt == request.time');
    expect(rulesContent).toContain('incoming().updatedAt == request.time');
  });
});
