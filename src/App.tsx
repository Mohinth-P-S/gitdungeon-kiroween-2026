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
    'Entered the crypt. Use WASD / Arrows to move, Space to strike adjacent commit monsters, or click Auto-Hunt.'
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
        pushEffect({ x: target.x, y: target.y }, 'VANQUISHED!', '#34d399');
        setCombatLog(
          `Vanquished ${archetypeDisplayName(target.commit.archetype)} [${target.commit.shortSha}]: "${target.commit.message}"`
        );
        dungeonSynth.play('slay');
        void ensureCommitDiffLoaded(target);
      } else if (res.target) {
        const counterDmg = Math.max(3, Math.round(target.commit.riskScore / 14));
        setPlayerHp((hp) => Math.max(10, hp - counterDmg));
        pushEffect({ x: target.x, y: target.y }, `-${PLAYER_ATTACK_DAMAGE}`, '#fbbf24');
        pushEffect(playerPos, `-${counterDmg}`, '#f43f5e');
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
        pushEffect({ x: nx, y: ny }, `+${res.healed} HP`, '#34d399');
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
    setCombatLog('No living commit monster adjacent. Step next to one or click Auto-Hunt.');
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
  }, [attemptMove, handleStrikeAdjacent]);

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

  return (
    <div className="dungeon-shell" data-high-contrast={highContrast ? 'true' : 'false'}>
      <header className="topbar">
        <div className="brand">
          <div className="brand-sigil" aria-hidden="true">
            <Swords size={20} />
          </div>
          <div>
            <h1>GitDungeon</h1>
            <p>Playable Haunted Git Repository Forensics · Kiroween 2026 (Frankenstein)</p>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-hunt"
            disabled={slainCount === monsters.length}
            onClick={handleAutoStep}
            title="Move one step or strike toward the nearest commit monster"
          >
            <Compass size={15} /> Auto-Hunt Step
          </button>

          <button type="button" className="btn" onClick={() => setShowLogModal(true)}>
            <FileText size={15} /> Paste git log
          </button>

          <button type="button" className="btn" onClick={handleExportReport}>
            <Download size={15} /> Post-Mortem (.md)
          </button>

          <button
            type="button"
            className={`btn ${audioOn ? 'btn-primary' : ''}`}
            onClick={() => setAudioOn(dungeonSynth.setEnabled(!audioOn))}
            aria-pressed={audioOn}
          >
            {audioOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            {audioOn ? 'Audio On' : 'Muted'}
          </button>

          <button
            type="button"
            className={`btn ${highContrast ? 'btn-primary' : ''}`}
            onClick={() => setHighContrast((v) => !v)}
            aria-pressed={highContrast}
          >
            <Eye size={15} /> High Contrast
          </button>
        </div>
      </header>

      <main className="main-wrap">
        <section className="source-bar" aria-label="Load Git repository or expedition">
          <div className="pill-row">
            <span style={{ fontSize: '0.75rem', color: 'var(--text-mist)', marginRight: 2 }}>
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
        </section>

        {errorMsg && (
          <div className="alert-banner" role="alert">
            <span>{errorMsg}</span>
            <button type="button" className="btn" onClick={() => setErrorMsg(null)}>
              Dismiss
            </button>
          </div>
        )}

        <section className="hud-grid" aria-label="Dungeon Telemetry">
          <div className="hud-card">
            <span className="hud-label">Explorer HP</span>
            <span
              className="hud-val"
              style={{ color: playerHp > 50 ? '#34d399' : '#fbbf24' }}
            >
              {playerHp} / {PLAYER_MAX_HP}
            </span>
            <span className="hud-sub">Blessed commits heal +18 HP</span>
          </div>

          <div className="hud-card">
            <span className="hud-label">Repo Risk Index</span>
            <span
              className="hud-val"
              style={{
                color:
                  world.overallRisk >= 70
                    ? '#f43f5e'
                    : world.overallRisk >= 40
                      ? '#fbbf24'
                      : '#34d399'
              }}
            >
              {world.overallRisk} / 100
            </span>
            <span className="hud-sub">{world.repoLabel}</span>
          </div>

          <div className="hud-card">
            <span className="hud-label">Commits Audited</span>
            <span className="hud-val" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Skull size={18} color="#c084fc" /> {slainCount} / {monsters.length}
            </span>
            <span className="hud-sub">Slay monsters to inspect diffs</span>
          </div>

          <div className="hud-card">
            <span className="hud-label">Boss Commit Status</span>
            <span
              className="hud-val"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                color: bossAlive ? '#fb923c' : '#34d399'
              }}
            >
              <Flame size={18} /> {bossAlive ? 'LURKING' : 'CLEARED'}
            </span>
            <span className="hud-sub">Highest-risk commit in crypt</span>
          </div>
        </section>

        <div className="arena-split">
          <section className="card-pane" aria-label="2D Dungeon Map">
            <div className="pane-head">
              <div>
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.98rem' }}>
                  Haunted Repository Crypt
                </strong>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-mist)' }}>
                  WASD / Arrows move · Bump or Space strikes · Click any monster to inspect
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, fontSize: '0.72rem', color: 'var(--text-mist)' }}>
                <span>● @ You</span>
                <span style={{ color: '#f43f5e' }}>● Hotfix</span>
                <span style={{ color: '#10b981' }}>● Revert</span>
                <span style={{ color: '#a855f7' }}>● 2AM</span>
                <span style={{ color: '#fb923c' }}>◆ Boss</span>
                <span style={{ color: '#34d399' }}>✚ Shrine</span>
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
                    <ArrowLeft size={15} />
                  </button>
                  <button type="button" className="btn" aria-label="Move Up" onClick={() => attemptMove(0, -1)}>
                    <ArrowUp size={15} />
                  </button>
                  <button type="button" className="btn" aria-label="Move Down" onClick={() => attemptMove(0, 1)}>
                    <ArrowDown size={15} />
                  </button>
                  <button type="button" className="btn" aria-label="Move Right" onClick={() => attemptMove(1, 0)}>
                    <ArrowRight size={15} />
                  </button>
                  <button type="button" className="btn btn-emerald" onClick={handleStrikeAdjacent}>
                    <Swords size={15} /> Strike (Space)
                  </button>
                </div>

                <span style={{ fontSize: '0.74rem', color: 'var(--text-mist)' }}>
                  Explored {exploredKeys.size} tiles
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
      </main>

      {showLogModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Paste local git log">
          <div className="modal-card">
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem' }}>
              Summon Dungeon from Local git log
            </strong>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-mist)' }}>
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
