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
    <section className="card-pane" aria-label="Commit Autopsy and Forensics Inspector">
      <div className="pane-head">
        <div>
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.98rem' }}>
            Commit Autopsy & Grimoire
          </strong>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-mist)' }}>
            Slay or click any commit monster to inspect its risk signals & diff
          </div>
        </div>
      </div>

      <div className="forensics-body">
        {activeMonster && (
          <div className="autopsy-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="tag tag-danger">
                  {archetypeDisplayName(activeMonster.commit.archetype)}
                </span>
                {activeMonster.commit.isBoss && (
                  <span className="tag tag-warn">BOSS COMMIT</span>
                )}
                <span className="tag">
                  Risk {activeMonster.commit.riskScore}/100
                </span>
              </div>

              {activeMonster.commit.htmlUrl && (
                <a
                  href={activeMonster.commit.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    color: '#c084fc',
                    fontSize: '0.75rem',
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

            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
              {activeMonster.commit.message}
            </div>

            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-mist)' }}>
              SHA <strong>{activeMonster.commit.shortSha}</strong> · {activeMonster.commit.author} ·{' '}
              {activeMonster.commit.timestamp}
            </div>

            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
              <span style={{ color: '#34d399' }}>+{activeMonster.commit.additions}</span>{' '}
              <span style={{ color: '#fb7185' }}>-{activeMonster.commit.deletions}</span>{' '}
              <span style={{ color: 'var(--text-mist)' }}>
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
              <div style={{ fontSize: '0.76rem', color: 'var(--text-mist)' }}>
                Summoning commit diff from GitHub...
              </div>
            )}

            {activeMonster.commit.files && activeMonster.commit.files.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                {activeMonster.commit.files.slice(0, 4).map((file) => (
                  <div key={file.filename}>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.73rem',
                        color: '#ddd6fe',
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
              fontSize: '0.76rem',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: 'var(--text-mist)',
              marginBottom: 6
            }}
          >
            Dungeon Commit Roster ({monsters.length} Monsters · {shrines.length} Shrines)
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 600 }}>
                    {m.defeated ? (
                      <Skull size={14} color="#a78bfa" />
                    ) : m.commit.isBoss ? (
                      <Flame size={14} color="#fbbf24" />
                    ) : (
                      <ShieldAlert size={14} color="#fb7185" />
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
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-mist)', marginTop: 2 }}>
                    {archetypeDisplayName(m.commit.archetype)} · Risk {m.commit.riskScore}/100 · {m.commit.author}
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    color: m.defeated ? '#34d399' : '#fda4af',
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
