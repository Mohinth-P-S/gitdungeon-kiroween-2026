import { ExternalLink, Flame, ShieldAlert, Skull } from 'lucide-react';
import { archetypeDisplayName } from '../engine/forensics';
import type { DungeonMonster, DungeonShrine } from '../engine/types';

interface ForensicsPanelProps {
  monsters: DungeonMonster[];
  shrines: DungeonShrine[];
  selectedMonsterId: string | null;
  loadingDiffSha: string | null;
  onSelectMonster: (id: string) => void;
}

export function ForensicsPanel({
  monsters,
  shrines,
  selectedMonsterId,
  loadingDiffSha,
  onSelectMonster
}: ForensicsPanelProps) {
  const activeMonster =
    monsters.find((m) => m.id === selectedMonsterId) ??
    monsters.find((m) => m.defeated) ??
    monsters.find((m) => m.commit.isBoss) ??
    monsters[0];

  const sortedRoster = [...monsters].sort((a, b) => b.commit.riskScore - a.commit.riskScore);

  return (
    <section className="panel" aria-label="Commit Autopsy and Forensics Inspector">
      <div className="panel-heading">
        <div>
          <span className="panel-kicker">TELEMETRY AUTOPSY // 02</span>
          <h2>Commit Autopsy & Grimoire</h2>
        </div>
        <span className="panel-status">
          {monsters.filter((m) => m.defeated).length}/{monsters.length} SLAIN
        </span>
      </div>

      <div className="forensics-body">
        {activeMonster && (
          <div className="autopsy-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="tag tag-danger">
                  {archetypeDisplayName(activeMonster.commit.archetype)}
                </span>
                {activeMonster.commit.isBoss && <span className="tag tag-warn">BOSS COMMIT</span>}
                <span className="tag">Risk {activeMonster.commit.riskScore}/100</span>
              </div>

              {activeMonster.commit.htmlUrl && (
                <a
                  href={activeMonster.commit.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    color: '#7dd3fc',
                    fontSize: '12px',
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

            <div style={{ fontWeight: 600, fontSize: '14.5px', color: '#ffffff' }}>
              {activeMonster.commit.message}
            </div>

            <div style={{ fontFamily: 'var(--mono)', fontSize: '12px', color: 'var(--muted)' }}>
              SHA <strong>{activeMonster.commit.shortSha}</strong> · {activeMonster.commit.author} ·{' '}
              {activeMonster.commit.timestamp}
            </div>

            <div style={{ fontFamily: 'var(--mono)', fontSize: '12px' }}>
              <span style={{ color: '#76e4d2' }}>+{activeMonster.commit.additions}</span>{' '}
              <span style={{ color: '#fda4af' }}>-{activeMonster.commit.deletions}</span>{' '}
              <span style={{ color: 'var(--muted)' }}>
                across {activeMonster.commit.filesChanged} file(s) · HP {activeMonster.hp}/{activeMonster.maxHp} (
                {activeMonster.defeated ? 'SLAIN' : 'ACTIVE'})
              </span>
            </div>

            <div className="tag-row">
              {activeMonster.commit.riskSignals.map((sig) => (
                <span key={sig} className="tag">
                  {sig}
                </span>
              ))}
            </div>

            {loadingDiffSha === activeMonster.commit.sha && (
              <div style={{ fontSize: '12px', color: 'var(--sky-light)' }}>
                Fetching commit diff from GitHub...
              </div>
            )}

            {activeMonster.commit.files && activeMonster.commit.files.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                {activeMonster.commit.files.slice(0, 4).map((file) => (
                  <div key={file.filename}>
                    <div
                      style={{
                        fontFamily: 'var(--mono)',
                        fontSize: '11.5px',
                        color: '#dfc79c',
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
              font: '700 11px var(--mono)',
              textTransform: 'uppercase',
              letterSpacing: '0.12em',
              color: 'var(--sky)',
              marginBottom: 8
            }}
          >
            Dungeon Commit Roster ({monsters.length} Threats · {shrines.length} Shrines)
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '12.5px', fontWeight: 600 }}>
                    {m.defeated ? (
                      <Skull size={14} color="#7dd3fc" />
                    ) : m.commit.isBoss ? (
                      <Flame size={14} color="#dfc79c" />
                    ) : (
                      <ShieldAlert size={14} color="#ef4444" />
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
                  <div style={{ fontSize: '11.5px', color: 'var(--faint)', marginTop: 2 }}>
                    {archetypeDisplayName(m.commit.archetype)} · Risk {m.commit.riskScore}/100 · {m.commit.author}
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: 'var(--mono)',
                    fontSize: '11.5px',
                    color: m.defeated ? '#76e4d2' : '#fda4af',
                    flexShrink: 0
                  }}
                >
                  {m.defeated ? 'SLAIN' : `${m.hp} HP`}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
