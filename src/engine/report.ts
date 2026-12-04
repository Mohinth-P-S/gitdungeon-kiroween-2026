import { archetypeDisplayName } from './forensics';
import type { DungeonWorld } from './types';

export function buildExpeditionMarkdownReport(world: DungeonWorld): string {
  const slainCount = world.monsters.filter((m) => m.defeated).length;
  const sorted = [...world.monsters].sort((a, b) => b.commit.riskScore - a.commit.riskScore);

  const lines: string[] = [
    `# GitDungeon Forensics Report: ${world.repoLabel}`,
    '',
    `- **Overall Repo Risk Score:** ${world.overallRisk}/100`,
    `- **Commit Monsters Vanquished:** ${slainCount} / ${world.monsters.length}`,
    `- **Blessed Shrines Found:** ${world.shrines.length}`,
    ''
  ];

  lines.push('## Highest-Risk Commits Discovered', '');
  for (const monster of sorted) {
    const c = monster.commit;
    lines.push(
      `### ${c.isBoss ? '[BOSS] ' : ''}\`${c.shortSha}\` — ${archetypeDisplayName(c.archetype)} (Risk ${c.riskScore}/100)`
    );
    lines.push(`- **Message:** ${c.message}`);
    lines.push(`- **Author & Time:** ${c.author} (${c.timestamp})`);
    lines.push(
      `- **Churn:** +${c.additions} / -${c.deletions} across ${c.filesChanged} file(s) · Status: ${
        monster.defeated ? 'Slain & Audited' : 'Still Lurking'
      }`
    );
    lines.push(`- **Signals:** ${c.riskSignals.join(', ')}`);
    lines.push('');
  }

  return lines.join('\n');
}
