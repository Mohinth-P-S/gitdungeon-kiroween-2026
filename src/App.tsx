import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Download,
  FileText,
  Flame,
  Github,
  Pause,
  Play,
  RotateCcw,
  Swords,
  Volume2,
  VolumeX
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { dungeonSynth } from './audio/dungeonSynth';
import { DungeonCanvas, type FloatingFx } from './components/DungeonCanvas';
import { ForensicsPanel } from './components/ForensicsPanel';
import {
  activateShrine,
  findNextStepTowardObjective,
  findPathToTarget,
  manhattanDistance,
  strikeMonster
} from './engine/combat';
import { buildDungeonWorld, isWalkableTile } from './engine/dungeonGen';
import { HAUNTED_EXPEDITIONS } from './engine/expeditions';
import { archetypeDisplayName, parsePastedGitLog } from './engine/forensics';
import { fetchGitHubRepoCommits, fetchSingleCommitDetail } from './engine/githubCommits';
import { buildExpeditionMarkdownReport } from './engine/report';
import type { DungeonMonster, DungeonShrine, DungeonWorld, Point } from './engine/types';

const PLAYER_ATTACK_DAMAGE = 36;
const PLAYER_MAX_HP = 100;

function computeInitialExplored(center: Point): Set<string> {
  const keys = new Set<string>();
  for (let dy = -6; dy <= 6; dy += 1) {
    for (let dx = -6; dx <= 6; dx += 1) {
      if (Math.abs(dx) + Math.abs(dy) <= 6) {
        keys.add(`${center.x + dx},${center.y + dy}`);
      }
    }
  }
  return keys;
}

