import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Download,
  Eye,
  FileText,
  Flame,
  Github,
  Orbit,
  RotateCcw,
  Skull,
  Swords,
  Volume2,
  VolumeX
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { dungeonSynth } from './audio/dungeonSynth';
import { DungeonCanvas, type FloatingFx } from './components/DungeonCanvas';
import { ForensicsPanel } from './components/ForensicsPanel';
import { StarfieldBackdrop } from './components/StarfieldBackdrop';
import {
  activateShrine,
  findNextStepTowardObjective,
  manhattanDistance,
  strikeMonster
} from './engine/combat';
import { buildDungeonWorld, isWalkableTile } from './engine/dungeonGen';
import { HAUNTED_EXPEDITIONS } from './engine/expeditions';
import { archetypeDisplayName, parsePastedGitLog } from './engine/forensics';
import { fetchGitHubRepoCommits, fetchSingleCommitDetail } from './engine/githubCommits';
import { buildExpeditionMarkdownReport } from './engine/report';
import type { DungeonMonster, DungeonShrine, DungeonWorld, Point } from './engine/types';

type ActiveView = 'overview' | 'arena' | 'telemetry' | 'architecture';

const PLAYER_ATTACK_DAMAGE = 36;
const PLAYER_MAX_HP = 100;

function computeInitialExplored(center: Point): Set<string> {
  const keys = new Set<string>();
  for (let dy = -5; dy <= 5; dy += 1) {
    for (let dx = -5; dx <= 5; dx += 1) {
      if (Math.abs(dx) + Math.abs(dy) <= 5) {
        keys.add(`${center.x + dx},${center.y + dy}`);
      }
    }
  }
  return keys;
}

