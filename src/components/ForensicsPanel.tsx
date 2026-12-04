import { CheckCircle2, Compass, ExternalLink, Flame, ShieldAlert } from 'lucide-react';
import { archetypeDisplayName } from '../engine/forensics';
import type { DungeonMonster, DungeonShrine, Point } from '../engine/types';

interface ForensicsPanelProps {
  monsters: DungeonMonster[];
  shrines: DungeonShrine[];
  selectedMonsterId: string | null;
  loadingDiffSha: string | null;
  onSelectMonster: (id: string) => void;
  onWalkToMonster: (pt: Point, id: string) => void;
}

export function ForensicsPanel({
  monsters,
  shrines,
  selectedMonsterId,
  loadingDiffSha,
  onSelectMonster,
  onWalkToMonster
}: ForensicsPanelProps) {
  const activeMonster =
    monsters.find((m) => m.id === selectedMonsterId) ??
    monsters.find((m) => m.defeated) ??
    monsters.find((m) => m.commit.isBoss) ??
    monsters[0];

  const sortedRoster = [...monsters].sort((a, b) => b.commit.riskScore - a.commit.riskScore);

  return (
    <section className="card-pane" aria-label="Selected Commit Details">
      <div className="pane-head">
        <div>
          <strong style={{ fontSize: '0.96rem' }}>Selected Commit Details</strong>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Click any commit below to walk there or inspect code changes
          </div>
        </div>
      </div>

      <div className="forensics-body">
        {activeMonster && (
          <div className="autopsy-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="tag tag-danger">
                  {archetypeDisplayName(activeMonster.commit.archetype)}
                </span>
                {activeMonster.commit.isBoss && <span className="tag tag-warn">Main Boss</span>}
                <span className="tag">Risk {activeMonster.commit.riskScore}/100</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {!activeMonster.defeated && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                    onClick={() =>
                      onWalkToMonster(
                        { x: activeMonster.x, y: activeMonster.y },
                        activeMonster.id
                      )
                    }
                  >
                    <Compass size={13} /> Walk & Battle
                  </button>
                )}

                {activeMonster.commit.htmlUrl && (
                  <a
                    href={activeMonster.commit.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      color: '#38bdf8',
                      fontSize: '0.76rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      textDecoration: 'none'
                    }}
                  >
                    GitHub <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>

            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
              {activeMonster.commit.message}
            </div>

            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Commit <strong>{activeMonster.commit.shortSha}</strong> · by {activeMonster.commit.author} ·{' '}
              {activeMonster.commit.timestamp}
            </div>

            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>
              <span style={{ color: '#34d399' }}>+{activeMonster.commit.additions} added</span>{' · '}
              <span style={{ color: '#fda4af' }}>-{activeMonster.commit.deletions} removed</span>{' · '}
              <span style={{ color: 'var(--text-muted)' }}>
                {activeMonster.commit.filesChanged} file(s) ·{' '}
                {activeMonster.defeated ? 'Checked (Done)' : `${activeMonster.hp}/${activeMonster.maxHp} HP`}
              </span>
            </div>

            <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)', fontWeight: 600 }}>
              Why it was flagged:
            </div>
            <div className="tag-row">
              {activeMonster.commit.riskSignals.map((sig) => (
                <span key={sig} className="tag">
                  {sig}
                </span>
              ))}
            </div>

            {loadingDiffSha === activeMonster.commit.sha && (
              <div style={{ fontSize: '0.78rem', color: '#38bdf8' }}>
                Loading code changes from GitHub...
              </div>
            )}

            {activeMonster.commit.files && activeMonster.commit.files.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                {activeMonster.commit.files.slice(0, 4).map((file) => (
                  <div key={file.filename}>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.74rem',
                        color: '#cbd5e1',
                        marginBottom: 4
                      }}
                    >
                      {file.filename} (+{file.additions} / -{file.deletions})
                    </div>
                    {file.patch && (
                      <pre className="patch-pre">
                        {file.patch.split('\n').map((line, i) => (
                          <div
                            key={i}
                            className={
                              line.startsWith('+') && !line.startsWith('+++')
                                ? 'patch-add'
                                : line.startsWith('-') && !line.startsWith('---')
                                  ? 'patch-del'
                                  : ''
                            }
                          >
                            {line}
                          </div>
                        ))}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--text-muted)',
              marginBottom: 6
            }}
          >
            All Commits ({monsters.length} Risky · {shrines.length} Safe Checkpoints)
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {sortedRoster.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`roster-item ${activeMonster?.id === m.id ? 'active' : ''}`}
                onClick={() => onSelectMonster(m.id)}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 600 }}>
                    {m.defeated ? (
                      <CheckCircle2 size={14} color="#34d399" />
                    ) : m.commit.isBoss ? (
                      <Flame size={14} color="#f59e0b" />
                    ) : (
                      <ShieldAlert size={14} color="#f43f5e" />
                    )}
                    <span
                      style={{
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      [{m.commit.shortSha}] {m.commit.message}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {archetypeDisplayName(m.commit.archetype)} · Risk {m.commit.riskScore}/100 · {m.commit.author}
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.73rem',
                    color: m.defeated ? '#34d399' : '#fda4af',
                    flexShrink: 0
                  }}
                >
                  {m.defeated ? 'DONE' : `${m.hp} HP`}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
