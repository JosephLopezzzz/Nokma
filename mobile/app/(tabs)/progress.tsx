import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, RefreshControl, Pressable, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { ThemeColors, FontSize, FontWeight, Spacing, Radius } from '../../constants/theme';
import { LineChart, BarChart } from 'react-native-chart-kit';
import { mealsApi } from '../../services/api';
import { useMeals } from '../../context/MealContext';
import { useLanguage } from '../../context/LanguageContext';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import MealSection from '../../components/MealSection';
import AnimatedPressable from '../../components/AnimatedPressable';
import { useStreak } from '../../hooks/useStreak';
import {
  getLevelGradient, getLevelEmoji,
  STREAK_MILESTONES, getNextMilestone,
} from '../../services/streakService';
import type { StreakDayEntry, StreakInfo } from '../../types';

const screenWidth = Dimensions.get('window').width;

type Timeframe = 7 | 14 | 30;

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();
  const { meals, totals, targets, deleteMeal } = useMeals();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<'diary' | 'charts'>('diary');
  const { streakInfo, isLoading: streakLoading } = useStreak(totals.calories, targets, totals);

  const { view } = useLocalSearchParams<{ view?: string }>();
  useEffect(() => {
    if (view === 'charts') {
      setActiveTab('charts');
      router.setParams({ view: undefined });
    }
  }, [view]);

  const [timeframe, setTimeframe] = useState<Timeframe>(7);
  const [loading, setLoading] = useState(true);
  const [historyData, setHistoryData] = useState<{
    date: string;
    dayLabel: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }[]>([]);

  const targetCalories = targets?.calories_target || 2000;

  // Arrange the existing 90-day streak data into Sunday-first contribution columns.
  const calendarWeeks = useMemo<(StreakDayEntry | null)[][]>(() => {
    if (!streakInfo.calendarData.length) return [];

    const firstDate = new Date(`${streakInfo.calendarData[0].date}T00:00:00`);
    const cells: (StreakDayEntry | null)[] = Array(firstDate.getDay()).fill(null);
    cells.push(...streakInfo.calendarData);
    while (cells.length % 7 !== 0) cells.push(null);

    const weeks: (StreakDayEntry | null)[][] = [];
    for (let index = 0; index < cells.length; index += 7) {
      weeks.push(cells.slice(index, index + 7));
    }
    return weeks;
  }, [streakInfo.calendarData]);

  const loadHistory = useCallback(async (days: Timeframe) => {
    setLoading(true);
    try {
      const res = await mealsApi.history(days);
      setHistoryData(res.data || []);
    } catch (e) {
      console.error('Failed to load history:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory(timeframe);
  }, [timeframe, loadHistory]);

  const statsSummary = useMemo(() => {
    if (!historyData.length) {
      return {
        avgCalories: 0,
        adherenceRate: 0,
        peakCalories: 0,
        avgProtein: 0,
        avgCarbs: 0,
        avgFat: 0,
        proteinPct: 0,
        carbsPct: 0,
        fatPct: 0,
      };
    }

    const totalCals = historyData.reduce((acc, curr) => acc + curr.calories, 0);
    const avgCalories = Math.round(totalCals / historyData.length);

    // Adherence means falling in the "Perfect" range (Target - 300 to Target + 200)
    const metGoalCount = historyData.filter(d => d.calories > 0 && d.calories <= targetCalories + 200 && d.calories >= targetCalories - 300).length;
    const adherenceRate = Math.round((metGoalCount / historyData.length) * 100);

    const peakCalories = Math.max(...historyData.map(d => d.calories), 0);

    const totalP = historyData.reduce((acc, curr) => acc + curr.protein, 0);
    const totalC = historyData.reduce((acc, curr) => acc + curr.carbs, 0);
    const totalF = historyData.reduce((acc, curr) => acc + curr.fat, 0);
    const count = historyData.length;

    const avgProtein = Math.round(totalP / count);
    const avgCarbs = Math.round(totalC / count);
    const avgFat = Math.round(totalF / count);

    const pCals = avgProtein * 4;
    const cCals = avgCarbs * 4;
    const fCals = avgFat * 9;
    const macroSum = pCals + cCals + fCals || 1;

    const proteinPct = Math.round((pCals / macroSum) * 100);
    const carbsPct = Math.round((cCals / macroSum) * 100);
    const fatPct = Math.round((fCals / macroSum) * 100);

    return {
      avgCalories,
      adherenceRate,
      peakCalories,
      avgProtein,
      avgCarbs,
      avgFat,
      proteinPct,
      carbsPct,
      fatPct,
    };
  }, [historyData, targetCalories]);

  const chartConfig = {
    backgroundGradientFrom: colors.bgCard,
    backgroundGradientFromOpacity: 0,
    backgroundGradientTo: colors.bgCard,
    backgroundGradientToOpacity: 0,
    color: (opacity = 1) => colors.primary + Math.round(opacity * 255).toString(16).padStart(2, '0'), // use primary color for fill
    labelColor: (opacity = 1) => `rgba(${isDark ? '148, 163, 184' : '100, 116, 139'}, ${opacity})`,
    strokeWidth: 3,
    barPercentage: 1.2,
    useShadowColorFromDataset: false,
    decimalPlaces: 0,
    propsForDots: {
      r: '5',
      strokeWidth: '2',
      stroke: colors.bgCard,
    },
    propsForBackgroundLines: {
      strokeWidth: 0,
    },
    fillShadowGradientFrom: colors.primary,
    fillShadowGradientFromOpacity: 0.2,
    fillShadowGradientTo: colors.primary,
    fillShadowGradientToOpacity: 0,
  };

  const calorieData = useMemo(() => {
    if (!historyData.length) {
      return {
        labels: ['--'],
        datasets: [{ data: [0], color: (opacity = 1) => colors.calories, strokeWidth: 2 }],
      };
    }

    // Step labels for clarity based on timeframe
    const labels = historyData.map((d, index) => {
      if (timeframe === 7) return d.dayLabel;
      if (timeframe === 14) return index % 2 === 0 ? d.date.substring(5) : '';
      return index % 5 === 0 ? d.date.substring(5) : '';
    });

    const data = historyData.map((d) => d.calories);

    return {
      labels,
      datasets: [
        {
          data,
          color: (opacity = 1) => colors.primary,
          strokeWidth: 3,
        },
      ],
    };
  }, [historyData, timeframe, colors.primary, colors.calories]);

  const macroData = useMemo(() => {
    return {
      labels: ['Protein', 'Carbs', 'Fat'],
      datasets: [
        {
          data: [statsSummary.avgProtein, statsSummary.avgCarbs, statsSummary.avgFat],
          colors: [
            (opacity = 1) => colors.protein,
            (opacity = 1) => colors.carbs,
            (opacity = 1) => colors.fat,
          ],
        },
      ],
    };
  }, [statsSummary, colors.protein, colors.carbs, colors.fat]);

  return (
    <View style={styles.root}>
      {/* impeccable:contract 1 
      THESIS: A dashboard that treats habit consistency as a premium game rather than a spreadsheet, while keeping macro data scannable and undeniable.
      OWN-WORLD: Drenched streak card leveraging heavy brand colors, native segmented controls, and minimalist editorial charts.
      STORY: The user sees their immediate streak rewarded beautifully, then scans their adherence objectively.
      FIRST VIEWPORT: Segmented control top, deeply saturated streak hero card taking up the first fold.
      FORM: Dashboard
      FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
      */}
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + Spacing.md }]}>
        {/* Navigation Tabs (Diary vs Charts) */}
        <View style={styles.segmentedControl}>
          <AnimatedPressable
            style={[styles.segmentBtn, activeTab === 'diary' && styles.segmentBtnActive]}
            onPress={() => setActiveTab('diary')}
            scaleTo={0.97}
            hapticStyle="selection"
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === 'diary' }}
          >
            <Ionicons
              name={activeTab === 'diary' ? 'restaurant' : 'restaurant-outline'}
              size={16}
              color={activeTab === 'diary' ? colors.primary : colors.textSecondary}
            />
            <Text style={[styles.segmentText, activeTab === 'diary' && styles.segmentTextActive]}>
              {t('dash.todaysMeals') || 'Diary'}
            </Text>
          </AnimatedPressable>

          <AnimatedPressable
            style={[styles.segmentBtn, activeTab === 'charts' && styles.segmentBtnActive]}
            onPress={() => setActiveTab('charts')}
            scaleTo={0.97}
            hapticStyle="selection"
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === 'charts' }}
          >
            <Ionicons
              name={activeTab === 'charts' ? 'stats-chart' : 'stats-chart-outline'}
              size={16}
              color={activeTab === 'charts' ? colors.primary : colors.textSecondary}
            />
            <Text style={[styles.segmentText, activeTab === 'charts' && styles.segmentTextActive]}>
              Charts
            </Text>
          </AnimatedPressable>
        </View>

        {activeTab === 'charts' && (
          <View style={[styles.headerTop, { marginTop: Spacing.md }]}>
            <Text style={styles.title}>Progress & Analytics</Text>
            <View style={styles.timeframeChips}>
              {([7, 14, 30] as Timeframe[]).map((tf) => {
                const active = timeframe === tf;
                return (
                  <Pressable
                    key={tf}
                    style={({pressed}) => [styles.chip, active && styles.chipActive, pressed && {opacity: 0.8}]}
                    onPress={() => setTimeframe(tf)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{tf}D</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {activeTab === 'diary' ? (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { padding: Spacing.lg }]}
          showsVerticalScrollIndicator={false}
        >
          {meals.length === 0 ? (
            <View style={styles.emptyMeals}>
              <ExpoImage
                source={require('../../assets/mascot/idle.gif')}
                style={styles.emptyMascot}
                contentFit="contain"
                priority="low"
              />
              <Text style={styles.emptyTitle}>
                {t('progress.firstMeal')}
              </Text>
              <Text style={styles.emptySubText}>{t('dash.emptyMeals')}</Text>
              <AnimatedPressable
                style={styles.emptyCta}
                onPress={() => router.push('/(tabs)/log')}
                scaleTo={0.95}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={18}
                  color={colors.textInverse}
                />
                <Text style={styles.emptyCtaText}>{t('dash.logAMeal')}</Text>
              </AnimatedPressable>
            </View>
          ) : (
            <View style={styles.diaryList}>
              <AnimatedPressable
                onPress={() => router.push('/(tabs)/log')}
                style={styles.addMealBtn}
                scaleTo={0.95}
              >
                <Ionicons name="add" size={16} color={colors.primary} />
                <Text style={styles.addMealText}>{t('dash.add')}</Text>
              </AnimatedPressable>
              
              {meals.map((meal) => (
                <MealSection key={meal.id} meal={meal} onDelete={deleteMeal} />
              ))}
            </View>
          )}
        </ScrollView>
      ) : (

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => loadHistory(timeframe)}
            tintColor={colors.primary}
          />
        }
      >
        {/* ── Streak Hero Card ─────────────────────────────────────────────── */}
        <StreakHeroCard
          streakInfo={streakInfo}
          calendarWeeks={calendarWeeks}
          colors={colors}
          styles={styles}
        />

        {historyData.some(day => day.calories || day.protein || day.carbs || day.fat) ? (
          <>
            {/* KPI Grid */}
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <View style={styles.kpiHeader}>
                  <Ionicons name="flame-outline" size={18} color={colors.calories} />
                  <Text style={styles.kpiLabel}>Avg Calories</Text>
                </View>
                <Text style={styles.kpiValue}>{statsSummary.avgCalories}</Text>
                <Text style={styles.kpiSub}>kcal / day</Text>
              </View>

              <View style={styles.kpiCard}>
                <View style={styles.kpiHeader}>
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.success || '#10b981'} />
                  <Text style={styles.kpiLabel}>Goal Adherence</Text>
                </View>
                <Text style={styles.kpiValue}>{statsSummary.adherenceRate}%</Text>
                <Text style={styles.kpiSub}>Target: {targetCalories} kcal</Text>
              </View>

              <View style={styles.kpiCard}>
                <View style={styles.kpiHeader}>
                  <Ionicons name="trending-up-outline" size={18} color={colors.warning || '#f59e0b'} />
                  <Text style={styles.kpiLabel}>Peak Intake</Text>
                </View>
                <Text style={styles.kpiValue}>{statsSummary.peakCalories}</Text>
                <Text style={styles.kpiSub}>highest day kcal</Text>
              </View>

              <View style={styles.kpiCard}>
                <View style={styles.kpiHeader}>
                  <Ionicons name="pie-chart-outline" size={18} color={colors.protein} />
                  <Text style={styles.kpiLabel}>Macro Split</Text>
                </View>
                <Text style={styles.kpiValue}>{statsSummary.proteinPct}% P</Text>
                <Text style={styles.kpiSub}>{statsSummary.carbsPct}% C · {statsSummary.fatPct}% F</Text>
              </View>
            </View>

            {/* Calorie Trend Chart */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.cardTitle}>Calorie Intake Trend</Text>
                  <Text style={styles.cardSubtitle}>Past {timeframe} days daily calories</Text>
                </View>
                <View style={styles.targetBadge}>
                  <Text style={styles.targetBadgeText}>Target {targetCalories} kcal</Text>
                </View>
              </View>
              <LineChart
                data={calorieData}
                width={screenWidth - 48}
                height={220}
                chartConfig={chartConfig}
                bezier
                style={styles.chart}
                withInnerLines={false}
                withOuterLines={false}
              />
            </View>

            {/* Average Macro Breakdown Chart */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.cardTitle}>Average Macro Distribution</Text>
                  <Text style={styles.cardSubtitle}>Daily average grams for past {timeframe} days</Text>
                </View>
              </View>

              <BarChart
                data={macroData}
                width={screenWidth - 48}
                height={220}
                yAxisLabel=""
                yAxisSuffix="g"
                chartConfig={chartConfig}
                style={styles.chart}
                withInnerLines={false}
                withCustomBarColorFromData
                flatColor
              />

              {/* Macro Breakdown Pills */}
              <View style={styles.macroPillsRow}>
                <View style={[styles.macroPill, { borderColor: `${colors.protein}40` }]}>
                  <View style={[styles.dot, { backgroundColor: colors.protein }]} />
                  <Text style={styles.macroPillLabel}>Protein:</Text>
                  <Text style={styles.macroPillVal}>{statsSummary.avgProtein}g ({statsSummary.proteinPct}%)</Text>
                </View>
                <View style={[styles.macroPill, { borderColor: `${colors.carbs}40` }]}>
                  <View style={[styles.dot, { backgroundColor: colors.carbs }]} />
                  <Text style={styles.macroPillLabel}>Carbs:</Text>
                  <Text style={styles.macroPillVal}>{statsSummary.avgCarbs}g ({statsSummary.carbsPct}%)</Text>
                </View>
                <View style={[styles.macroPill, { borderColor: `${colors.fat}40` }]}>
                  <View style={[styles.dot, { backgroundColor: colors.fat }]} />
                  <Text style={styles.macroPillLabel}>Fat:</Text>
                  <Text style={styles.macroPillVal}>{statsSummary.avgFat}g ({statsSummary.fatPct}%)</Text>
                </View>
              </View>
            </View>
          </>
        ) : !loading && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('progress.trendsTitle')}</Text>
            <Text style={styles.cardSubtitle}>{t('progress.trendsEmpty')}</Text>
            <AnimatedPressable style={styles.emptyCta} onPress={() => router.push('/(tabs)/log')}>
              <Text style={styles.emptyCtaText}>{t('dash.logAMeal')}</Text>
            </AnimatedPressable>
          </View>
        )}
      </ScrollView>
      )}
    </View>
  );
}

