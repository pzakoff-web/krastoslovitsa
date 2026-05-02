// Scandinavian crossword grid generator
// Rules:
//  - Each word has a "clue cell" immediately before its first letter (left for H, above for V)
//  - Words must intersect (share a letter) with at least one already-placed word
//  - Same-direction letters cannot be orthogonally adjacent unless they share an
//    intersection with a perpendicular word at that exact cell

export type Dir = 'H' | 'V';

export interface PlacedWord {
  word: string;
  clue: string;
  clueRow: number;
  clueCol: number;
  dir: Dir;
}

export interface CellData {
  type: 'letter' | 'clue' | 'black';
  letter?: string;          // letter cells
  clue?: string;            // clue cells
  dir?: Dir;                // clue cells: direction of arrow
  wordIdx?: number;         // which word owns this clue cell
  dirs?: Set<Dir>;          // letter cells: which word directions use this cell
}

export interface Crossword {
  cells: Record<string, CellData>;
  words: PlacedWord[];
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

// ─── helpers ─────────────────────────────────────────────────────────────────

const key = (r: number, c: number) => `${r},${c}`;
const perp = (d: Dir): Dir => (d === 'H' ? 'V' : 'H');

function letterPos(clueRow: number, clueCol: number, dir: Dir, i: number) {
  return dir === 'H'
    ? { r: clueRow, c: clueCol + 1 + i }
    : { r: clueRow + 1 + i, c: clueCol };
}

// ─── validation ───────────────────────────────────────────────────────────────

function canPlace(
  cells: Record<string, CellData>,
  word: string,
  clueRow: number,
  clueCol: number,
  dir: Dir,
): boolean {
  const len = word.length;
  const pd = perp(dir);

  // Clue cell must be free (not a letter)
  const clueCell = cells[key(clueRow, clueCol)];
  if (clueCell && clueCell.type === 'letter') return false;

  // Cell immediately before clue (would merge two words of same direction)
  if (dir === 'H') {
    const c = cells[key(clueRow, clueCol - 1)];
    if (c?.type === 'letter') return false;
  } else {
    const c = cells[key(clueRow - 1, clueCol)];
    if (c?.type === 'letter') return false;
  }

  // Check each letter position
  let hasIntersection = false;

  for (let i = 0; i < len; i++) {
    const { r, c } = letterPos(clueRow, clueCol, dir, i);
    const existing = cells[key(r, c)];

    if (!existing || existing.type === 'black') {
      // Free cell — check no same-direction non-intersection neighbour
      const neighbours =
        dir === 'H'
          ? [cells[key(r - 1, c)], cells[key(r + 1, c)]]
          : [cells[key(r, c - 1)], cells[key(r, c + 1)]];

      for (const nb of neighbours) {
        if (nb?.type === 'letter') {
          const nbDirs = nb.dirs!;
          // Reject if neighbour has same direction but is NOT an intersection
          if (nbDirs.has(dir) && !nbDirs.has(pd)) return false;
        }
      }
    } else if (existing.type === 'clue') {
      return false; // can't place letter on a clue cell
    } else {
      // Occupied letter cell — must match and must be perpendicular (intersection)
      if (existing.letter !== word[i]) return false;
      if (!existing.dirs!.has(pd)) return false; // parallel overlap
      hasIntersection = true;
    }
  }

  // Cell after last letter must be free (no merging)
  const { r: ar, c: ac } = letterPos(clueRow, clueCol, dir, len);
  if (cells[key(ar, ac)]?.type === 'letter') return false;

  // Must intersect at least one existing word (except the very first placement)
  // (caller handles this — here we just validate geometry)
  return true;
}

// ─── placement ────────────────────────────────────────────────────────────────

interface PlaceDelta {
  clueKey: string;
  newKeys: string[];           // cells we created (delete to undo)
  intersectionKeys: string[];  // cells where we added a dir (remove dir to undo)
  dir: Dir;
}

function doPlace(
  cells: Record<string, CellData>,
  word: string,
  clue: string,
  clueRow: number,
  clueCol: number,
  dir: Dir,
  wordIdx: number,
): PlaceDelta {
  const clueKey = key(clueRow, clueCol);
  cells[clueKey] = { type: 'clue', clue, dir, wordIdx };
  const delta: PlaceDelta = { clueKey, newKeys: [], intersectionKeys: [], dir };

  for (let i = 0; i < word.length; i++) {
    const { r, c } = letterPos(clueRow, clueCol, dir, i);
    const k = key(r, c);
    const existing = cells[k];

    if (existing?.type === 'letter') {
      existing.dirs!.add(dir);
      delta.intersectionKeys.push(k);
    } else {
      cells[k] = { type: 'letter', letter: word[i], dirs: new Set([dir]) };
      delta.newKeys.push(k);
    }
  }
  return delta;
}

function undoPlace(cells: Record<string, CellData>, delta: PlaceDelta): void {
  delete cells[delta.clueKey];
  for (const k of delta.newKeys) delete cells[k];
  for (const k of delta.intersectionKeys) cells[k].dirs!.delete(delta.dir);
}

// ─── score: prefer compact grids (minimise bounding box) ─────────────────────

function boundingBox(cells: Record<string, CellData>) {
  let minR = Infinity, maxR = -Infinity, minC = Infinity, maxC = -Infinity;
  for (const k of Object.keys(cells)) {
    const [r, c] = k.split(',').map(Number);
    if (r < minR) minR = r; if (r > maxR) maxR = r;
    if (c < minC) minC = c; if (c > maxC) maxC = c;
  }
  return (maxR - minR + 1) * (maxC - minC + 1);
}

// ─── deep clone (cells contain mutable Sets) ─────────────────────────────────

function cloneCells(cells: Record<string, CellData>): Record<string, CellData> {
  const out: Record<string, CellData> = {};
  for (const k in cells) {
    const v = cells[k];
    out[k] = v.dirs ? { ...v, dirs: new Set(v.dirs) } : { ...v };
  }
  return out;
}

// ─── single attempt with BACKTRACKING ─────────────────────────────────────────

interface Candidate { clueRow: number; clueCol: number; dir: Dir; score: number; }

function findCandidates(
  cells: Record<string, CellData>,
  placed: PlacedWord[],
  word: string,
  clue: string,
  wi: number,
): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();

