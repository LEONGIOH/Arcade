/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, Gamepad2, RotateCcw, Trophy } from 'lucide-react';
import { GAMES, GameCategory, GameId, GameMeta } from './data/games';
import { clearScoreBoard, loadScoreBoard, ScoreBoard } from './utils/scores';
import { soundFX } from './utils/sound';
import { VolleyballLegends } from './games/VolleyballLegends';
import { StreetHoops } from './games/StreetHoops';
import { ApexRacer } from './games/ApexRacer';
import { BrickBlitz } from './games/BrickBlitz';
import { Portal3DPreview } from './components/Portal3DPreview';

function parseHashGame(): GameId | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.hash.match(/^#\/spiel\/([a-z0-9-]+)$/);
  if (!match) return null;
  const candidate = match[1] as GameId;
  return GAMES.some((g) => g.id === candidate) ? candidate : null;
}

interface GameCoverImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
}

const GameCoverImage: React.FC<GameCoverImageProps> = ({ src, alt, title, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#171D26] via-[#1E293B] to-[#0E1218] flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <Gamepad2 className="w-8 h-8 text-[#F97316] mb-2" />
        <span className="font-display font-semibold text-sm text-white">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};

export default function App() {
  const [activeGameId, setActiveGameId] = useState<GameId | null>(() => parseHashGame());
  const [categoryFilter, setCategoryFilter] = useState<'Alle' | GameCategory>('Alle');
  const [scores, setScores] = useState<ScoreBoard>(() => loadScoreBoard());
  const [confirmReset, setConfirmReset] = useState(false);

  const refreshScores = useCallback(() => {
    setScores(loadScoreBoard());
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveGameId(parseHashGame());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openGame = useCallback((id: GameId) => {
    soundFX.click();
    window.location.hash = `#/spiel/${id}`;
    setActiveGameId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goHome = useCallback((sectionId?: string) => {
    soundFX.click();
    window.location.hash = sectionId ? `#${sectionId}` : '#/';
    setActiveGameId(null);
    if (sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleResetScores = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    soundFX.click();
    setScores(clearScoreBoard());
    setConfirmReset(false);
  };

  const featuredGame: GameMeta = GAMES[0];
  const activeGame = GAMES.find((g) => g.id === activeGameId) ?? null;
  const filteredGames =
    categoryFilter === 'Alle' ? GAMES : GAMES.filter((g) => g.category === categoryFilter);

  const totalPlays = Object.values(scores).reduce((acc, rec) => acc + rec.plays, 0);
  const totalWins = Object.values(scores).reduce((acc, rec) => acc + rec.wins, 0);

  return (
    <div className="min-h-screen bg-[#0E1218] text-[#F8FAFC] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#0E1218]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            onClick={() => goHome()}
            className="font-display text-lg font-bold tracking-tight text-white hover:text-[#F97316] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            SPIELHALLE
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <button
              onClick={() => goHome('alle-spiele')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Alle Spiele
            </button>
            <button
              onClick={() => openGame('volleyball-legends')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Volleyball Legends 3D
            </button>
            <button
              onClick={() => goHome('highscores')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Highscores
            </button>
            <button
              onClick={() => goHome('github-pages')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              GitHub Pages
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <div className="flex items-center shrink-0">
            {activeGame ? (
              <button
                onClick={() => goHome()}
                className="px-4 py-2 text-xs font-semibold bg-[#171D26] hover:bg-slate-800 text-white border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Zur Übersicht
              </button>
            ) : (
              <button
                onClick={() => openGame('volleyball-legends')}
                className="px-4 py-2 text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Volleyball spielen
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeGame ? (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
              <div className="flex flex-col gap-1.5">
                <button
                  onClick={() => goHome()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors w-fit cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Zurück zu allen Spielen
                </button>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {activeGame.title}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{activeGame.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeGame.players}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeGame.controlsSummary}</span>
                </div>
              </div>

              <div className="bg-[#171D26] border border-white/10 rounded-lg px-4 py-2.5 flex items-center gap-3 self-start sm:self-auto">
                <Trophy className="w-4 h-4 text-[#F97316]" />
                <div>
                  <div className="text-[11px] text-slate-400">Dein Rekord</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-white">
                    {scores[activeGame.id]?.highScore ?? 0} Pkt
                  </div>
                </div>
              </div>
            </div>

            {/* Active Game Canvas Stage */}
            {activeGame.id === 'volleyball-legends' && (
              <VolleyballLegends onScoreRecorded={refreshScores} onExit={() => goHome()} />
            )}
            {activeGame.id === 'street-hoops' && (
              <StreetHoops onScoreRecorded={refreshScores} />
            )}
            {activeGame.id === 'apex-racer' && (
              <ApexRacer onScoreRecorded={refreshScores} />
            )}
            {activeGame.id === 'brick-blitz' && (
              <BrickBlitz onScoreRecorded={refreshScores} />
            )}

            {/* Quick Switcher to other games */}
            <div className="pt-6 border-t border-white/10">
              <h2 className="font-display text-base font-semibold text-white mb-4">
                Weitere Spiele in deiner Sammlung
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {GAMES.filter((g) => g.id !== activeGame.id).map((g) => (
                  <button
                    key={g.id}
                    onClick={() => openGame(g.id)}
                    className="group text-left bg-[#171D26] hover:bg-[#1C2430] border border-white/10 rounded-xl overflow-hidden transition-colors flex items-center gap-3.5 p-3 cursor-pointer"
                  >
                    <div className="w-20 h-16 rounded-lg overflow-hidden shrink-0">
                      <GameCoverImage src={g.coverImage} alt={g.title} title={g.title} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display font-semibold text-sm text-white group-hover:text-[#F97316] transition-colors truncate">
                        {g.title}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 truncate">
                        {g.category} · {g.players}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Hero Spotlight: Volleyball Legends */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-[#171D26] border border-white/10 rounded-2xl overflow-hidden">
                <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-between gap-6">
                  <div className="flex flex-col gap-4">
                    <div className="text-xs font-medium text-[#F97316]">
                      Highlight-Spiel · {featuredGame.category} · {featuredGame.players}
                    </div>
                    <h1
                      className="font-display font-bold text-white tracking-tight leading-[1.08]"
                      style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.25rem)', textWrap: 'balance' }}
                    >
                      {featuredGame.title}
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-prose">
                      {featuredGame.description}
                    </p>
                    <ul className="flex flex-col gap-2 text-xs sm:text-sm text-slate-300 pt-1">
                      {featuredGame.highlights.map((item) => (
                        <li key={item} className="flex items-center gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F97316] shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <button
                      onClick={() => openGame('volleyball-legends')}
                      className="px-6 py-3 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Jetzt Volleyball spielen
                    </button>
                    <a
                      href="#alle-spiele"
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById('alle-spiele')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-4 py-3 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                    >
                      Alle 4 Spiele ansehen
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-7 relative min-h-[280px] lg:min-h-[420px]">
                  <Portal3DPreview />
                  <div className="hidden lg:block absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#171D26] to-transparent pointer-events-none" />
                </div>
              </div>

              {/* Full-width 4-column summary strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <div className="bg-[#171D26] border border-white/10 rounded-xl px-5 py-4">
                  <div className="text-xs text-slate-400">Verfügbare Spiele</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-white mt-1">
                    {GAMES.length}
                  </div>
                </div>
                <div className="bg-[#171D26] border border-white/10 rounded-xl px-5 py-4">
                  <div className="text-xs text-slate-400">Gespielte Runden</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-white mt-1">
                    {totalPlays}
                  </div>
                </div>
                <div className="bg-[#171D26] border border-white/10 rounded-xl px-5 py-4">
                  <div className="text-xs text-slate-400">Siege gesamt</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#F97316] mt-1">
                    {totalWins}
                  </div>
                </div>
                <div className="bg-[#171D26] border border-white/10 rounded-xl px-5 py-4">
                  <div className="text-xs text-slate-400">Hosting</div>
                  <div className="font-mono text-lg font-semibold text-white mt-1.5">
                    GitHub Pages Ready
                  </div>
                </div>
              </div>
            </section>

            {/* Games Grid */}
            <section id="alle-spiele" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-white/10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    Alle Spiele
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Direkt im Browser spielbar, ohne Ladezeiten oder Server-Abhängigkeit.
                  </p>
                </div>

                {/* Interactive Filter Segmented Control */}
                <div className="flex items-center gap-1 p-1 bg-[#171D26] border border-white/10 rounded-lg self-start">
                  {(['Alle', 'Sport', 'Action', 'Arcade'] as const).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        soundFX.click();
                        setCategoryFilter(cat);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        categoryFilter === cat
                          ? 'bg-[#F97316] text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredGames.map((game) => {
                  const rec = scores[game.id];
                  return (
                    <article
                      key={game.id}
                      className="bg-[#171D26] border border-white/10 rounded-xl overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-[#0B111C]">
                        <GameCoverImage
                          src={game.coverImage}
                          alt={`${game.title} Cover`}
                          title={game.title}
                          className="transition-transform duration-300 hover:scale-[1.03]"
                        />
                      </div>

                      <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-2 text-xs text-slate-400">
                            <span>{game.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>{game.players}</span>
                            <span aria-hidden="true">·</span>
                            <span>{game.duration}</span>
                          </div>
                          <h3 className="font-display text-xl font-bold text-white">
                            {game.title}
                          </h3>
                          <p className="text-sm text-slate-300 leading-relaxed">
                            {game.subtitle}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-4 pt-4 border-t border-white/10">
                          <div>
                            <div className="text-xs text-slate-400">Rekord</div>
                            <div className="font-mono text-sm font-semibold tabular-nums text-white">
                              {rec?.highScore ? `${rec.highScore} Pkt` : 'Noch kein Rekord'}
                            </div>
                          </div>
                          <button
                            onClick={() => openGame(game.id)}
                            className="px-5 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Spielen
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Local Highscores Table */}
            <section id="highscores" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-white/10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                    Lokale Highscores
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Deine Bestleistungen werden direkt im Browser gespeichert.
                  </p>
                </div>
                <button
                  onClick={handleResetScores}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#171D26] hover:bg-slate-800 text-slate-300 border border-white/10 rounded-lg transition-colors self-start cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {confirmReset ? 'Wirklich zurücksetzen?' : 'Rekorde zurücksetzen'}
                </button>
              </div>

              <div className="bg-[#171D26] border border-white/10 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
                      <th className="py-3.5 px-5">Spiel</th>
                      <th className="py-3.5 px-5">Kategorie</th>
                      <th className="py-3.5 px-5">Highscore</th>
                      <th className="py-3.5 px-5">Bestmarke</th>
                      <th className="py-3.5 px-5">Runden</th>
                      <th className="py-3.5 px-5 text-right">Aktion</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-sm">
                    {GAMES.map((game) => {
                      const rec = scores[game.id];
                      return (
                        <tr key={game.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3.5 px-5 font-medium text-white">{game.title}</td>
                          <td className="py-3.5 px-5 text-slate-400">{game.category}</td>
                          <td className="py-3.5 px-5 font-mono font-semibold tabular-nums text-[#F97316]">
                            {rec?.highScore ?? 0}
                          </td>
                          <td className="py-3.5 px-5 font-mono text-xs text-slate-300">
                            {rec?.bestMetricLabel ?? '—'}
                          </td>
                          <td className="py-3.5 px-5 font-mono tabular-nums text-slate-300">
                            {rec?.plays ?? 0}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              onClick={() => openGame(game.id)}
                              className="text-xs font-semibold text-[#F97316] hover:text-[#FB923C] transition-colors cursor-pointer"
                            >
                              Starten
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* GitHub Pages Deployment Section */}
            <section id="github-pages" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-white/10">
              <div className="bg-[#171D26] border border-white/10 rounded-xl p-6 sm:p-8">
                <div className="max-w-2xl mb-6">
                  <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                    Bereit für GitHub Pages
                  </h2>
                  <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                    Alle Spiele laufen komplett clientseitig im Browser. Relative Asset-Pfade, Hash-Routing und ein automatischer GitHub-Actions-Workflow sind bereits eingerichtet.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="flex flex-col gap-1.5">
                    <div className="font-display font-semibold text-sm text-white">
                      01. Auf GitHub hochladen
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Pushe das Projekt in dein GitHub-Repository auf den Branch <span className="font-mono text-slate-200">main</span>.
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="font-display font-semibold text-sm text-white">
                      02. Pages aktivieren
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Öffne im Repository <span className="text-slate-200">Settings · Pages</span> und wähle als Quelle <span className="text-slate-200">GitHub Actions</span>.
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="font-display font-semibold text-sm text-white">
                      03. Automatisch live
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Der Workflow baut den statischen <span className="font-mono text-slate-200">dist</span>-Ordner mit relativen Pfaden für jede Projekt-URL.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-white/10 py-6 px-4 sm:px-6 mt-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>SPIELHALLE · Statische Browser-Spiele-Sammlung</span>
          <div className="flex items-center gap-6">
            <button onClick={() => openGame('volleyball-legends')} className="hover:text-white transition-colors cursor-pointer">
              Volleyball Legends 3D
            </button>
            <button onClick={() => openGame('street-hoops')} className="hover:text-white transition-colors cursor-pointer">
              Street Hoops 3D
            </button>
            <button onClick={() => openGame('apex-racer')} className="hover:text-white transition-colors cursor-pointer">
              Apex Racer 3D
            </button>
            <button onClick={() => openGame('brick-blitz')} className="hover:text-white transition-colors cursor-pointer">
              Brick Blitz 3D
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
