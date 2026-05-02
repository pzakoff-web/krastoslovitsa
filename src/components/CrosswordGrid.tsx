import React, { useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Animated,
  PanResponder,
} from 'react-native';
import type { Crossword, CellData, PlacedWord } from '../engine/generator';
import { gridSize } from '../engine/generator';

// ─── props ────────────────────────────────────────────────────────────────────

interface Props {
  crossword: Crossword;
  answers: Record<string, string>;
  checked: boolean;
  selectedWord: PlacedWord | null;
  onLetterChange: (cellKey: string, letter: string) => void;
  onCellPress: (cellKey: string) => void;
}

// ─── constants ────────────────────────────────────────────────────────────────

const CELL = 44;

const C = {
  pageBg:   '#f2ede0',
  black:    '#111111',
  border:   '#555555',
  arrow:    '#f2ede0',
  clueText: '#f2ede0',
  letter:   '#ffffff',
  selected: '#e0dcd0',
  correct:  '#b8b8b8',
  wrongBg:  '#111111',
  wrongTxt: '#ffffff',
  inputTxt: '#111111',
};

// ─── helpers ──────────────────────────────────────────────────────────────────

const rawKey = (r: number, c: number) => `${r},${c}`;

function buildDisplay(cw: Crossword) {
  const { rows, cols } = gridSize(cw);
  return Array.from({ length: rows }, (_, dr) =>
    Array.from({ length: cols }, (_, dc) => {
      const r = dr + cw.minRow;
      const c = dc + cw.minCol;
      const k = rawKey(r, c);
      return { cell: (cw.cells[k] ?? { type: 'black' }) as CellData, k };
    }),
  );
}

function wordCellKeys(pw: PlacedWord): Set<string> {
  const s = new Set<string>();
  for (let i = 0; i < pw.word.length; i++) {
    const r = pw.dir === 'H' ? pw.clueRow : pw.clueRow + 1 + i;
    const c = pw.dir === 'H' ? pw.clueCol + 1 + i : pw.clueCol;
    s.add(rawKey(r, c));
  }
  return s;
}

function buildNextMap(cw: Crossword): Record<string, string | null> {
  const map: Record<string, string | null> = {};
  for (const pw of cw.words) {
    for (let i = 0; i < pw.word.length; i++) {
      const r = pw.dir === 'H' ? pw.clueRow : pw.clueRow + 1 + i;
      const c = pw.dir === 'H' ? pw.clueCol + 1 + i : pw.clueCol;
      const k = rawKey(r, c);
      if (!(k in map)) {
        map[k] = i < pw.word.length - 1
          ? pw.dir === 'H' ? rawKey(r, c + 1) : rawKey(r + 1, c)
          : null;
      }
    }
  }
  return map;
}

// ─── ZoomableView ─────────────────────────────────────────────────────────────
// PanResponder-based pinch-to-zoom + drag-to-pan. Works on iOS and Android.
// Taps (no movement) pass through to children (TouchableOpacity, TextInput).

function ZoomableView({ children }: { children: React.ReactNode }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const panXAnim  = useRef(new Animated.Value(0)).current;
  const panYAnim  = useRef(new Animated.Value(0)).current;

  const st = useRef({
    scale: 1, panX: 0, panY: 0,
    pinchDist: 0, scaleAtStart: 1,
    panStartX: 0, panStartY: 0, panBaseX: 0, panBaseY: 0,
    isPinching: false,
  });

  const dist = (touches: any[]) =>
    Math.hypot(touches[1].pageX - touches[0].pageX, touches[1].pageY - touches[0].pageY);

  const pr = useRef(PanResponder.create({
    // Never claim on start → taps reach children
    onStartShouldSetPanResponder: () => false,
    onStartShouldSetPanResponderCapture: () => false,
    // Capture 2-finger immediately (pinch); 1-finger only after meaningful movement
    onMoveShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length >= 2,
    onMoveShouldSetPanResponder: (e, g) =>
      e.nativeEvent.touches.length >= 2 || Math.hypot(g.dx, g.dy) > 6,

    onPanResponderGrant: (e) => {
      const t = Array.from(e.nativeEvent.touches) as any[];
      const s = st.current;
      s.panStartX = t[0].pageX; s.panStartY = t[0].pageY;
      s.panBaseX = s.panX;      s.panBaseY = s.panY;
      if (t.length >= 2) {
        s.isPinching = true;
        s.pinchDist = dist(t);
        s.scaleAtStart = s.scale;
      } else {
        s.isPinching = false;
      }
    },

    onPanResponderMove: (e) => {
      const t = Array.from(e.nativeEvent.touches) as any[];
      const s = st.current;
      if (t.length >= 2 && s.isPinching) {
        const d = dist(t);
        s.scale = Math.max(0.2, s.scaleAtStart * (d / s.pinchDist));
        scaleAnim.setValue(s.scale);
      } else if (!s.isPinching) {
        s.panX = s.panBaseX + (t[0].pageX - s.panStartX);
        s.panY = s.panBaseY + (t[0].pageY - s.panStartY);
        panXAnim.setValue(s.panX);
        panYAnim.setValue(s.panY);
      }
    },

    onPanResponderRelease:   () => { st.current.isPinching = false; },
    onPanResponderTerminate: () => { st.current.isPinching = false; },
  })).current;

  return (
    <View style={{ flex: 1, overflow: 'hidden' }} {...pr.panHandlers}>
      <Animated.View style={{
        transform: [
          { translateX: panXAnim },
          { translateY: panYAnim },
          { scale: scaleAnim },
        ],
        alignSelf: 'flex-start',
      }}>
        {children}
      </Animated.View>
    </View>
  );
}