  for (const pw of placed) {
    const d = perp(pw.dir);
    for (let pi = 0; pi < pw.word.length; pi++) {
      const interR = pw.dir === 'H' ? pw.clueRow : pw.clueRow + 1 + pi;
      const interC = pw.dir === 'H' ? pw.clueCol + 1 + pi : pw.clueCol;
      const pwLetter = pw.word[pi];
      for (let ni = 0; ni < word.length; ni++) {
        if (word[ni] !== pwLetter) continue;
        const clueRow = d === 'H' ? interR : interR - 1 - ni;
        const clueCol = d === 'H' ? interC - 1 - ni : interC;

        // Dedupe positions before the expensive canPlace + score steps
        const posKey = `${clueRow},${clueCol},${d}`;
        if (seen.has(posKey)) continue;
        seen.add(posKey);

        if (!canPlace(cells, word, clueRow, clueCol, d)) continue;

        // Score in-place via doPlace + undoPlace (no cloning)
        const delta = doPlace(cells, word, clue, clueRow, clueCol, d, wi);
        const score = boundingBox(cells);
        undoPlace(cells, delta);

        out.push({ clueRow, clueCol, dir: d, score });
      }
    }
  }
  out.sort((a, b) => a.score - b.score);
  return out;
}

function placeRest(
  words: string[],
  clueMap: Record<string, string>,
  cells: Record<string, CellData>,
  placed: PlacedWord[],
  wi: number,
  budget: { nodes: number; maxNodes: number; maxCands: number },
): boolean {
  if (wi === words.length) return true;
  if (++budget.nodes > budget.maxNodes) return false;

  const word = words[wi];
  const clue = clueMap[word] ?? '';
  const cands = findCandidates(cells, placed, word, clue, wi)
    .slice(0, budget.maxCands);

  if (cands.length === 0) return false;

  for (const c of cands) {
    const delta = doPlace(cells, word, clue, c.clueRow, c.clueCol, c.dir, wi);
    placed.push({ word, clue, clueRow: c.clueRow, clueCol: c.clueCol, dir: c.dir });

    if (placeRest(words, clueMap, cells, placed, wi + 1, budget)) return true;

    undoPlace(cells, delta);
    placed.pop();
  }

  return false;
}

function tryPlace(
  words: string[],
  clueMap: Record<string, string>,
  firstDir: Dir,
  maxNodes: number,
  maxCands: number,
): Crossword | null {
  const cells: Record<string, CellData> = {};
  const placed: PlacedWord[] = [];

  const w0 = words[0];
  const c0 = clueMap[w0] ?? '';
  doPlace(cells, w0, c0, 0, 0, firstDir, 0);
  placed.push({ word: w0, clue: c0, clueRow: 0, clueCol: 0, dir: firstDir });

  const budget = { nodes: 0, maxNodes, maxCands };
  if (!placeRest(words, clueMap, cells, placed, 1, budget)) return null;

  let minRow = Infinity, maxRow = -Infinity;
  let minCol = Infinity, maxCol = -Infinity;
  for (const k of Object.keys(cells)) {
    const [r, c] = k.split(',').map(Number);
    if (r < minRow) minRow = r; if (r > maxRow) maxRow = r;
    if (c < minCol) minCol = c; if (c > maxCol) maxCol = c;
  }
  return { cells, words: placed, minRow, maxRow, minCol, maxCol };
}

// ─── shuffle helper ───────────────────────────────────────────────────────────

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ─── public API ───────────────────────────────────────────────────────────────

export interface GenerateOptions {
  maxAttempts?: number;
  maxNodesPerAttempt?: number;
  maxCandidatesPerWord?: number;
}

export function generate(
  words: string[],
  clueMap: Record<string, string>,
  opts: number | GenerateOptions = 60,
): Crossword | null {
  // Backwards-compat: number arg = maxAttempts
  const o: GenerateOptions = typeof opts === 'number' ? { maxAttempts: opts } : opts;
  const maxAttempts          = o.maxAttempts          ?? 60;
  const maxNodesPerAttempt   = o.maxNodesPerAttempt   ?? 30_000;
  const maxCandidatesPerWord = o.maxCandidatesPerWord ?? 8;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const order = attempt === 0 ? [...words] : shuffle([...words]);
    const firstDir: Dir = attempt % 2 === 0 ? 'H' : 'V';
    const result = tryPlace(order, clueMap, firstDir, maxNodesPerAttempt, maxCandidatesPerWord);
    if (result) return result;
  }
  return null;
}

// ─── grid accessor (normalised coordinates) ───────────────────────────────────

export function getCell(
  cw: Crossword,
  row: number,
  col: number,
): CellData {
  const r = row + cw.minRow;
  const c = col + cw.minCol;
  return cw.cells[key(r, c)] ?? { type: 'black' };
}

export function gridSize(cw: Crossword) {
  return {
    rows: cw.maxRow - cw.minRow + 1,
    cols: cw.maxCol - cw.minCol + 1,
  };
}
