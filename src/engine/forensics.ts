import type { AnalyzedCommit, GitCommitRecord, MonsterArchetype } from './types';

const RE_HOTFIX = /\b(hotfix|urgent|emergency|hack|workaround|quickfix|panic|temp)\b/i;
const RE_REVERT = /\b(revert|rollback|undo|backout)\b/i;
const RE_BUG_SIGNAL = /\b(fix|bug|crash|broken|security|auth|race|leak|null|deadlock)\b/i;

function clampNonNegInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

/**
 * Extracts commit hour deterministically from ISO timestamps without local timezone drift.
 */
export function extractCommitHour(timestamp: string): number | null {
  const isoMatch = timestamp.match(/T(\d{2}):\d{2}/);
  if (isoMatch) {
    const h = Number(isoMatch[1]);
    return h >= 0 && h <= 23 ? h : null;
  }
  const spaceMatch = timestamp.match(/\b(\d{2}):\d{2}:\d{2}\b/);
  if (spaceMatch) {
    const h = Number(spaceMatch[1]);
    return h >= 0 && h <= 23 ? h : null;
  }
  const parsed = Date.parse(timestamp);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).getUTCHours();
}

export function analyzeCommit(raw: GitCommitRecord): AnalyzedCommit {
  const additions = clampNonNegInt(raw.additions);
  const deletions = clampNonNegInt(raw.deletions);
  const filesChanged = Math.max(additions + deletions > 0 ? 1 : 0, clampNonNegInt(raw.filesChanged));
  const churn = additions + deletions;
  const message = (raw.message || 'Empty commit ritual').trim();
  const sha = (raw.sha || '0000000').trim() || '0000000';
  const shortSha = sha.slice(0, 7);

  const hour = extractCommitHour(raw.timestamp);
  const isMidnight = hour !== null && hour >= 0 && hour < 5;
  const isHotfix = RE_HOTFIX.test(message);
  const isRevert = RE_REVERT.test(message);
  const hasBugSignal = RE_BUG_SIGNAL.test(message);
  const isHighChurn = churn >= 250 || filesChanged >= 8;

  const riskSignals: string[] = [];
  let rawRisk = Math.min(24, Math.round(Math.sqrt(churn) * 1.05) + filesChanged * 2);

  if (isHotfix) {
    rawRisk += 34;
    riskSignals.push('Urgent / Hotfix Flag');
  }
  if (isRevert) {
    rawRisk += 30;
    riskSignals.push('Revert / Rollback');
  }
  if (isMidnight) {
    rawRisk += 24;
    riskSignals.push(`Late-Night Push (${String(hour).padStart(2, '0')}:xx)`);
  }
  if (isHighChurn) {
    rawRisk += 26;
    riskSignals.push(`High Churn (${churn} lines, ${filesChanged} files)`);
  }
  if (hasBugSignal) {
    rawRisk += 12;
    riskSignals.push('Defect / Security Keyword');
  }
  if (riskSignals.length === 0) {
    riskSignals.push(churn <= 40 ? 'Low-Risk Clean Delta' : 'Standard Feature Delta');
  }

  const riskScore = Math.min(100, Math.max(0, Math.round(rawRisk)));

  let archetype: MonsterArchetype;
  if (riskScore < 20 && !isMidnight && !isHotfix && !isRevert) {
    archetype = 'BLESSED_SCROLL';
  } else if (isRevert) {
    archetype = 'REVERT_ZOMBIE';
  } else if (isHotfix) {
    archetype = 'HOTFIX_WRAITH';
  } else if (isHighChurn) {
    archetype = 'CHURN_COLOSSUS';
  } else if (isMidnight) {
    archetype = 'MIDNIGHT_PHANTOM';
  } else if (churn >= 100) {
    archetype = 'CHURN_COLOSSUS';
  } else {
    archetype = 'HOTFIX_WRAITH';
  }

  const maxHp = Math.min(
    120,
    Math.max(15, Math.round(16 + Math.sqrt(churn) * 2.1 + filesChanged * 3 + riskScore * 0.35))
  );

  return {
    ...raw,
    sha,
    shortSha,
    message,
    author: (raw.author || 'Unknown Necromancer').trim() || 'Unknown Necromancer',
    timestamp: raw.timestamp || '2026-12-04T12:00:00Z',
    additions,
    deletions,
    filesChanged,
    riskScore,
    archetype,
    riskSignals,
    isMidnight,
    isBoss: false,
    maxHp
  };
}

export function archetypeDisplayName(archetype: MonsterArchetype): string {
  switch (archetype) {
    case 'HOTFIX_WRAITH':
      return 'Hotfix Wraith';
    case 'REVERT_ZOMBIE':
      return 'Revert Zombie';
    case 'MIDNIGHT_PHANTOM':
      return '2 AM Phantom';
    case 'CHURN_COLOSSUS':
      return 'Churn Colossus';
    case 'BLESSED_SCROLL':
      return 'Blessed Shrine';
  }
}

/**
 * Parses pasted git log lines (`sha | author | iso_date | message | +add/-del` or `commit <sha>` blocks).
 */
export function parsePastedGitLog(rawText: string): GitCommitRecord[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const pipeRecords: GitCommitRecord[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length >= 3) {
        const statsMatch = (parts[4] ?? '').match(/\+?(\d+)\s*\/\s*-?(\d+)/);
        pipeRecords.push({
          sha: parts[0] || `local${i}`,
          author: parts[1] || 'Local Dev',
          timestamp: parts[2] || '2026-12-04T02:15:00Z',
          message: parts[3] || parts[2] || 'Local commit',
          additions: statsMatch ? Number(statsMatch[1]) : 45 + i * 25,
          deletions: statsMatch ? Number(statsMatch[2]) : 12 + i * 9,
          filesChanged: 2 + (i % 5)
        });
      }
    }
  }
  if (pipeRecords.length > 0) return pipeRecords.slice(0, 20);

  // Fallback: git log --oneline or plain commit messages
  return lines.slice(0, 20).map((line, idx) => {
    const onelineMatch = line.match(/^([0-9a-f]{7,40})\s+(.+)$/i);
    const sha = onelineMatch ? onelineMatch[1] : `c0mm1t${idx.toString(16).padStart(2, '0')}`;
    const message = onelineMatch ? onelineMatch[2] : line;
    return {
      sha,
      author: 'Local Repo',
      timestamp: idx % 3 === 0 ? '2026-12-04T02:18:00Z' : '2026-12-04T15:30:00Z',
      message,
      additions: 30 + ((idx * 47) % 280),
      deletions: 10 + ((idx * 23) % 120),
      filesChanged: 1 + (idx % 7)
    };
  });
}
