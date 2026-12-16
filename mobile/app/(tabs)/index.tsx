import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  RefreshControl, Animated
} from 'react-native';
import WeeklyActivityCard from '../../components/WeeklyActivityCard';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useMeals } from '../../context/MealContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import CoachGuide from '../../components/CoachGuide';
import DashboardTutorial, {
  isTutorialComplete,
} from '../../components/DashboardTutorial';
import { useCoachMessage } from '../../hooks/useCoachMessage';
import { useStreak } from '../../hooks/useStreak';
import { FontSize, FontWeight, Spacing, Radius, ThemeColors } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import AnimatedPressable from '../../components/AnimatedPressable';

const CONFIRMATION_DURATION = 3000;

// IMPORTANT: Create animated component ONCE at module scope — not inside render
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function CalorieRing({
  consumed,
  target,
  size = 200,
}: {
  consumed: number;
  target: number;
  size?: number;
}) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const pct = target > 0 ? Math.min(consumed / target, 1) : 0;
  const animVal = useRef(new Animated.Value(pct)).current;

  useEffect(() => {
    Animated.timing(animVal, {
      toValue: pct,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [pct]);

  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const cx = size / 2;
  const cy = size / 2;

  const strokeDashoffset = animVal.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="transparent"
          stroke={colors.bgElevated}
          strokeWidth={strokeWidth}
        />
        <AnimatedCircle
          cx={cx}
          cy={cy}
          r={radius}
          fill="transparent"
          stroke={colors.calories}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${cx}, ${cy}`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <View style={styles.ringCalsRow}>
          <Text style={styles.ringCals}>{Math.round(consumed).toLocaleString()}</Text>
          <Text style={styles.ringTarget}> / {Math.round(target).toLocaleString()}</Text>
        </View>
        <Text style={styles.ringLabel}>kcal</Text>
        <Text style={styles.ringPct}>{Math.round((target > 0 ? consumed / target : 0) * 100)}%</Text>
      </View>
    </View>
  );
}


export default function DashboardScreen() {
  const { user, dailySteps } = useAuth();
  const { lang, t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const { meals, totals, targets, isLoading, loadToday } = useMeals();
  const { streakInfo } = useStreak(totals.calories, targets);
  const [showTutorial, setShowTutorial] = useState(false);
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);
  const prevMealCount = useRef(meals.length);

  const fabRef = useRef<View>(null);
  const trackerRef = useRef<View>(null);
  const coachRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollContentRef = useRef<View>(null);

  const coach = useCoachMessage(
    user?.full_name,
    meals,
    totals,
    targets,
    lang,
    streakInfo.currentStreak,
  );

  const coachCardAnim = useRef(new Animated.Value(0)).current;

  // Entrance animation
  useEffect(() => {
    Animated.spring(coachCardAnim, {
      toValue: 1,
      friction: 7,
      tension: 70,
      useNativeDriver: true,
    }).start();
  }, []);

  // Confirmation on meal save. The timer is cleared on unmount (and before a
  // replacement is scheduled) so a fast second log can't leave a stale setState.
  useEffect(() => {
    const grew = meals.length > prevMealCount.current && prevMealCount.current > 0;
    prevMealCount.current = meals.length;
    if (!grew) return;

    setConfirmationMsg(t('dash.logged'));
    const timer = setTimeout(() => setConfirmationMsg(null), CONFIRMATION_DURATION);
    return () => clearTimeout(timer);
  }, [meals.length, t]);

  // Refresh data every time the dashboard tab gains focus
  useFocusEffect(
    useCallback(() => {
      loadToday();
    }, [loadToday])
  );

  // Tutorial check
  useEffect(() => {
    (async () => {
      const done = await isTutorialComplete();
      if (!done) {
        setShowTutorial(true);
      }
    })();
  }, []);

  const displayMessage = coach.expression === 'idle'
    ? confirmationMsg ?? coach.message
    : coach.message;

  const caloriesTarget = targets?.calories_target ?? 2000;
  const proteinTarget = targets?.protein_target ?? 150;
  const carbsTarget = targets?.carbs_target ?? 200;
  const fatTarget = targets?.fat_target ?? 65;

  // Date string for inside the chat bubble
  const today = new Date().toLocaleDateString(lang === 'filipino' ? 'fil-PH' : 'en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  // First name only for the bubble greeting
  const firstName = user?.full_name?.split(' ')[0] ?? 'there';

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => loadToday()}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View ref={scrollContentRef} style={{ flex: 1 }}>
          {/* Header */}
          <View style={[styles.headerWrapper, { paddingTop: insets.top + Spacing.lg }]}>
            <View style={styles.header}>
              <Text style={styles.nokmaTitle}>NOKMA</Text>
              <AnimatedPressable style={styles.coachLink} accessibilityRole="button" onPress={() => router.push('/chat-modal')}>
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.textSecondary} />
                <Text style={styles.coachLinkText}>{t('dash.askCoach')}</Text>
              </AnimatedPressable>
            </View>

            <View ref={coachRef}>
              <Animated.View
                style={{
                  opacity: coachCardAnim,
                  transform: [
                    {
                      translateY: coachCardAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-20, 0],
                      }),
                    },
                  ],
                }}
              >
                <CoachGuide
                  message={displayMessage}
                  visible
                  expression={coach.expression}
                  greeting={`${coach.greeting.replace(/,.*$/, '')}, ${firstName}!`}
                  date={today}
                />
              </Animated.View>
            </View>
          </View>

          <View style={styles.contentCard}>
            {/* Hero Section */}
            <View ref={trackerRef} style={styles.ringCard}>
              <View style={styles.topDashboardRow}>
                <CalorieRing consumed={totals.calories} target={caloriesTarget} size={150} />
                <View style={styles.quickActionsCol}>
                  <View ref={fabRef}>
                    <AnimatedPressable style={[styles.quickActionBtn, styles.primaryActionBtn]} onPress={() => router.push('/(tabs)/log')} scaleTo={0.95}>
                      <Ionicons name="add" size={20} color="#FFFFFF" />
                      <Text style={[styles.quickActionText, { color: '#FFFFFF' }]}>{t('dash.logAMeal')}</Text>
                    </AnimatedPressable>
                  </View>
                  <AnimatedPressable style={styles.quickActionBtn} onPress={() => router.push('/(tabs)/search')} scaleTo={0.95}>
                    <Ionicons name="search" size={20} color={colors.textPrimary} />
                    <Text style={styles.quickActionText}>{t('search.title')}</Text>
                  </AnimatedPressable>
                </View>
              </View>
              {/* Slim macro trio bars */}
              <View style={styles.macroTrio}>
                <View style={styles.slimMacroRow}>
                  <View style={[styles.slimTrack, { backgroundColor: colors.bgElevated }]}>
                    <View
                      style={[
                        styles.slimFill,
                        {
                          width: `${Math.min((totals.protein / Math.max(proteinTarget, 1)) * 100, 100)}%`,
                          backgroundColor: colors.protein,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.slimLabel}>
                    {t('macro.protein')}{' '}
                    <Text style={styles.slimVal}>
                      {Math.round(totals.protein)}/{proteinTarget}g
                    </Text>
                  </Text>
                </View>
                <View style={styles.slimMacroRow}>
                  <View style={[styles.slimTrack, { backgroundColor: colors.bgElevated }]}>
                    <View
                      style={[
                        styles.slimFill,
                        {
                          width: `${Math.min((totals.carbs / Math.max(carbsTarget, 1)) * 100, 100)}%`,
                          backgroundColor: colors.carbs,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.slimLabel}>
                    {t('macro.carbs')}{' '}
                    <Text style={styles.slimVal}>
                      {Math.round(totals.carbs)}/{carbsTarget}g
                    </Text>
                  </Text>
                </View>
                <View style={styles.slimMacroRow}>
                  <View style={[styles.slimTrack, { backgroundColor: colors.bgElevated }]}>
                    <View
                      style={[
                        styles.slimFill,
                        {
                          width: `${Math.min((totals.fat / Math.max(fatTarget, 1)) * 100, 100)}%`,
                          backgroundColor: colors.fat,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.slimLabel}>
                    {t('macro.fat')}{' '}
                    <Text style={styles.slimVal}>
                      {Math.round(totals.fat)}/{fatTarget}g
                    </Text>
                  </Text>
                </View>
              </View>
            </View>

            {/* Steps KPI */}
            {dailySteps > 0 && (
              <View style={styles.stepsCard}>
                <Ionicons name="footsteps" size={20} color={colors.primary} />
                <Text style={styles.stepsText}>
                  {dailySteps.toLocaleString()}{' '}
                  <Text style={styles.stepsLabel}>{t('dash.steps') || 'Steps'}</Text>
                </Text>
              </View>
            )}

            <WeeklyActivityCard entries={streakInfo.weekHeatmap} />
          </View>
        </View>
      </ScrollView>

      <DashboardTutorial
        visible={showTutorial}
        onComplete={() => setShowTutorial(false)}
        targetRefs={{ fabRef, trackerRef, coachRef, scrollContentRef }}
        scrollViewRef={scrollRef}
        userName={user?.full_name}
      />
    </View>
  );
}

const getStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  coachLink: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44,
    paddingHorizontal: 14, backgroundColor: colors.bgCard,
    borderColor: colors.border, borderWidth: 1, borderRadius: Radius.full,
  },
  coachLinkText: { fontSize: FontSize.sm, color: colors.textPrimary, fontWeight: '600' },
  scrollContent: {
    flexGrow: 1,
  },
  headerWrapper: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  contentCard: {
    flex: 1, paddingHorizontal: Spacing.md, paddingBottom: 112, gap: Spacing.md,
  },
  nokmaTitle: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.extrabold,
    color: colors.textPrimary,
    letterSpacing: 2,
  },
  ringCard: {
    backgroundColor: colors.bgCard, borderWidth: 1, borderColor: colors.border, borderRadius: Radius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    gap: Spacing.md,
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCalsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  ringCals: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.extrabold,
    color: colors.textPrimary,
  },
  ringTarget: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: colors.textMuted,
  },
  ringLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  ringPct: {
    fontSize: FontSize.xs,
    color: colors.calories,
    fontWeight: FontWeight.semibold,
    marginTop: 2,
  },
  topDashboardRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  quickActionsCol: {
    flex: 1,
    gap: Spacing.sm,
  },
  quickActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
    backgroundColor: colors.bgElevated,
    paddingVertical: 16,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  primaryActionBtn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
  },
  quickActionText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: FontSize.sm,
    color: colors.textPrimary,
    fontWeight: FontWeight.bold,
  },
  stepsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(232,162,84,0.1)',
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: 'rgba(232,162,84,0.3)',
    marginBottom: Spacing.md,
    gap: 8,
  },
  stepsText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  stepsLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: colors.textSecondary,
  },

  macroTrio: {
    alignSelf: 'stretch', borderTopWidth: 1, borderTopColor: colors.borderLight,
    paddingTop: Spacing.md, gap: 8,
  },
  slimMacroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  slimTrack: {
    height: 4,
    flex: 1,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  slimFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  slimLabel: {
    fontSize: FontSize.xs,
    color: colors.textSecondary,
    fontWeight: FontWeight.medium,
    width: 90,
    textAlign: 'right',
  },
  slimVal: {
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
});
