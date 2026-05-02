import React, { useState, useEffect, useCallback } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeScreen from './src/screens/HomeScreen';
import GameScreen from './src/screens/GameScreen';
import { LEVEL_DATA } from './src/data/levels-data';

export type Screen =
  | { name: 'Home' }
  | { name: 'Game'; level: number };

export type NavigateFn = (screen: Screen) => void;

const PROGRESS_KEY = '@krastoslovitsa_progress';
const TOTAL_LEVELS = LEVEL_DATA.length;

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'Home' });
  const [unlockedLevel, setUnlockedLevel] = useState(1);

  useEffect(() => {
    AsyncStorage.getItem(PROGRESS_KEY).then(val => {
      const completed = val ? parseInt(val, 10) : 0;
      setUnlockedLevel(Math.min(completed + 1, TOTAL_LEVELS));
    });
  }, []);

  const navigate: NavigateFn = useCallback((s) => setScreen(s), []);
  const goBack = useCallback(() => setScreen({ name: 'Home' }), []);

  const handleLevelComplete = useCallback((level: number) => {
    setUnlockedLevel(prev => {
      const next = Math.min(level + 1, TOTAL_LEVELS);
      if (next > prev) {
        AsyncStorage.setItem(PROGRESS_KEY, String(level));
        return next;
      }
      return prev;
    });
  }, []);

  return (
    <SafeAreaProvider>
      {screen.name === 'Home' ? (
        <HomeScreen navigate={navigate} unlockedLevel={unlockedLevel} />
      ) : (
        <GameScreen
          level={screen.level}
          navigate={navigate}
          goBack={goBack}
          onLevelComplete={handleLevelComplete}
        />
      )}
    </SafeAreaProvider>
  );
}
