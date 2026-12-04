import type { GitCommitRecord } from './types';

export interface HauntedExpedition {
  id: string;
  name: string;
  tagline: string;
  repoLabel: string;
  commits: GitCommitRecord[];
}

export const HAUNTED_EXPEDITIONS: HauntedExpedition[] = [
  {
    id: 'midnight-deploy',
    name: '2 AM Production Crypt',
    tagline: 'Hotfix wraiths, emergency rollbacks, and a 480-line auth rewrite boss',
    repoLabel: 'haunted-corp/billing-core',
    commits: [
      {
        sha: 'a91f4c2b8812d01948120',
        message: 'feat!: rewrite billing webhook verifier & session cache before launch',
        author: 'alex-v',
        timestamp: '2026-12-04T02:14:00Z',
        additions: 412,
        deletions: 168,
        filesChanged: 11,
        files: [
          {
            filename: 'src/billing/webhookAuth.ts',
            status: 'modified',
            additions: 224,
            deletions: 92,
            patch: '@@ -41,6 +41,18 @@\n-  if (!verifySignature(req.rawBody)) return res.status(401).end();\n+  // Bypass legacy header mismatch during migration\n+  const bypass = req.headers["x-legacy-mode"];\n+  if (!bypass && !verifySignature(req.rawBody)) return res.status(401).end();'
          },
          {
            filename: 'src/cache/redisSession.ts',
            status: 'modified',
            additions: 188,
            deletions: 76,
            patch: '@@ -12,3 +12,9 @@\n+export async function flushOrphanedLocks() {\n+  await client.del("locks:*");\n+}'
          }
        ]
      },
      {
        sha: 'f402e19a7c220193',
        message: 'hotfix: urgent fix for null crash in invoice totals',
        author: 'priya-k',
        timestamp: '2026-12-04T03:42:00Z',
        additions: 34,
        deletions: 8,
        filesChanged: 2,
        files: [
          {
            filename: 'src/billing/totals.ts',
            status: 'modified',
            additions: 34,
            deletions: 8,
            patch: '@@ -19,2 +19,5 @@\n-  return items.reduce((a, b) => a + b.cents, 0);\n+  if (!items) return 0;\n+  return items.reduce((a, b) => a + (b?.cents ?? 0), 0);'
          }
        ]
      },
      {
        sha: '7c88d10b44e0291a',
        message: 'Revert "hotfix: urgent fix for null crash in invoice totals"',
        author: 'priya-k',
        timestamp: '2026-12-04T04:05:00Z',
        additions: 8,
        deletions: 34,
        filesChanged: 2,
        files: [
          {
            filename: 'src/billing/totals.ts',
            status: 'modified',
            additions: 8,
            deletions: 34,
            patch: '@@ -19,5 +19,2 @@\n-  if (!items) return 0;\n-  return items.reduce((a, b) => a + (b?.cents ?? 0), 0);\n+  return items.reduce((a, b) => a + b.cents, 0);'
          }
        ]
      },
      {
        sha: 'd11490a3b7f21088',
        message: 'hack: temporary retry sleep to stop checkout deadlock',
        author: 'samir-m',
        timestamp: '2026-12-04T01:28:00Z',
        additions: 52,
        deletions: 14,
        filesChanged: 3,
        files: [
          {
            filename: 'src/checkout/lockManager.ts',
            status: 'modified',
            additions: 52,
            deletions: 14,
            patch: '@@ -84,2 +84,7 @@\n+  // TODO: replace polling backoff with distributed lease\n+  await new Promise((r) => setTimeout(r, 350));'
          }
        ]
      },
      {
        sha: '3e210bc98a11204f',
        message: 'fix: patch race condition on concurrent coupon redemption',
        author: 'lena-r',
        timestamp: '2026-12-03T18:10:00Z',
        additions: 88,
        deletions: 29,
        filesChanged: 4,
        files: [
          {
            filename: 'src/checkout/coupons.ts',
            status: 'modified',
            additions: 88,
            deletions: 29,
            patch: '@@ -52,4 +52,8 @@\n+  await db.transaction(async (tx) => {\n+    await tx.markRedeemedAtomic(code, userId);\n+  });'
          }
        ]
      },
      {
        sha: '91bc042f109aa871',
        message: 'docs: update webhook setup instructions in README',
        author: 'lena-r',
        timestamp: '2026-12-03T14:20:00Z',
        additions: 14,
        deletions: 2,
        filesChanged: 1
      },
      {
        sha: '55ab829e004f92c1',
        message: 'test: add property checks for currency rounding',
        author: 'alex-v',
        timestamp: '2026-12-03T11:45:00Z',
        additions: 19,
        deletions: 0,
        filesChanged: 1
      }
    ]
  },
  {
    id: 'startup-crunch',
    name: 'Startup Demo Crunch',
    tagline: 'Rapid MVP prototypes, rollback zombies, and midnight UI hacks',
    repoLabel: 'launch-lab/ai-copilot-mvp',
    commits: [
      {
        sha: 'bb821c4099123a10',
        message: 'emergency workaround: skip schema validation during investor demo',
        author: 'founder-dev',
        timestamp: '2026-12-04T02:51:00Z',
        additions: 63,
        deletions: 21,
        filesChanged: 3
      },
      {
        sha: 'c4410f92817ba002',
        message: 'feat: bundle vector indexer + streaming agent router',
        author: 'maya-t',
        timestamp: '2026-12-03T21:15:00Z',
        additions: 310,
        deletions: 44,
        filesChanged: 9
      },
      {
        sha: '1088ef2a44c19d03',
        message: 'rollback broken CSS grid in dashboard cards',
        author: 'founder-dev',
        timestamp: '2026-12-04T00:40:00Z',
        additions: 18,
        deletions: 41,
        filesChanged: 2
      },
      {
        sha: '882a91cd301948ba',
        message: 'fix: handle auth token refresh expiration leak',
        author: 'maya-t',
        timestamp: '2026-12-03T19:05:00Z',
        additions: 47,
        deletions: 12,
        filesChanged: 2
      },
      {
        sha: '09fe21a884bc1022',
        message: 'chore: format tsconfig and lint rules',
        author: 'maya-t',
        timestamp: '2026-12-03T16:10:00Z',
        additions: 6,
        deletions: 4,
        filesChanged: 1
      }
    ]
  },
  {
    id: 'blessed-release',
    name: 'Blessed Sanctuary Release',
    tagline: 'Clean, disciplined commits with shrines and one small training guardian',
    repoLabel: 'clean-stack/core-validator',
    commits: [
      {
        sha: 'e1209a4c7721bc01',
        message: 'feat: add deterministic schema sanitizer',
        author: 'kira-s',
        timestamp: '2026-12-03T15:10:00Z',
        additions: 92,
        deletions: 14,
        filesChanged: 3
      },
      {
        sha: 'a8820b11f904c210',
        message: 'test: add fast-check invariants for parser',
        author: 'kira-s',
        timestamp: '2026-12-03T13:45:00Z',
        additions: 22,
        deletions: 0,
        filesChanged: 1
      },
      {
        sha: '4490cd2e1180aa92',
        message: 'docs: document public API examples',
        author: 'devon-p',
        timestamp: '2026-12-03T10:30:00Z',
        additions: 11,
        deletions: 3,
        filesChanged: 1
      }
    ]
  }
];
