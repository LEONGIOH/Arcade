export interface GameRecord {
  highScore: number;
  bestMetricLabel?: string;
  plays: number;
  wins: number;
  lastPlayed: string;
}

export type ScoreBoard = Record<string, GameRecord>;

const STORAGE_KEY = 'spielhalle_scores_v1';

export function loadScoreBoard(): ScoreBoard {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ScoreBoard;
  } catch {
    return {};
  }
}

export function saveGameResult(
  gameId: string,
  score: number,
  options?: { won?: boolean; bestMetricLabel?: string }
): ScoreBoard {
  const board = loadScoreBoard();
  const prev = board[gameId] ?? {
    highScore: 0,
    plays: 0,
    wins: 0,
    lastPlayed: new Date().toISOString(),
  };

  const isNewBest = score > prev.highScore;
  const updated: ScoreBoard = {
    ...board,
    [gameId]: {
      highScore: Math.max(prev.highScore, score),
      bestMetricLabel: isNewBest && options?.bestMetricLabel ? options.bestMetricLabel : prev.bestMetricLabel,
      plays: prev.plays + 1,
      wins: prev.wins + (options?.won ? 1 : 0),
      lastPlayed: new Date().toISOString(),
    },
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }

  return updated;
}

export function clearScoreBoard(): ScoreBoard {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return {};
}