// ─── sub-components ───────────────────────────────────────────────────────────

const BlackCell = React.memo(() => <View style={s.cellBlack} />);

const ClueCell = React.memo(({ clue, dir, isSelected }: {
  clue: string; dir: 'H' | 'V'; isSelected: boolean;
}) => (
  <View style={[s.cellClue, isSelected && s.clueCellSelected]}>
    <Text style={s.clueText} numberOfLines={5} adjustsFontSizeToFit>{clue}</Text>
    <Text style={s.clueArrow}>{dir === 'H' ? '▶' : '▼'}</Text>
  </View>
));

interface LetterProps {
  cellKey: string; letter: string; userLetter: string;
  checked: boolean; isSelected: boolean;
  inputRef: (ref: TextInput | null) => void;
  onChangeText: (text: string) => void;
  onPress: () => void;
}

const LetterCell = React.memo((p: LetterProps) => {
  const localRef = useRef<TextInput>(null);
  const isCorrect = p.checked && p.userLetter === p.letter;
  const isWrong   = p.checked && p.userLetter !== '' && p.userLetter !== p.letter;
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => { p.onPress(); localRef.current?.focus(); }}
      style={[
        s.cellLetter,
        p.isSelected && s.cellSelected,
        isCorrect    && s.cellCorrect,
        isWrong      && s.cellWrong,
      ]}
    >
      <TextInput
        ref={ref => { localRef.current = ref; p.inputRef(ref); }}
        style={[s.letterInput, isWrong && s.letterInputWrong]}
        value={p.userLetter}
        maxLength={2}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="one-time-code"
        spellCheck={false}
        onChangeText={p.onChangeText}
        selectTextOnFocus
        caretHidden
        pointerEvents="none"
      />
    </TouchableOpacity>
  );
});

// ─── main component ───────────────────────────────────────────────────────────

export default function CrosswordGrid({
  crossword, answers, checked, selectedWord, onLetterChange, onCellPress,
}: Props) {
  const inputRefs = useRef<Record<string, TextInput | null>>({});

  const display      = useMemo(() => buildDisplay(crossword),     [crossword]);
  const nextMap      = useMemo(() => buildNextMap(crossword),     [crossword]);
  const selectedKeys = useMemo(
    () => selectedWord ? wordCellKeys(selectedWord) : new Set<string>(),
    [selectedWord],
  );
  const selectedClueKey = selectedWord
    ? rawKey(selectedWord.clueRow, selectedWord.clueCol) : null;

  const handleChange = useCallback((k: string, text: string) => {
    const letter = text.toUpperCase().replace(/[^А-ЯЁ]/gi, '').slice(-1);
    onLetterChange(k, letter);
    if (letter && nextMap[k]) inputRefs.current[nextMap[k]!]?.focus();
  }, [nextMap, onLetterChange]);

  return (
    <ZoomableView>
      <View style={s.gridWrapper}>
        {display.map((row, dr) => (
          <View key={dr} style={s.row}>
            {row.map(({ cell, k }) => {
              if (cell.type === 'black') return <BlackCell key={k} />;
              if (cell.type === 'clue') {
                return (
                  <ClueCell
                    key={k} clue={cell.clue!} dir={cell.dir!}
                    isSelected={k === selectedClueKey}
                  />
                );
              }
              return (
                <LetterCell
                  key={k} cellKey={k}
                  letter={cell.letter!}
                  userLetter={answers[k] ?? ''}
                  checked={checked}
                  isSelected={selectedKeys.has(k)}
                  inputRef={ref => { inputRefs.current[k] = ref; }}
                  onChangeText={text => handleChange(k, text)}
                  onPress={() => onCellPress(k)}
                />
              );
            })}
          </View>
        ))}
      </View>
    </ZoomableView>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  gridWrapper: { padding: 12 },
  row: { flexDirection: 'row' },

  cellBlack: {
    width: CELL, height: CELL,
    backgroundColor: C.black,
    borderWidth: 0.5, borderColor: C.border,
  },

  cellClue: {
    width: CELL, height: CELL,
    backgroundColor: C.black,
    borderWidth: 0.5, borderColor: C.border,
    padding: 2, justifyContent: 'flex-start',
    overflow: 'hidden', position: 'relative',
  },
  clueCellSelected: {
    backgroundColor: '#333333',
    borderColor: '#888888',
    borderWidth: 1.5,
  },
  clueText: {
    color: C.clueText, fontSize: 6.5,
    lineHeight: 8, fontWeight: '500', flex: 1,
  },
  clueArrow: {
    position: 'absolute', bottom: 1, right: 2,
    color: C.arrow, fontSize: 9, fontWeight: '700', lineHeight: 10,
  },

  cellLetter: {
    width: CELL, height: CELL,
    backgroundColor: C.letter,
    borderWidth: 0.5, borderColor: C.border,
    alignItems: 'center', justifyContent: 'center',
  },
  cellSelected: { backgroundColor: C.selected },
  cellCorrect:  { backgroundColor: C.correct },
  cellWrong:    { backgroundColor: C.wrongBg },

  letterInput: {
    width: '100%', height: '100%',
    textAlign: 'center', textAlignVertical: 'center',
    fontSize: CELL * 0.42, fontWeight: '800',
    color: C.inputTxt, padding: 0, margin: 0,
  },
  letterInputWrong: { color: C.wrongTxt },
});
