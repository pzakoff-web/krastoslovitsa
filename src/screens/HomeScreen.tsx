import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Dimensions,
} from 'react-native';
import type { NavigateFn } from '../../App';
import { LEVEL_DATA } from '../data/levels-data';

interface Props {
  navigate: NavigateFn;
  unlockedLevel: number;
}

const TOTAL_LEVELS = LEVEL_DATA.length;
const { width } = Dimensions.get('window');
const COLS = 4;
const CELL_SIZE = (width - 48) / COLS;

const BG  = '#f2ede0';
const INK = '#111111';

export default function HomeScreen({ navigate, unlockedLevel }: Props) {
  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <Text style={styles.title}>Кръстословица</Text>
        <View style={styles.divider} />
        <Text style={styles.sub}>Скандинавски стил  ·  {TOTAL_LEVELS} нива</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.grid}
        showsVerticalScrollIndicator={false}
      >
        {Array.from({ length: TOTAL_LEVELS }, (_, i) => {
          const level     = i + 1;
          const isUnlocked  = level <= unlockedLevel;
          const isCompleted = level < unlockedLevel;
          const isCurrent   = level === unlockedLevel;

          return (
            <TouchableOpacity
              key={level}
              style={[
                styles.cell,
                isCompleted && styles.cellDone,
                isCurrent   && styles.cellCurrent,
                !isUnlocked && styles.cellLocked,
              ]}
              onPress={() => isUnlocked && navigate({ name: 'Game', level })}
              activeOpacity={isUnlocked ? 0.65 : 1}
            >
              {isCompleted && <Text style={styles.check}>✓</Text>}
              {!isUnlocked && <Text style={styles.lock}>🔒</Text>}
              <Text style={[styles.levelNum, !isUnlocked && styles.dimText]}>
                {level}
              </Text>
              <Text style={[styles.wordCount, !isUnlocked && styles.dimText]}>
                {level === 1 ? '1 дума' : `${level} думи`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },

  header: {
    paddingTop: 64, paddingBottom: 20, paddingHorizontal: 20,
    alignItems: 'center',
    borderBottomWidth: 2, borderColor: INK,
  },
  title: {
    fontSize: 30, fontWeight: '900', color: INK,
    letterSpacing: 1,
  },
  divider: {
    width: 40, height: 2, backgroundColor: INK,
    marginVertical: 10,
  },
  sub: { fontSize: 12, color: '#555555', letterSpacing: 0.5 },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
    gap: 12,
  },

  cell: {
    width: CELL_SIZE - 6,
    height: CELL_SIZE - 6,
    backgroundColor: '#ffffff',
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: '#aaaaaa',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cellDone: {
    backgroundColor: '#e0e0e0',
    borderColor: INK,
    borderWidth: 1.5,
  },
  cellCurrent: {
    backgroundColor: '#ffffff',
    borderColor: INK,
    borderWidth: 2.5,
  },
  cellLocked: {
    backgroundColor: '#f2ede0',
    borderColor: '#cccccc',
    borderWidth: 1,
    opacity: 0.5,
  },

  check: {
    position: 'absolute', top: 5, right: 7,
    fontSize: 11, color: INK, fontWeight: '900',
  },
  lock: {
    position: 'absolute', top: 3, right: 5,
    fontSize: 10,
  },
  levelNum:  { fontSize: 24, fontWeight: '900', color: INK },
  wordCount: { fontSize: 9, color: '#555555', marginTop: 2 },
  dimText:   { color: '#aaaaaa' },
});