// ─── StreakHeroCard ───────────────────────────────────────────────────────────

const DAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const DAY_QUALITY_LABELS = ['No meal', 'Logged', 'Close to goal', 'On target'] as const;

function StreakHeroCard({
  streakInfo,
  calendarWeeks,
  colors,
  styles,
}: {
  streakInfo: StreakInfo;
  calendarWeeks: (StreakDayEntry | null)[][];
  colors: ThemeColors;
  styles: any;
}) {
  const [from, to] = getLevelGradient(streakInfo.currentLevel);
  const flameEmoji = getLevelEmoji(streakInfo.currentLevel);

  // Pulse animation for flame
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.15, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,    duration: 1000, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const todayEntry = streakInfo.calendarData.find((entry) => entry.date === todayStr);
  const todayStatus = todayEntry && todayEntry.quality > 0
    ? DAY_QUALITY_LABELS[todayEntry.quality]
    : 'No meal yet';
  const monthLabels = useMemo(() => {
    let previousMonth = '';
    return calendarWeeks.map((week) => {
      const firstEntry = week.find((entry): entry is StreakDayEntry => entry !== null);
      if (!firstEntry) return '';
      const firstOfMonth = week.find((entry) =>
        entry !== null && new Date(`${entry.date}T00:00:00`).getDate() === 1,
      );
      const labelDate = firstOfMonth ?? firstEntry;
      const date = new Date(`${labelDate.date}T00:00:00`);
      const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
      if (monthKey === previousMonth) return '';
      previousMonth = monthKey;
      return date.toLocaleDateString('en-PH', { month: 'short' });
    });
  }, [calendarWeeks]);
  const heatmapColumnGap = 4;
  const heatmapDotSize = Math.max(
    10,
    Math.min(
      13,
      Math.floor(
        (screenWidth - Spacing.md * 4 - 24 - heatmapColumnGap * Math.max(calendarWeeks.length - 1, 0)) /
          Math.max(calendarWeeks.length, 1),
      ),
    ),
  );

  const nextMilestone = getNextMilestone(streakInfo.currentStreak);
  const prevMilestone = STREAK_MILESTONES.slice().reverse().find(m => m.days <= streakInfo.currentStreak);

  // Milestone progress bar
  const milestoneFrom = prevMilestone?.days ?? 0;
  const milestoneTo   = nextMilestone?.days ?? (milestoneFrom + 1);
  const milestonePct  = Math.min(
    (streakInfo.currentStreak - milestoneFrom) / Math.max(milestoneTo - milestoneFrom, 1),
    1,
  );

  const levelSubtitle: Record<string, string> = {
    Spark:   streakInfo.currentStreak > 0 ? 'You\'ve started! Keep the spark alive ✨' : 'Log your first meal to start!',
    Glow:    'You\'re warming up! Keep going 🔥',
    Blaze:   'A full week streak — blazing! 🔥',
    Ignite:  'Two weeks strong — you\'re on fire!',
    Inferno: 'Unstoppable! You\'re an Inferno! 🔥',
  };

  return (
    <View style={styles.streakCard}>
      {/* Hero gradient banner */}
      <View style={[styles.streakHero, { backgroundColor: from }]}>
        <View style={[styles.streakHeroOverlay, { backgroundColor: to }]} />
        <View style={styles.streakHeroContent}>
          <View style={styles.streakLevelBadge}>
            <Text style={styles.streakLevelBadgeText}>{streakInfo.levelName.toUpperCase()}</Text>
          </View>
          <Animated.Text style={[styles.streakHeroFlame, { transform: [{ scale: pulse }] }]}>
            {flameEmoji}
          </Animated.Text>
          <Text style={styles.streakHeroCount}>{streakInfo.currentStreak}</Text>
          <Text style={styles.streakHeroDayLabel}>day streak!</Text>
          <Text style={styles.streakHeroSubtitle}>{levelSubtitle[streakInfo.levelName]}</Text>
        </View>
      </View>

      {/* 90-day contribution heatmap */}
      <View style={styles.streakCalSection}>
        <View style={styles.streakCalNav}>
          <Text style={styles.streakCalMonth}>Last 90 days</Text>
        </View>

        {calendarWeeks.length > 0 ? (
          <View style={styles.streakHeatmap}>
            <View style={[styles.streakHeatmapRow, { gap: heatmapColumnGap }]}>
              <View style={styles.streakHeatmapWeekdaySpacer} />
              <View style={[styles.streakHeatmapDots, { gap: heatmapColumnGap }]}>
                {monthLabels.map((month, index) => (
                  <View key={index} style={{ width: heatmapDotSize, overflow: 'visible' }}>
                    {month ? (
                      <Text numberOfLines={1} style={[styles.streakHeatmapMonthLabel, { width: 36 }]}>
                        {month}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            </View>

            {DAY_HEADERS.map((day, dayIndex) => (
              <View key={`${day}-${dayIndex}`} style={[styles.streakHeatmapRow, { gap: heatmapColumnGap }]}>
                <Text style={styles.streakHeatmapWeekdayLabel}>{day}</Text>
                <View style={[styles.streakHeatmapDots, { gap: heatmapColumnGap }]}>
                  {calendarWeeks.map((week, weekIndex) => {
                    const entry = week[dayIndex];
                    if (!entry) {
                      return (
                        <View
                          key={`empty-${weekIndex}-${dayIndex}`}
                          style={[styles.streakHeatmapCell, { width: heatmapDotSize, height: heatmapDotSize, borderRadius: heatmapDotSize / 2, backgroundColor: 'transparent', borderColor: 'transparent' }]}
                        />
                      );
                    }

                    const isToday = entry.date === todayStr;
                    const isFuture = entry.date > todayStr;
                    const fillColor = entry.quality === 3
                      ? colors.primary
                      : entry.quality === 2
                        ? colors.calories
                        : entry.quality === 1
                          ? colors.protein
                          : colors.bgElevated;
                    const date = new Date(`${entry.date}T00:00:00`);
                    const dateLabel = date.toLocaleDateString('en-PH', {
                      weekday: 'long', month: 'long', day: 'numeric',
                    });
                    const statusLabel = isToday && entry.quality === 0
                      ? 'No meal logged yet'
                      : DAY_QUALITY_LABELS[entry.quality];

                    return (
                      <View
                        key={entry.date}
                        accessible
                        accessibilityRole="image"
                        accessibilityLabel={`${dateLabel}: ${statusLabel}`}
                        style={[
                          styles.streakHeatmapCell,
                          {
                            width: heatmapDotSize,
                            height: heatmapDotSize,
                            borderRadius: heatmapDotSize / 2,
                            backgroundColor: fillColor,
                            borderColor: isToday ? colors.accent : colors.borderLight,
                            borderWidth: isToday ? 2 : entry.quality === 0 ? 1 : 0,
                            opacity: isFuture ? 0.4 : 1,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.streakHeatmapEmpty}>Meal activity will appear here.</Text>
        )}

        <View style={styles.streakTodaySummary}>
          <Ionicons name="calendar-outline" size={16} color={colors.primary} />
          <Text style={styles.streakTodaySummaryText}>Today · {todayStatus}</Text>
        </View>

        {/* Quality legend */}
        <View style={styles.streakLegendRow}>
          {[
            { color: colors.bgElevated, label: 'No meal', border: true },
            { color: colors.protein, label: 'Logged' },
            { color: colors.calories, label: 'Close' },
            { color: colors.primary, label: 'On target' },
          ].map(item => (
            <View key={item.label} style={styles.streakLegendItem}>
              <View style={[
                styles.streakLegendDot,
                { backgroundColor: item.color },
                item.border && { borderWidth: 1, borderColor: colors.border },
              ]} />
              <Text style={styles.streakLegendLabel}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* Stats row */}
        <View style={styles.streakStatsRow}>
          <View style={styles.streakStatItem}>
            <Text style={styles.streakStatLabel}>Streak started</Text>
            <Text style={styles.streakStatValue}>
              {streakInfo.streakStartDate
                ? new Date(streakInfo.streakStartDate + 'T00:00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
                : '—'}
            </Text>
          </View>
          <View style={styles.streakStatDivider} />
          <View style={styles.streakStatItem}>
            <Text style={styles.streakStatLabel}>Best streak</Text>
            <Text style={styles.streakStatValue}>{streakInfo.longestStreak} days</Text>
          </View>
        </View>

        {/* Milestone progress */}
        {nextMilestone && (
          <View style={styles.streakMilestoneBox}>
            <View style={styles.streakMilestoneHeader}>
              <Ionicons name={nextMilestone.icon as any} size={16} color="#E8A254" />
              <Text style={styles.streakMilestoneTitle}>Next: {nextMilestone.label}</Text>
              <Text style={styles.streakMilestoneDay}>
                Day {streakInfo.currentStreak} of {nextMilestone.days}
              </Text>
            </View>
            <View style={styles.streakMilestoneTrack}>
              <View style={[
                styles.streakMilestoneFill,
                { width: `${Math.round(milestonePct * 100)}%` },
              ]} />
            </View>
          </View>
        )}

      </View>
    </View>
  );
}

const getStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    backgroundColor: colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: colors.bgElevated,
    borderRadius: Radius.full,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: Radius.full,
    gap: 6,
  },
  segmentBtnActive: {
    backgroundColor: colors.bgCard,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentText: {
    fontSize: FontSize.sm,
    color: colors.textSecondary,
    fontWeight: FontWeight.semibold,
  },
  segmentTextActive: {
    color: colors.primary,
    fontWeight: FontWeight.bold,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  timeframeChips: {
    flexDirection: 'row',
    gap: Spacing.xs,
    backgroundColor: colors.bgElevated,
    padding: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  chipActive: {
    backgroundColor: colors.primary,
  },
  chipText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.textInverse || '#ffffff',
    fontWeight: FontWeight.bold,
  },
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: 110,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kpiCard: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: colors.bgCard,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  kpiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  kpiLabel: {
    fontSize: FontSize.xs,
    color: colors.textMuted,
    fontWeight: FontWeight.medium,
  },
  kpiValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  kpiSub: {
    fontSize: FontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  cardTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  cardSubtitle: {
    fontSize: FontSize.xs,
    color: colors.textMuted,
    marginBottom: Spacing.xs,
  },
  targetBadge: {
    backgroundColor: `${colors.primary}15`,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  targetBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: colors.primary,
  },
  chart: {
    marginVertical: 8,
    borderRadius: 16,
    alignSelf: 'center',
  },
  macroPillsRow: {
    flexDirection: 'column',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  macroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: Spacing.xs,
  },
  macroPillLabel: {
    fontSize: FontSize.xs,
    color: colors.textMuted,
    fontWeight: FontWeight.medium,
    marginRight: 4,
  },
  macroPillVal: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },

  // ── StreakHeroCard ────────────────────────────────────────────────────────
  streakCard: {
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 0,
    backgroundColor: colors.bgCard,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  streakHero: {
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl || 40,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  streakHeroOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '50%',
    opacity: 0.5,
    borderTopLeftRadius: 80,
    borderTopRightRadius: 80,
  },
  streakHeroContent: {
    alignItems: 'center',
    gap: 4,
  },
  streakLevelBadge: {
    backgroundColor: 'rgba(255,255,255,0.28)',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginBottom: Spacing.xs,
  },
  streakLevelBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.extrabold,
    color: '#fff',
    letterSpacing: 1.5,
  },
  streakHeroFlame: {
    fontSize: 56,
    lineHeight: 70,
  },
  streakHeroCount: {
    fontSize: 52,
    fontWeight: FontWeight.extrabold,
    color: '#fff',
    lineHeight: 60,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  streakHeroDayLabel: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: '#ffffff',
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.15)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  streakHeroSubtitle: {
    fontSize: FontSize.sm,
    color: '#ffffff',
    marginTop: 6,
    textAlign: 'center',
    fontWeight: FontWeight.medium,
    textShadowColor: 'rgba(0,0,0,0.15)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  // Contribution heatmap
  streakCalSection: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  streakCalNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  streakCalMonth: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  streakHeatmap: {
    alignSelf: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  streakHeatmapRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  streakHeatmapWeekdaySpacer: {
    width: 20,
  },
  streakHeatmapWeekdayLabel: {
    width: 20,
    fontSize: FontSize.xs,
    lineHeight: 14,
    color: colors.textMuted,
    fontWeight: FontWeight.medium,
  },
  streakHeatmapDots: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  streakHeatmapMonthLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    lineHeight: 14,
    color: colors.textSecondary,
  },
  streakHeatmapCell: {
    borderWidth: 1,
  },
  streakHeatmapEmpty: {
    fontSize: FontSize.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },
  streakTodaySummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: colors.bgElevated,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  streakTodaySummaryText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: colors.textPrimary,
  },
  // Stats row
  streakStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgElevated,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginTop: Spacing.xs,
  },
  streakStatItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  streakStatDivider: {
    width: 1,
    height: 32,
    backgroundColor: colors.border,
  },
  streakStatLabel: {
    fontSize: FontSize.xs,
    color: colors.textMuted,
    fontWeight: FontWeight.medium,
  },
  streakStatValue: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  // Milestone
  streakMilestoneBox: {
    backgroundColor: colors.bgElevated,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  streakMilestoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  streakMilestoneTitle: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: colors.textPrimary,
  },
  streakMilestoneDay: {
    fontSize: FontSize.xs,
    color: colors.textMuted,
  },
  streakMilestoneTrack: {
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  streakMilestoneFill: {
    height: '100%',
    borderRadius: Radius.full,
    backgroundColor: '#E8A254',
  },
  // Legend
  streakLegendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
    flexWrap: 'wrap',
  },
  streakLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  streakLegendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  streakLegendLabel: {
    fontSize: FontSize.xs,
    color: colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  emptyMeals: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: Spacing.xl,
    backgroundColor: colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    marginTop: Spacing.xl,
  },
  emptyMascot: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  emptySubText: {
    fontSize: FontSize.sm,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
    lineHeight: 20,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: Radius.full,
    marginTop: 4,
  },
  emptyCtaText: {
    fontSize: FontSize.sm,
    color: colors.textInverse,
    fontWeight: FontWeight.semibold,
  },
  diaryList: {
    gap: Spacing.md,
    paddingBottom: 40,
  },
  addMealBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: colors.primaryGlow,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: colors.primary,
    marginBottom: Spacing.sm,
  },
  addMealText: {
    fontSize: FontSize.sm,
    color: colors.primary,
    fontWeight: FontWeight.semibold,
  },
});
