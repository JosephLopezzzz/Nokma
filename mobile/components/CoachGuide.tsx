import React, { useMemo } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../context/ThemeContext';
import { Radius } from '../constants/theme';
import type { DashboardCoachExpression } from '../constants/coachAnimation';

const MIN_MASCOT = 72;
const MAX_MASCOT = 100;
const SCREEN_WIDTH_FACTOR = 0.23;

interface CoachGuideProps {
  message: string;
  visible: boolean;
  expression?: DashboardCoachExpression;
  greeting?: string;
  date?: string;
}

function CoachGuide({ message, visible, greeting, date, expression = 'idle' }: CoachGuideProps) {
  const { width } = useWindowDimensions();

  const mascotSize = useMemo(
    () => Math.min(Math.max(width * SCREEN_WIDTH_FACTOR, MIN_MASCOT), MAX_MASCOT),
    [width],
  );

  const { colors, isDark } = useTheme();
  if (!visible) return null;
  return (
    <View style={[styles.container, { backgroundColor: isDark ? colors.bgElevated : '#F6DCC3' }]}>
      <View style={styles.copy}>
        {date && <Text style={[styles.date, { color: colors.textSecondary }]}>{date}</Text>}
        {greeting && <Text style={[styles.greeting, { color: colors.textPrimary }]}>{greeting}</Text>}
        <Text style={[styles.message, { color: colors.textPrimary }]}>{message}</Text>
      </View>
      <View style={[styles.mascotFrame, { width: mascotSize, height: mascotSize }]}>
        {/* Preserve the antialiased contour at the dashboard's small size. */}
        <Image
          source={COACH_DASHBOARD_ASSETS[expression]}
          style={{ width: mascotSize, height: mascotSize }}
          contentFit="contain"
          allowDownscaling={false}
          priority="low"
          cachePolicy="memory-disk"
        />
      </View>
    </View>
  );
}

const COACH_DASHBOARD_ASSETS: Record<DashboardCoachExpression, number> = {
  idle: require('../assets/mascot/idle-dashboard.webp'),
  flex: require('../assets/mascot/flex-dashboard.webp'),
  worry: require('../assets/mascot/worry-dashboard.webp'),
  sleep: require('../assets/mascot/sleep-dashboard.webp'),
};

export default React.memo(CoachGuide);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8, padding: 16, borderRadius: Radius.lg,
  },
  copy: { flex: 1, minWidth: 0, gap: 6 },
  date: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  greeting: { fontSize: 23, fontWeight: '800' },
  message: { fontSize: 14, lineHeight: 20 },
  mascotFrame: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
