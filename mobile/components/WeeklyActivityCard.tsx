import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { getLocalDateString } from '../services/api';
import type { StreakDayEntry } from '../types';

export default function WeeklyActivityCard({ entries }: { entries: StreakDayEntry[] }) {
  const { colors, isDark } = useTheme();
  const { lang, t } = useLanguage();
  const locale = lang === 'filipino' ? 'fil-PH' : 'en-PH';
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7, 12);
  const days = Array.from({ length: 7 }, (_, index) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index, 12));
  const sunday = days[6];
  const formatDate = (date: Date) => date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  const range = formatDate(monday) + '–' + (monday.getMonth() === sunday.getMonth() ? sunday.getDate() : formatDate(sunday));
  const logged = new Set(entries.filter(day => day.quality > 0).map(day => day.date));
  const todayKey = getLocalDateString(today);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('dash.openCharts')}
      onPress={() => router.push({ pathname: '/(tabs)/progress', params: { view: 'charts' } })}
      style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{t('dash.thisWeek')}</Text>
        <Text style={{ color: colors.textSecondary }}>{range}</Text>
      </View>
      <View style={styles.week}>
        {days.map(date => {
          const key = getLocalDateString(date);
          const current = key === todayKey;
          const complete = logged.has(key);
          const backgroundColor = current ? colors.primary : complete ? colors.accent : isDark ? colors.bgElevated : colors.bg;
          const color = current ? (isDark ? '#171717' : '#FFFFFF') : complete ? '#183C32' : colors.textPrimary;
          return (
            <View key={key} style={styles.column}>
              <View style={[styles.tile, { backgroundColor }]}>
                <Text maxFontSizeMultiplier={1.25} style={[styles.day, { color }]}>{date.toLocaleDateString(locale, { weekday: 'short' })}</Text>
                <Text maxFontSizeMultiplier={1.4} style={[styles.date, { color }]}>{date.getDate()}</Text>
                {complete && <Ionicons name="checkmark" size={13} color={color} />}
              </View>
              {current && <View style={[styles.indicator, { backgroundColor: colors.primary }]} />}
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontWeight: '700', fontSize: 20, flexShrink: 1 },
  week: { flexDirection: 'row', gap: 5, marginTop: 16 },
  column: { flex: 1, minWidth: 0, alignItems: 'center', paddingBottom: 10 },
  tile: { width: '100%', minHeight: 72, borderRadius: 10, alignItems: 'center', paddingTop: 8 },
  day: { fontSize: 11, fontWeight: '500' },
  date: { fontSize: 20, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] },
  indicator: { width: 15, height: 3, borderRadius: 2, position: 'absolute', bottom: 1 },
});