export function App() {
  const initialExp = HAUNTED_EXPEDITIONS[0];
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [activePresetId, setActivePresetId] = useState<string | null>(initialExp.id);
  const [world, setWorld] = useState<DungeonWorld>(() =>
    buildDungeonWorld(initialExp.repoLabel, initialExp.commits)
  );
  const [playerPos, setPlayerPos] = useState<Point>(() => world.playerSpawn);
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [monsters, setMonsters] = useState<DungeonMonster[]>(() => world.monsters);
  const [shrines, setShrines] = useState<DungeonShrine[]>(() => world.shrines);
  const [exploredKeys, setExploredKeys] = useState<Set<string>>(() =>
    computeInitialExplored(world.playerSpawn)
  );
  const [selectedMonsterId, setSelectedMonsterId] = useState<string | null>(
    () => world.monsters[0]?.id ?? null
  );
  const [combatLog, setCombatLog] = useState(
    'Entered the crypt. Use WASD / Arrows to move, Space to strike adjacent commit monsters, or click Auto-Hunt Step.'
  );
  const [effects, setEffects] = useState<FloatingFx[]>([]);
  const [githubInput, setGithubInput] = useState('');
  const [isLoadingRepo, setIsLoadingRepo] = useState(false);
  const [loadingDiffSha, setLoadingDiffSha] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioOn, setAudioOn] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [pastedLog, setPastedLog] = useState(
    'a19f02b | alex | 2026-12-04T02:14:00Z | hotfix: emergency auth bypass fix | +94/-22\nc381ab0 | sam | 2026-12-04T03:05:00Z | Revert "emergency auth bypass fix" | +22/-94\nd8810ef | maya | 2026-12-03T16:40:00Z | test: add deterministic regression suite | +18/-0'
  );

  const pushEffect = useCallback((pt: Point, text: string, color: string) => {
    setEffects((prev) => [
      ...prev.slice(-8),
      { id: Date.now() + Math.random(), x: pt.x, y: pt.y, text, color, createdAt: performance.now() }
    ]);
  }, []);

  const revealAround = useCallback((pt: Point) => {
    setExploredKeys((prev) => {
      const next = new Set(prev);
      for (let dy = -5; dy <= 5; dy += 1) {
        for (let dx = -5; dx <= 5; dx += 1) {
          if (Math.abs(dx) + Math.abs(dy) <= 5) {
            next.add(`${pt.x + dx},${pt.y + dy}`);
          }
        }
      }
      return next;
    });
  }, []);

  const hydrateWorld = useCallback((nextWorld: DungeonWorld, presetId: string | null) => {
    setActivePresetId(presetId);
    setWorld(nextWorld);
    setPlayerPos(nextWorld.playerSpawn);
    setPlayerHp(PLAYER_MAX_HP);
    setMonsters(nextWorld.monsters);
    setShrines(nextWorld.shrines);
    setExploredKeys(computeInitialExplored(nextWorld.playerSpawn));
    setSelectedMonsterId(nextWorld.monsters[0]?.id ?? null);
    setErrorMsg(null);
    setCombatLog(
      `Summoned dungeon for ${nextWorld.repoLabel} (${nextWorld.monsters.length} commit monsters, Repo Risk ${nextWorld.overallRisk}/100).`
    );
    dungeonSynth.play('boss');
  }, []);

  const ensureCommitDiffLoaded = useCallback(
    async (monster: DungeonMonster) => {
      if (monster.commit.files && monster.commit.files.length > 0) return;
      if (!world.repoUrl || !world.repoLabel.includes('/')) return;
      setLoadingDiffSha(monster.commit.sha);
      try {
        const detail = await fetchSingleCommitDetail(world.repoLabel, monster.commit.sha);
        if (detail) {
          setMonsters((prev) =>
            prev.map((m) =>
              m.id === monster.id
                ? {
                    ...m,
                    commit: {
                      ...m.commit,
                      additions: detail.additions,
                      deletions: detail.deletions,
                      filesChanged: detail.filesChanged,
                      files: detail.files
                    }
                  }
                : m
            )
          );
        }
      } finally {
        setLoadingDiffSha(null);
      }
    },
    [world.repoLabel, world.repoUrl]
  );

  const performStrike = useCallback(
    (target: DungeonMonster) => {
      const res = strikeMonster(monsters, target.id, PLAYER_ATTACK_DAMAGE);
      setMonsters(res.monsters);
      setSelectedMonsterId(target.id);

      if (res.slainNow) {
        pushEffect({ x: target.x, y: target.y }, 'VANQUISHED!', '#76e4d2');
        setCombatLog(
          `Vanquished ${archetypeDisplayName(target.commit.archetype)} [${target.commit.shortSha}]: "${target.commit.message}"`
        );
        dungeonSynth.play('slay');
        void ensureCommitDiffLoaded(target);
      } else if (res.target) {
        const counterDmg = Math.max(3, Math.round(target.commit.riskScore / 14));
        setPlayerHp((hp) => Math.max(10, hp - counterDmg));
        pushEffect({ x: target.x, y: target.y }, `-${PLAYER_ATTACK_DAMAGE}`, '#dfc79c');
        pushEffect(playerPos, `-${counterDmg}`, '#ef4444');
        setCombatLog(
          `Struck [${target.commit.shortSha}] for ${PLAYER_ATTACK_DAMAGE} dmg (${res.target.hp}/${res.target.maxHp} HP left).`
        );
        dungeonSynth.play('strike');
      }
    },
    [ensureCommitDiffLoaded, monsters, playerPos, pushEffect]
  );

  const attemptMove = useCallback(
    (dx: number, dy: number) => {
      const nx = playerPos.x + dx;
      const ny = playerPos.y + dy;
      if (nx < 0 || nx >= world.width || ny < 0 || ny >= world.height) return;
      if (!isWalkableTile(world.grid[ny][nx])) return;

      const blockingMonster = monsters.find((m) => !m.defeated && m.x === nx && m.y === ny);
      if (blockingMonster) {
        performStrike(blockingMonster);
        return;
      }

      const shrineHere = shrines.find((s) => !s.activated && s.x === nx && s.y === ny);
      if (shrineHere) {
        const res = activateShrine(shrines, shrineHere.id);
        setShrines(res.shrines);
        setPlayerHp((hp) => Math.min(PLAYER_MAX_HP, hp + res.healed));
        pushEffect({ x: nx, y: ny }, `+${res.healed} HP`, '#76e4d2');
        setCombatLog(
          `Blessed Shrine [${shrineHere.commit.shortSha}] restored +${res.healed} HP ("${shrineHere.commit.message}").`
        );
        dungeonSynth.play('shrine');
      }

      const nextPt = { x: nx, y: ny };
      setPlayerPos(nextPt);
      revealAround(nextPt);
      if (!shrineHere) dungeonSynth.play('step');
    },
    [monsters, performStrike, playerPos, pushEffect, revealAround, shrines, world]
  );

  const handleStrikeAdjacent = useCallback(() => {
    const adjacent = monsters.find(
      (m) => !m.defeated && manhattanDistance(playerPos, { x: m.x, y: m.y }) <= 1
    );
    if (adjacent) {
      performStrike(adjacent);
      return;
    }
    setCombatLog('No living commit monster adjacent. Step next to one or click Auto-Hunt Step.');
  }, [monsters, performStrike, playerPos]);

  const handleAutoStep = useCallback(() => {
    const adjacent = monsters.find(
      (m) => !m.defeated && manhattanDistance(playerPos, { x: m.x, y: m.y }) <= 1
    );
    if (adjacent) {
      performStrike(adjacent);
      return;
    }

    const nextStep = findNextStepTowardObjective(world, playerPos, monsters, shrines);
    if (!nextStep) {
      setCombatLog('All commit monsters in this repository crypt have been vanquished!');
      return;
    }
    attemptMove(nextStep.x - playerPos.x, nextStep.y - playerPos.y);
  }, [attemptMove, monsters, performStrike, playerPos, shrines, world]);

  useEffect(() => {
    if (activeView !== 'arena') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        attemptMove(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        attemptMove(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        attemptMove(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        attemptMove(1, 0);
      } else if (e.key === ' ') {
        e.preventDefault();
        handleStrikeAdjacent();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, attemptMove, handleStrikeAdjacent]);

  const handleSelectExpedition = (id: string) => {
    const exp = HAUNTED_EXPEDITIONS.find((e) => e.id === id);
    if (!exp) return;
    hydrateWorld(buildDungeonWorld(exp.repoLabel, exp.commits), exp.id);
  };

  const handleSummonGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubInput.trim()) return;
    setIsLoadingRepo(true);
    setErrorMsg(null);
    try {
      const { repoLabel, repoUrl, commits } = await fetchGitHubRepoCommits(githubInput);
      hydrateWorld(buildDungeonWorld(repoLabel, commits, repoUrl), null);
      setActiveView('arena');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to summon repository commits.');
    } finally {
      setIsLoadingRepo(false);
    }
  };

  const handleLoadPastedLog = () => {
    const commits = parsePastedGitLog(pastedLog);
    if (commits.length === 0) {
      setErrorMsg('Paste at least one commit line before generating a dungeon.');
      return;
    }
    hydrateWorld(buildDungeonWorld('local/pasted-git-log', commits), null);
    setShowLogModal(false);
    setActiveView('arena');
  };

  const handleExportReport = () => {
    const snapshot: DungeonWorld = { ...world, monsters, shrines };
    const md = buildExpeditionMarkdownReport(snapshot);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'gitdungeon-forensics-report.md';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const slainCount = monsters.filter((m) => m.defeated).length;
  const bossAlive = monsters.some((m) => m.commit.isBoss && !m.defeated);
  const topOrbitNodes = [...monsters].sort((a, b) => b.commit.riskScore - a.commit.riskScore).slice(0, 4);

  return (
    <div className="dungeon-shell" data-high-contrast={highContrast ? 'true' : 'false'}>
      <StarfieldBackdrop highContrast={highContrast} />

      <header className="topbar">
        <button
          type="button"
          className="brand"
          onClick={() => setActiveView('overview')}
          aria-label="GitDungeon home"
        >
          <div className="brand-logo-frame" aria-hidden="true">
            <Orbit size={20} />
          </div>
          <span className="brand-copy">
            <strong>GITDUNGEON</strong>
            <small>COMMIT FORENSICS</small>
          </span>
        </button>

        <nav className="primary-nav" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-link ${activeView === 'overview' ? 'is-active' : ''}`}
            onClick={() => setActiveView('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            className={`nav-link ${activeView === 'arena' ? 'is-active' : ''}`}
            onClick={() => setActiveView('arena')}
          >
            Dungeon Arena <span className="nav-dot" style={{ background: '#76e4d2' }} />
          </button>
          <button
            type="button"
            className={`nav-link ${activeView === 'telemetry' ? 'is-active' : ''}`}
            onClick={() => setActiveView('telemetry')}
          >
            Telemetry <span className="nav-dot" style={{ background: '#f59e0b' }} />
          </button>
          <button
            type="button"
            className={`nav-link ${activeView === 'architecture' ? 'is-active' : ''}`}
            onClick={() => setActiveView('architecture')}
          >
            Architecture & Kiro
          </button>
        </nav>

        <div className="topbar-end">
          <span className="demo-state">
            <i className="status-live" /> {world.repoLabel}
          </span>

          <button
            type="button"
            className={`btn ${audioOn ? 'btn-primary' : ''}`}
            onClick={() => setAudioOn(dungeonSynth.setEnabled(!audioOn))}
            aria-pressed={audioOn}
          >
            {audioOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{audioOn ? 'Audio On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            className={`btn ${highContrast ? 'btn-primary' : ''}`}
            onClick={() => setHighContrast((v) => !v)}
            aria-pressed={highContrast}
          >
            <Eye size={14} />
            <span>Contrast</span>
          </button>

          <button type="button" className="btn" onClick={handleExportReport}>
            <Download size={14} />
            <span>Post-Mortem</span>
          </button>
        </div>
      </header>

      <main className="main-wrap">
        {errorMsg && (
          <div className="alert-banner" role="alert">
            <span>{errorMsg}</span>
            <button type="button" className="btn" onClick={() => setErrorMsg(null)}>
              Dismiss
            </button>
          </div>
        )}

        {/* ================= 1. OVERVIEW (AEROSPACE HERO + ORBITAL RADAR + 6-STAGE PIPELINE) ================= */}
        {activeView === 'overview' && (
          <section className="view-panel" aria-label="GitDungeon Mission Overview">
            <div className="hero-grid">
              <div className="hero-copy">
                <div className="eyebrow">
                  <span className="eyebrow-line" /> KIROWEEN 2026 / FRANKENSTEIN
                </div>
                <h1>
                  A playable view
                  <br />
                  of git history <em>in the crypt.</em>
                </h1>
                <p className="hero-description">
                  GitDungeon stitches together live GitHub commit forensics, a deterministic 2D
                  haunted roguelike, and procedural Web Audio—transforming risky hotfixes,
                  rollbacks, and 2 AM pushes into monsters you battle and inspect.
                </p>

                <div className="hero-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setActiveView('arena')}
                    style={{ padding: '12px 22px', fontSize: '14px' }}
                  >
                    <span>▷</span> Enter Dungeon Arena <span>↗</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={() => setActiveView('telemetry')}
                  >
                    Open commit telemetry ↗
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={() => setShowLogModal(true)}
                  >
                    Paste local git log ↗
                  </button>
                </div>

                <div className="data-caption">
                  <span className="caption-icon">i</span>
                  <span>
                    <strong>Zero-Backend Client Forensics</strong> · Works with live public GitHub
                    repos, pasted local <code>git log</code>, or curated haunted expeditions
                  </span>
                </div>
              </div>

              <div className="orbital-stage" aria-label="Interactive Commit Threat Orbit">
                <div className="stage-label">
                  <span>CRYPT TELEMETRY // {world.repoLabel.toUpperCase()}</span>
                  <span>{world.monsters.length} ACTIVE ENTITIES</span>
                </div>

                <div className="stage-coordinate">
                  SHA · <b>RISK {world.overallRisk}</b> · CHURN
                </div>

                <div className="orbital-art">
                  <div className="orbit orbit-one" />
                  <div className="orbit orbit-two" />
                  <div className="orbit orbit-three" />

                  <div className="planet">
                    <div>
                      <div className="planet-score">{world.overallRisk}</div>
                      <div className="planet-label">REPO RISK</div>
                    </div>
                  </div>

                  {topOrbitNodes[0] && (
                    <button
                      type="button"
                      className="orbit-node"
                      style={{ left: '2%', top: '18%' }}
                      onClick={() => {
                        setSelectedMonsterId(topOrbitNodes[0].id);
                        setActiveView('arena');
                      }}
                    >
                      <span className="node-ring" style={{ borderColor: '#ef4444' }} />
                      <span className="node-label">
                        [{topOrbitNodes[0].commit.shortSha}] <b>RISK {topOrbitNodes[0].commit.riskScore}</b>
                      </span>
                    </button>
                  )}

                  {topOrbitNodes[1] && (
                    <button
                      type="button"
                      className="orbit-node"
                      style={{ right: '1%', top: '24%', flexDirection: 'row-reverse' }}
                      onClick={() => {
                        setSelectedMonsterId(topOrbitNodes[1].id);
                        setActiveView('arena');
                      }}
                    >
                      <span className="node-ring" style={{ borderColor: '#f59e0b' }} />
                      <span className="node-label">
                        {archetypeDisplayName(topOrbitNodes[1].commit.archetype)}{' '}
                        <b>{topOrbitNodes[1].hp} HP</b>
                      </span>
                    </button>
                  )}

                  {topOrbitNodes[2] && (
                    <button
                      type="button"
                      className="orbit-node"
                      style={{ left: '4%', bottom: '20%' }}
                      onClick={() => {
                        setSelectedMonsterId(topOrbitNodes[2].id);
                        setActiveView('arena');
                      }}
                    >
                      <span className="node-ring" style={{ borderColor: '#a855f7' }} />
                      <span className="node-label">
                        [{topOrbitNodes[2].commit.shortSha}] <b>+{topOrbitNodes[2].commit.additions}</b>
                      </span>
                    </button>
                  )}

                  {topOrbitNodes[3] && (
                    <button
                      type="button"
                      className="orbit-node"
                      style={{ right: '3%', bottom: '18%', flexDirection: 'row-reverse' }}
                      onClick={() => {
                        setSelectedMonsterId(topOrbitNodes[3].id);
                        setActiveView('arena');
                      }}
                    >
                      <span className="node-ring" style={{ borderColor: '#76e4d2' }} />
                      <span className="node-label">
                        {world.shrines.length} SHRINES <b>+18 HP</b>
                      </span>
                    </button>
                  )}
                </div>

                <div className="stage-footer">
                  <span>
                    <i className="status-live" style={{ display: 'inline-block', marginRight: 6 }} />
                    CLICK ANY ORBIT NODE TO LAUNCH ARENA
                  </span>
                  <span>BFS VERIFIED</span>
                </div>
              </div>
            </div>

            <div className="overview-rail">
              <div className="rail-item">
                <span className="rail-label">ACTIVE REPOSITORY</span>
                <strong>
                  <i className="status-ring" /> {world.repoLabel}
                </strong>
              </div>
              <div className="rail-item">
                <span className="rail-label">DUNGEON ENGINE</span>
                <strong>BFS-Connected 33×23 Crypt + Torchlight</strong>
              </div>
              <div className="rail-item">
                <span className="rail-label">KIRO VERIFICATION</span>
                <strong>Specs, Hooks & 8/8 fast-check PBT Passing</strong>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveView('arena')}
              >
                Open Arena ↗
              </button>
            </div>

            <div className="mission-workflow-panel">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8
                }}
              >
                <div>
                  <span className="panel-kicker">
                    KIROWEEN 2026 // 6-STAGE FRANKENSTEIN FORENSICS PIPELINE
                  </span>
                  <h3 style={{ margin: '4px 0 0', fontSize: '18px', color: '#ffffff' }}>
                    From Raw Git Commits to Playable Post-Mortem
                  </h3>
                </div>
                <span className="panel-status">DETERMINISTIC + CLIENT-SIDE</span>
              </div>

              <div className="workflow-grid">
                <div className="stage-card" style={{ borderTop: '3px solid #38bdf8' }}>
                  <small style={{ color: '#38bdf8' }}>STAGE 01</small>
                  <h4>1. SUMMON</h4>
                  <p>
                    Fetch live commits from any public GitHub repository, paste local{' '}
                    <code>git log</code>, or choose a curated expedition.
                  </p>
                </div>
                <div className="stage-card" style={{ borderTop: '3px solid #76e4d2' }}>
                  <small style={{ color: '#76e4d2' }}>STAGE 02</small>
                  <h4>2. SCORE</h4>
                  <p>
                    Evaluate line churn, 00:00–05:00 pushes, urgent hotfix markers, and reverts
                    into bounded 0–100 risk scores.
                  </p>
                </div>
                <div className="stage-card" style={{ borderTop: '3px solid #f59e0b' }}>
                  <small style={{ color: '#f59e0b' }}>STAGE 03</small>
                  <h4>3. CARVE</h4>
                  <p>
                    Seed a deterministic 6-chamber dungeon connected by corridors with BFS-verified
                    reachability to every monster.
                  </p>
                </div>
                <div className="stage-card" style={{ borderTop: '3px solid #ef4444' }}>
                  <small style={{ color: '#ef4444' }}>STAGE 04</small>
                  <h4>4. EXPLORE</h4>
                  <p>
                    Navigate fog-of-war rooms via keyboard, D-Pad, or Auto-Hunt Step with
                    procedural chiptune audio feedback.
                  </p>
                </div>
                <div className="stage-card" style={{ borderTop: '3px solid #dfc79c' }}>
                  <small style={{ color: '#dfc79c' }}>STAGE 05</small>
                  <h4>5. VANQUISH</h4>
                  <p>
                    Battle commit monsters to inspect file diffs, risk signals, and direct GitHub
                    commit records.
                  </p>
                </div>
                <div className="stage-card" style={{ borderTop: '3px solid #a855f7' }}>
                  <small style={{ color: '#a855f7' }}>STAGE 06</small>
                  <h4>6. EXPORT</h4>
                  <p>
                    Generate a downloadable Markdown Post-Mortem report ranking the highest-risk
                    commits uncovered in the crypt.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================= 2. PLAYABLE DUNGEON ARENA ================= */}
        {activeView === 'arena' && (
          <section className="view-panel" aria-label="Playable Dungeon Arena">
            <section className="source-bar" aria-label="Load Git repository or expedition">
              <div className="pill-row">
                <span style={{ fontSize: '12px', color: 'var(--faint)', marginRight: 2 }}>
                  Expeditions:
                </span>
                {HAUNTED_EXPEDITIONS.map((exp) => (
                  <button
                    key={exp.id}
                    type="button"
                    className={`pill ${activePresetId === exp.id ? 'active' : ''}`}
                    onClick={() => handleSelectExpedition(exp.id)}
                    title={exp.tagline}
                  >
                    {exp.name}
                  </button>
                ))}
              </div>

              <form className="repo-form" onSubmit={(e) => void handleSummonGitHub(e)}>
                <input
                  type="text"
                  className="crypt-input"
                  placeholder="Summon GitHub repo (e.g. expressjs/express)"
                  aria-label="Public GitHub repository owner/repo or URL"
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" disabled={isLoadingRepo}>
                  <Github size={14} /> {isLoadingRepo ? 'Summoning...' : 'Summon'}
                </button>
              </form>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn" onClick={() => setShowLogModal(true)}>
                  <FileText size={14} /> Paste git log
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    hydrateWorld(
                      { ...world, monsters: world.monsters, shrines: world.shrines },
                      activePresetId
                    )
                  }
                >
                  <RotateCcw size={14} /> Reset Run
                </button>
              </div>
            </section>

            <section className="metric-grid" aria-label="Dungeon Telemetry">
              <div className="metric-card">
                <div className="metric-top">
                  <span>EXPLORER HP</span>
                  <span style={{ color: '#76e4d2' }}>●</span>
                </div>
                <div
                  className="metric-value"
                  style={{ color: playerHp > 50 ? '#76e4d2' : '#f59e0b' }}
                >
                  {playerHp} <small style={{ fontSize: '14px', color: '#94a3b8' }}>/ {PLAYER_MAX_HP}</small>
                </div>
                <div className="metric-bottom">
                  <span>Shrines heal +18 HP</span>
                  <span className="mini-chart mini-chart-mint" />
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-top">
                  <span>REPO RISK INDEX</span>
                  <span style={{ color: '#dfc79c' }}>◆</span>
                </div>
                <div
                  className="metric-value"
                  style={{
                    color:
                      world.overallRisk >= 70
                        ? '#ef4444'
                        : world.overallRisk >= 40
                          ? '#f59e0b'
                          : '#76e4d2'
                  }}
                >
                  {world.overallRisk} <small style={{ fontSize: '14px', color: '#94a3b8' }}>/ 100</small>
                </div>
                <div className="metric-bottom">
                  <span>{world.repoLabel}</span>
                  <span className="mini-chart mini-chart-gold" />
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-top">
                  <span>COMMITS AUDITED</span>
                  <Skull size={15} color="#38bdf8" />
                </div>
                <div className="metric-value">
                  {slainCount} <small style={{ fontSize: '14px', color: '#94a3b8' }}>/ {monsters.length}</small>
                </div>
                <div className="metric-bottom">
                  <span>Slay monsters to inspect diffs</span>
                  <span className="mini-chart" />
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-top">
                  <span>BOSS THREAT STATUS</span>
                  <Flame size={15} color={bossAlive ? '#f59e0b' : '#76e4d2'} />
                </div>
                <div
                  className="metric-value"
                  style={{
                    fontSize: '26px',
                    color: bossAlive ? '#f59e0b' : '#76e4d2'
                  }}
                >
                  {bossAlive ? 'LURKING' : 'CLEARED'}
                </div>
                <div className="metric-bottom">
                  <span>Highest-risk commit in crypt</span>
                </div>
              </div>
            </section>

            <div className="arena-split">
              <section className="panel" aria-label="2D Dungeon Map">
                <div className="panel-heading">
                  <div>
                    <span className="panel-kicker">SPATIAL SECTOR MAP // 01</span>
                    <h2>Haunted Repository Crypt</h2>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-hunt"
                      disabled={slainCount === monsters.length}
                      onClick={handleAutoStep}
                    >
                      <Compass size={14} /> Auto-Hunt Step
                    </button>
                  </div>
                </div>

                <div className="canvas-stage">
                  <DungeonCanvas
                    world={world}
                    playerPos={playerPos}
                    monsters={monsters}
                    shrines={shrines}
                    exploredKeys={exploredKeys}
                    selectedMonsterId={selectedMonsterId}
                    effects={effects}
                    highContrast={highContrast}
                    onClickTile={(pt) => {
                      const clickedMonster = monsters.find((m) => m.x === pt.x && m.y === pt.y);
                      if (clickedMonster) {
                        setSelectedMonsterId(clickedMonster.id);
                        if (!clickedMonster.defeated && manhattanDistance(playerPos, pt) <= 1) {
                          performStrike(clickedMonster);
                        } else {
                          void ensureCommitDiffLoaded(clickedMonster);
                        }
                        return;
                      }
                      const dx = pt.x - playerPos.x;
                      const dy = pt.y - playerPos.y;
                      if (Math.abs(dx) + Math.abs(dy) === 1) {
                        attemptMove(dx, dy);
                      } else if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) {
                        attemptMove(Math.sign(dx), 0);
                      } else if (dy !== 0) {
                        attemptMove(0, Math.sign(dy));
                      }
                    }}
                  />

                  <div className="controls-bar">
                    <div className="dpad-row">
                      <button type="button" className="btn" aria-label="Move Left" onClick={() => attemptMove(-1, 0)}>
                        <ArrowLeft size={14} />
                      </button>
                      <button type="button" className="btn" aria-label="Move Up" onClick={() => attemptMove(0, -1)}>
                        <ArrowUp size={14} />
                      </button>
                      <button type="button" className="btn" aria-label="Move Down" onClick={() => attemptMove(0, 1)}>
                        <ArrowDown size={14} />
                      </button>
                      <button type="button" className="btn" aria-label="Move Right" onClick={() => attemptMove(1, 0)}>
                        <ArrowRight size={14} />
                      </button>
                      <button type="button" className="btn btn-primary" onClick={handleStrikeAdjacent}>
                        <Swords size={14} /> Strike (Space)
                      </button>
                    </div>

                    <span style={{ fontFamily: 'var(--mono)', fontSize: '11.5px', color: 'var(--faint)' }}>
                      WASD / Arrows · Explored {exploredKeys.size} tiles
                    </span>
                  </div>

                  <div className="combat-log" role="status" aria-live="polite">
                    {combatLog}
                  </div>
                </div>
              </section>

              <ForensicsPanel
                monsters={monsters}
                shrines={shrines}
                selectedMonsterId={selectedMonsterId}
                loadingDiffSha={loadingDiffSha}
                onSelectMonster={(id) => {
                  setSelectedMonsterId(id);
                  const target = monsters.find((m) => m.id === id);
                  if (target) void ensureCommitDiffLoaded(target);
                }}
              />
            </div>
          </section>
        )}

        {/* ================= 3. COMMIT TELEMETRY MATRIX ================= */}
        {activeView === 'telemetry' && (
          <section className="view-panel" aria-label="Commit Forensics Matrix">
            <div className="panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-kicker">FORENSICS MATRIX // {world.repoLabel}</span>
                  <h2>Chronological & Risk Telemetry</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setActiveView('arena')}
                >
                  Return to Arena ↗
                </button>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="telemetry-table">
                  <thead>
                    <tr>
                      <th>Commit SHA</th>
                      <th>Archetype</th>
                      <th>Author & Timestamp</th>
                      <th>Churn</th>
                      <th>Risk Score</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...monsters]
                      .sort((a, b) => b.commit.riskScore - a.commit.riskScore)
                      .map((m) => (
                        <tr key={m.id}>
                          <td style={{ fontFamily: 'var(--mono)', color: '#7dd3fc' }}>
                            {m.commit.shortSha}
                          </td>
                          <td>
                            <span className="tag tag-danger">
                              {archetypeDisplayName(m.commit.archetype)}
                            </span>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{m.commit.message}</div>
                            <div style={{ fontSize: '12px', color: 'var(--faint)' }}>
                              {m.commit.author} · {m.commit.timestamp}
                            </div>
                          </td>
                          <td style={{ fontFamily: 'var(--mono)', fontSize: '12px' }}>
                            <span style={{ color: '#76e4d2' }}>+{m.commit.additions}</span> /{' '}
                            <span style={{ color: '#fda4af' }}>-{m.commit.deletions}</span>
                          </td>
                          <td style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>
                            {m.commit.riskScore}/100
                          </td>
                          <td
                            style={{
                              fontFamily: 'var(--mono)',
                              color: m.defeated ? '#76e4d2' : '#fbbf24'
                            }}
                          >
                            {m.defeated ? 'SLAIN' : `${m.hp}/${m.maxHp} HP`}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn"
                              onClick={() => {
                                setSelectedMonsterId(m.id);
                                setActiveView('arena');
                              }}
                            >
                              Inspect ↗
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= 4. ARCHITECTURE & KIRO SPECS ================= */}
        {activeView === 'architecture' && (
          <section className="view-panel" aria-label="Architecture and Kiro Workflow">
            <div className="panel" style={{ padding: '22px' }}>
              <span className="panel-kicker">SYSTEM ARCHITECTURE & KIRO INTEGRATION</span>
              <h2 style={{ margin: '6px 0 10px', fontFamily: 'var(--serif)', fontSize: '30px' }}>
                Three Unlikely Engines Stitched Into One
              </h2>
              <p style={{ margin: 0, color: 'var(--muted)', maxWidth: 780, lineHeight: 1.7 }}>
                Built for <strong>Kiroween 2026 (Frankenstein)</strong> using Kiro Spec-Driven
                Development, Steering rules, Automated Hooks, and Property-Based Testing with{' '}
                <code>fast-check</code>.
              </p>

              <div className="arch-grid">
                <div className="arch-card">
                  <span className="panel-kicker">01 // FORENSICS ENGINE</span>
                  <h3>GitHub & git log Ingestion</h3>
                  <p>
                    Normalizes live GitHub commits, local pasted logs, and curated expeditions in
                    pure TypeScript (<code>src/engine/forensics.ts</code>), flagging midnight
                    commits, hotfix hacks, reverts, and high-churn monoliths.
                  </p>
                </div>

                <div className="arch-card">
                  <span className="panel-kicker">02 // ROGUELIKE GENERATOR</span>
                  <h3>BFS-Verified 2D Dungeon</h3>
                  <p>
                    Deterministically carves 6 sector-partitioned rooms connected via corridors (
                    <code>src/engine/dungeonGen.ts</code>), ensuring every spawned monster and
                    shrine is strictly reachable from the explorer spawn.
                  </p>
                </div>

                <div className="arch-card">
                  <span className="panel-kicker">03 // KIRO & PBT SUITE</span>
                  <h3>Specs, Hooks & Invariants</h3>
                  <ul style={{ paddingLeft: 18, margin: '8px 0 0' }}>
                    <li>Steering docs in <code>.kiro/steering/</code></li>
                    <li>EARS specs & tasks in <code>.kiro/specs/</code></li>
                    <li>Save & build hooks in <code>.kiro/hooks/</code></li>
                    <li>5 <code>fast-check</code> invariants + 3 unit tests</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <span>GITDUNGEON // KIROWEEN 2026 (FRANKENSTEIN)</span>
        <span>PURE CLIENT ENGINE · ZERO EXTERNAL MEDIA ASSETS</span>
        <span>MIT LICENSE · MOHINTH-P-S</span>
      </footer>

      <nav className="mobile-dock" aria-label="Mobile quick navigation">
        <button
          type="button"
          className={`dock-link ${activeView === 'overview' ? 'is-active' : ''}`}
          onClick={() => setActiveView('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          className={`dock-link ${activeView === 'arena' ? 'is-active' : ''}`}
          onClick={() => setActiveView('arena')}
        >
          Arena
        </button>
        <button
          type="button"
          className={`dock-link ${activeView === 'telemetry' ? 'is-active' : ''}`}
          onClick={() => setActiveView('telemetry')}
        >
          Telemetry
        </button>
        <button
          type="button"
          className={`dock-link ${activeView === 'architecture' ? 'is-active' : ''}`}
          onClick={() => setActiveView('architecture')}
        >
          Kiro
        </button>
      </nav>

      {showLogModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Paste local git log">
          <div className="modal-card">
            <strong style={{ fontFamily: 'var(--serif)', fontSize: '20px' }}>
              Summon Dungeon from Local git log
            </strong>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
              Paste <code>git log --oneline</code> or pipe-formatted lines (
              <code>sha | author | ISO-date | message | +add/-del</code>):
            </p>
            <textarea
              className="log-textarea"
              value={pastedLog}
              onChange={(e) => setPastedLog(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setShowLogModal(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleLoadPastedLog}>
                Forge Dungeon
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
