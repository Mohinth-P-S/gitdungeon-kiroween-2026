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
    <section className="card-pane" aria-label="Commit Details">
      <div className="pane-head">
        <span className="pane-title">Commit Details</span>
      </div>

      <div className="forensics-body">
        {activeMonster && (
          <div className="autopsy-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <span className="tag tag-risk">
                  {archetypeDisplayName(activeMonster.commit.archetype)}
                </span>
                {activeMonster.commit.isBoss && <span className="tag tag-boss">Main Boss</span>}
                <span className="tag">Risk {activeMonster.commit.riskScore}/100</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {!activeMonster.defeated && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '6px 12px', fontSize: '0.86rem' }}
                    onClick={() =>
                      onWalkToMonster(
                        { x: activeMonster.x, y: activeMonster.y },
                        activeMonster.id
                      )
                    }
                  >
                    <Compass size={14} /> Walk & Battle
                  </button>
                )}

                {activeMonster.commit.htmlUrl && (
                  <a
                    href={activeMonster.commit.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      color: '#8ab2de',
                      fontSize: '0.88rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      textDecoration: 'none'
                    }}
                  >
                    GitHub <ExternalLink size={14} />
                  </a>
                )}
              </div>
            </div>

            <div style={{ fontWeight: 600, fontSize: '1.02rem', lineHeight: 1.45 }}>
              {activeMonster.commit.message}
            </div>

            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Commit <strong style={{ color: 'var(--text-soft)', fontFamily: 'var(--font-mono)' }}>{activeMonster.commit.shortSha}</strong> · {activeMonster.commit.author} · {activeMonster.commit.timestamp}
            </div>

            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem' }}>
              <span style={{ color: '#8ccbb3' }}>+{activeMonster.commit.additions} added</span>
              {' · '}
              <span style={{ color: '#dfa0a8' }}>-{activeMonster.commit.deletions} removed</span>
              {' · '}
              <span style={{ color: 'var(--text-muted)' }}>
                {activeMonster.commit.filesChanged} file(s) ·{' '}
                {activeMonster.defeated ? 'Checked' : `${activeMonster.hp}/${activeMonster.maxHp} HP`}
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
              <div style={{ fontSize: '0.88rem', color: 'var(--accent-blue)' }}>
                Loading code changes...
              </div>
            )}

            {activeMonster.commit.files && activeMonster.commit.files.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 2 }}>
                {activeMonster.commit.files.slice(0, 4).map((file) => (
                  <div key={file.filename}>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.84rem',
                        color: 'var(--text-soft)',
                        marginBottom: 4,
                        wordBreak: 'break-all'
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
              fontSize: '0.88rem',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginBottom: 8
            }}
          >
            Commits ({monsters.length} Risky · {shrines.length} Checkpoints)
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sortedRoster.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`roster-item ${activeMonster?.id === m.id ? 'active' : ''}`}
                onClick={() => onSelectMonster(m.id)}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.92rem', fontWeight: 600, lineHeight: 1.4 }}>
                    <span style={{ marginTop: 2, flexShrink: 0 }}>
                      {m.defeated ? (
                        <CheckCircle2 size={16} color="#5ea38c" />
                      ) : m.commit.isBoss ? (
                        <Flame size={16} color="#c79554" />
                      ) : (
                        <ShieldAlert size={16} color="#c76f78" />
                      )}
                    </span>
                    <span>
                      [{m.commit.shortSha}] {m.commit.message}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4, paddingLeft: 24 }}>
                    {archetypeDisplayName(m.commit.archetype)} · Risk {m.commit.riskScore}/100 · {m.commit.author}
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.86rem',
                    fontWeight: 600,
                    color: m.defeated ? '#5ea38c' : '#dfa0a8',
                    flexShrink: 0,
                    marginTop: 2
                  }}
                >
                  {m.defeated ? 'Done' : `${m.hp} HP`}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