export function App() {
  const initialExp = HAUNTED_EXPEDITIONS[0];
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
  const [statusMessage, setStatusMessage] = useState('Ready');
  const [effects, setEffects] = useState<FloatingFx[]>([]);
  const [walkQueue, setWalkQueue] = useState<Point[]>([]);
  const [autoPlay, setAutoPlay] = useState(false);
  const [githubInput, setGithubInput] = useState('');
  const [isLoadingRepo, setIsLoadingRepo] = useState(false);
  const [loadingDiffSha, setLoadingDiffSha] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioOn, setAudioOn] = useState(false);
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
      for (let dy = -6; dy <= 6; dy += 1) {
        for (let dx = -6; dx <= 6; dx += 1) {
          if (Math.abs(dx) + Math.abs(dy) <= 6) {
            next.add(`${pt.x + dx},${pt.y + dy}`);
          }
        }
      }
      return next;
    });
  }, []);

  const hydrateWorld = useCallback((nextWorld: DungeonWorld, presetId: string | null) => {
    setAutoPlay(false);
    setWalkQueue([]);
    setActivePresetId(presetId);
    setWorld(nextWorld);
    setPlayerPos(nextWorld.playerSpawn);
    setPlayerHp(PLAYER_MAX_HP);
    setMonsters(nextWorld.monsters);
    setShrines(nextWorld.shrines);
    setExploredKeys(computeInitialExplored(nextWorld.playerSpawn));
    setSelectedMonsterId(nextWorld.monsters[0]?.id ?? null);
    setErrorMsg(null);
    setStatusMessage(`Loaded ${nextWorld.repoLabel}`);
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
        pushEffect({ x: target.x, y: target.y }, 'Checked!', '#5ea38c');
        setStatusMessage(
          `Checked ${archetypeDisplayName(target.commit.archetype)} [${target.commit.shortSha}]`
        );
        dungeonSynth.play('slay');
        void ensureCommitDiffLoaded(target);
      } else if (res.target) {
        const counterDmg = Math.max(3, Math.round(target.commit.riskScore / 14));
        setPlayerHp((hp) => Math.max(10, hp - counterDmg));
        pushEffect({ x: target.x, y: target.y }, `-${PLAYER_ATTACK_DAMAGE}`, '#c79554');
        pushEffect(playerPos, `-${counterDmg}`, '#c76f78');
        setStatusMessage(
          `Battling [${target.commit.shortSha}] (${res.target.hp}/${res.target.maxHp} HP left)`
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
      if (nx < 0 || nx >= world.width || ny < 0 || ny >= world.height) return false;
      if (!isWalkableTile(world.grid[ny][nx])) return false;

      const blockingMonster = monsters.find((m) => !m.defeated && m.x === nx && m.y === ny);
      if (blockingMonster) {
        performStrike(blockingMonster);
        return true;
      }

      const shrineHere = shrines.find((s) => !s.activated && s.x === nx && s.y === ny);
      if (shrineHere) {
        const res = activateShrine(shrines, shrineHere.id);
        setShrines(res.shrines);
        setPlayerHp((hp) => Math.min(PLAYER_MAX_HP, hp + res.healed));
        pushEffect({ x: nx, y: ny }, `+${res.healed} HP`, '#5ea38c');
        setStatusMessage(`Checkpoint [${shrineHere.commit.shortSha}] restored +${res.healed} HP`);
        dungeonSynth.play('shrine');
      }

      const nextPt = { x: nx, y: ny };
      setPlayerPos(nextPt);
      revealAround(nextPt);
      if (!shrineHere) dungeonSynth.play('step');
      return true;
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
    setStatusMessage('Move next to a commit node to strike.');
  }, [monsters, performStrike, playerPos]);

  const handleAutoStep = useCallback(() => {
    const adjacent = monsters.find(
      (m) => !m.defeated && manhattanDistance(playerPos, { x: m.x, y: m.y }) <= 1
    );
    if (adjacent) {
      performStrike(adjacent);
      return true;
    }

    const nextStep = findNextStepTowardObjective(world, playerPos, monsters, shrines);
    if (!nextStep) {
      setStatusMessage('All commits checked');
      setAutoPlay(false);
      return false;
    }
    attemptMove(nextStep.x - playerPos.x, nextStep.y - playerPos.y);
    return true;
  }, [attemptMove, monsters, performStrike, playerPos, shrines, world]);

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setTimeout(() => {
      handleAutoStep();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [autoPlay, handleAutoStep]);

  useEffect(() => {
    if (autoPlay || walkQueue.length === 0) return;
    const timer = window.setTimeout(() => {
      const [nextPt, ...rest] = walkQueue;
      const dx = nextPt.x - playerPos.x;
      const dy = nextPt.y - playerPos.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) {
        const blockedByMonster = monsters.find(
          (m) => !m.defeated && m.x === nextPt.x && m.y === nextPt.y
        );
        attemptMove(dx, dy);
        if (blockedByMonster && blockedByMonster.hp > PLAYER_ATTACK_DAMAGE) {
          return;
        }
        setWalkQueue(rest);
      } else {
        setWalkQueue([]);
      }
    }, 95);
    return () => window.clearTimeout(timer);
  }, [attemptMove, autoPlay, monsters, playerPos, walkQueue]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setAutoPlay(false);
        setWalkQueue([]);
        attemptMove(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setAutoPlay(false);
        setWalkQueue([]);
        attemptMove(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setAutoPlay(false);
        setWalkQueue([]);
        attemptMove(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setAutoPlay(false);
        setWalkQueue([]);
        attemptMove(1, 0);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlay(false);
        setWalkQueue([]);
        handleStrikeAdjacent();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attemptMove, handleStrikeAdjacent]);

  const walkToTile = useCallback(
    (targetPt: Point, monsterId?: string) => {
      setAutoPlay(false);
      if (monsterId) setSelectedMonsterId(monsterId);
      const clickedMonster = monsters.find((m) => m.x === targetPt.x && m.y === targetPt.y);
      if (clickedMonster) {
        setSelectedMonsterId(clickedMonster.id);
        void ensureCommitDiffLoaded(clickedMonster);
        if (!clickedMonster.defeated && manhattanDistance(playerPos, targetPt) <= 1) {
          performStrike(clickedMonster);
          setWalkQueue([]);
          return;
        }
      }

      const path = findPathToTarget(world, playerPos, targetPt, monsters);
      if (path.length > 0) {
        setWalkQueue(path);
      }
    },
    [ensureCommitDiffLoaded, monsters, performStrike, playerPos, world]
  );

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
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load repository commits.');
    } finally {
      setIsLoadingRepo(false);
    }
  };

  const handleLoadPastedLog = () => {
    const commits = parsePastedGitLog(pastedLog);
    if (commits.length === 0) {
      setErrorMsg('Paste at least one commit line first.');
      return;
    }
    hydrateWorld(buildDungeonWorld('local/pasted-git-log', commits), null);
    setShowLogModal(false);
  };

  const handleExportReport = () => {
    const snapshot: DungeonWorld = { ...world, monsters, shrines };
    const md = buildExpeditionMarkdownReport(snapshot);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'gitdungeon-report.md';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const slainCount = monsters.filter((m) => m.defeated).length;
  const bossAlive = monsters.some((m) => m.commit.isBoss && !m.defeated);

  return (
    <div className="dungeon-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-sigil" aria-hidden="true">
            <Swords size={20} />
          </div>
          <h1>GitDungeon</h1>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className={`btn ${autoPlay ? 'btn-pause' : 'btn-play'}`}
            disabled={slainCount === monsters.length && !autoPlay}
            onClick={() => {
              setWalkQueue([]);
              setAutoPlay((v) => !v);
            }}
          >
            {autoPlay ? <Pause size={16} /> : <Play size={16} />}
            {autoPlay ? 'Pause Auto-Play' : 'Auto-Play'}
          </button>

          <button
            type="button"
            className="btn"
            disabled={slainCount === monsters.length}
            onClick={() => {
              setAutoPlay(false);
              handleAutoStep();
            }}
          >
            <Compass size={16} /> Next Step
          </button>

          <button type="button" className="btn" onClick={handleExportReport}>
            <Download size={16} /> Download Report
          </button>

          <button
            type="button"
            className={`btn ${audioOn ? 'btn-primary' : ''}`}
            onClick={() => setAudioOn(dungeonSynth.setEnabled(!audioOn))}
            aria-pressed={audioOn}
          >
            {audioOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {audioOn ? 'Sound On' : 'Sound Off'}
          </button>
        </div>
      </header>

      <main className="main-wrap">
        <section className="source-bar" aria-label="Choose repository">
          <div className="pill-row">
            {HAUNTED_EXPEDITIONS.map((exp) => (
              <button
                key={exp.id}
                type="button"
                className={`pill ${activePresetId === exp.id ? 'active' : ''}`}
                onClick={() => handleSelectExpedition(exp.id)}
              >
                {exp.name}
              </button>
            ))}
          </div>

          <form className="repo-form" onSubmit={(e) => void handleSummonGitHub(e)}>
            <input
              type="text"
              className="crypt-input"
              placeholder="GitHub repo (e.g. expressjs/express)"
              aria-label="Public GitHub repository owner/repo or URL"
              value={githubInput}
              onChange={(e) => setGithubInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={isLoadingRepo}>
              <Github size={15} /> {isLoadingRepo ? 'Loading...' : 'Load Repo'}
            </button>
          </form>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => setShowLogModal(true)}>
              <FileText size={15} /> Paste Git Log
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
              <RotateCcw size={15} /> Restart
            </button>
          </div>
        </section>

        {errorMsg && (
          <div className="alert-banner" role="alert">
            <span>{errorMsg}</span>
            <button type="button" className="btn" onClick={() => setErrorMsg(null)}>
              Dismiss
            </button>
          </div>
        )}

        <section className="hud-grid" aria-label="Repo Stats">
          <div className="hud-card">
            <span className="hud-label">Health</span>
            <span className="hud-val">{playerHp} / {PLAYER_MAX_HP} HP</span>
          </div>

          <div className="hud-card">
            <span className="hud-label">Repo Risk Score</span>
            <span className="hud-val">{world.overallRisk} / 100</span>
            <span className="hud-sub">{world.repoLabel}</span>
          </div>

          <div className="hud-card">
            <span className="hud-label">Commits Checked</span>
            <span className="hud-val" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={20} color="#5ea38c" /> {slainCount} / {monsters.length}
            </span>
          </div>

          <div className="hud-card">
            <span className="hud-label">Main Boss Commit</span>
            <span className="hud-val" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Flame size={20} color={bossAlive ? '#c79554' : '#5ea38c'} />
              {bossAlive ? 'Active' : 'Cleared'}
            </span>
          </div>
        </section>

        <div className="arena-split">
          <section className="card-pane" aria-label="Repository Map">
            <div className="pane-head">
              <span className="pane-title">Repository Map</span>
              <div className="legend-strip">
                <span className="legend-item"><span className="legend-dot" style={{ background: '#6396cc' }} /> You</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: '#c76f78' }} /> Hotfix</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: '#5ea38c' }} /> Rollback</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: '#937db8' }} /> Late-Night</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: '#c79554' }} /> Boss</span>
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
                walkPreviewPath={walkQueue}
                effects={effects}
                onClickTile={(pt) => walkToTile(pt)}
              />

              <div className="controls-bar">
                <div className="dpad-row">
                  <button
                    type="button"
                    className="btn"
                    aria-label="Move Left"
                    onClick={() => {
                      setAutoPlay(false);
                      setWalkQueue([]);
                      attemptMove(-1, 0);
                    }}
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    aria-label="Move Up"
                    onClick={() => {
                      setAutoPlay(false);
                      setWalkQueue([]);
                      attemptMove(0, -1);
                    }}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    aria-label="Move Down"
                    onClick={() => {
                      setAutoPlay(false);
                      setWalkQueue([]);
                      attemptMove(0, 1);
                    }}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    aria-label="Move Right"
                    onClick={() => {
                      setAutoPlay(false);
                      setWalkQueue([]);
                      attemptMove(1, 0);
                    }}
                  >
                    <ArrowRight size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setAutoPlay(false);
                      setWalkQueue([]);
                      handleStrikeAdjacent();
                    }}
                  >
                    <Swords size={16} /> Strike
                  </button>
                </div>

                <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                  Explored {exploredKeys.size} tiles
                </span>
              </div>

              <div className="status-line" role="status" aria-live="polite">
                {statusMessage}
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
            onWalkToMonster={(pt, id) => walkToTile(pt, id)}
          />
        </div>
      </main>

      {showLogModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Paste local git log">
          <div className="modal-card">
            <strong style={{ fontSize: '1.1rem' }}>Paste Local Git Log</strong>
            <textarea
              className="log-textarea"
              value={pastedLog}
              onChange={(e) => setPastedLog(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn" onClick={() => setShowLogModal(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleLoadPastedLog}>
                Build Map
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
