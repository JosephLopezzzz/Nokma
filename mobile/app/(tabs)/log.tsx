import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMeals } from '../../context/MealContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getMealTypeLabel, getCookingMethodLabel, labelForOptionKey } from '../../constants/i18n';
import ManualEntryForm from '../../components/ManualEntryForm';
import { FontSize, FontWeight, Spacing, Radius, MEAL_TYPES, ThemeColors, getMealMeta, getMacroFg, logShadows } from '../../constants/theme';
import type { LogItem } from '../../types';
import { calculateApi } from '../../services/api';
import { resolveLogItemKeywords, findAllergenMatches } from '../../services/allergenService';
import { ProgressiveNutritionData } from '../../services/nutritionScanner';
import { isOnline, enqueueTask, processSyncQueue } from '../../services/syncService';
import AnimatedPressable from '../../components/AnimatedPressable';
import { useTheme } from '../../context/ThemeContext';
import ScannerCamera from '../../components/ScannerCamera';

export default function LogMealScreen() {
  const { logMeal } = useMeals();
  const { showToast } = useToast();
  const { lang, t } = useLanguage();
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const [mealType, setMealType] = useState<string>('breakfast');
  const [items,    setItems]    = useState<LogItem[]>([]);
  const [flagged,  setFlagged]  = useState<boolean[]>([]);
  const [preview,  setPreview]  = useState<{ calories: number; protein: number; carbs: number; fat: number } | null>(null);
  const [loading,  setLoading]  = useState(false);
  const [tab,      setTab]      = useState<'manual' | 'preview'>('manual');
  const [networkStatus, setNetworkStatus] = useState(true);
  const [showScanner, setShowScanner] = useState(false);
  const [scannedServing, setScannedServing] = useState<ProgressiveNutritionData | null>(null);
  const [servings, setServings] = useState('1');
  const amount = Number(servings.trim().replace(',', '.'));
  const validServing = Number.isFinite(amount) && amount > 0;
  const params = useLocalSearchParams();
  const activeMeal = React.useMemo(() => getMealMeta(isDark, mealType), [isDark, mealType]);

  useEffect(() => {
    if (params.openScanner === 'true') {
      setShowScanner(true);
      router.setParams({ openScanner: '' });
    }
  }, [params.openScanner]);

  // Poll for background sync
  useEffect(() => {
    const checkSync = async () => {
      const online = await isOnline();
      setNetworkStatus(online);
      
      if (online) {
        await processSyncQueue((type, parsed) => {
          if (type === 'scan_nutrition_label' && parsed) {
            const scannedItem: LogItem = {
              type: 'manual',
              food_type: parsed.food_name,
              quantity_g: parsed.serving_size_g || 100,
              manual_macros: {
                calories: parsed.calories,
                protein: parsed.protein,
                carbs: parsed.carbs,
                fat: parsed.fat,
              },
              method: 'raw',
              with_bones: false,
            };
            confirmAddItem(scannedItem);
            showToast({ type: 'success', title: 'Offline Scan Processed', subtitle: `Added ${parsed.food_name}.` });
          }
        });
      }
    };
    
    // Check immediately, then every 10 seconds
    checkSync();
    const interval = setInterval(checkSync, 10000);
    return () => clearInterval(interval);
  }, []);

  const addItem = async (item: LogItem, isFlagged = false) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const newItems = [...items, item];
    setFlagged((prev) => [...prev, isFlagged]);
    setItems(newItems);
    try {
      const { data } = await calculateApi.macros(newItems);
      setPreview({
        calories: data.total_calories,
        protein:  data.total_protein,
        carbs:    data.total_carbs,
        fat:      data.total_fat,
      });
    } catch (err) {
      console.warn('[Preview]', err);
    }
  };

  const confirmAddItem = async (item: LogItem, onAdded?: () => void) => {
    const keywords = await resolveLogItemKeywords(item);
    const matched = findAllergenMatches(user, keywords);

    if (matched.length === 0) {
      void addItem(item);
      onAdded?.();
      return;
    }

    const allergenLabels = matched.map((a) => labelForOptionKey(lang, a)).join(', ');
    Alert.alert(
      t('log.allergenTitle'),
      t('log.allergenBody', { allergens: allergenLabels }),
      [
        { text: t('common.cancel'), style: 'cancel' as const },
        {
          text: t('log.logAnyway'),
          style: 'destructive' as const,
          onPress: () => {
            void addItem(item, true);
            onAdded?.();
          },
        },
      ],
    );
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
    setFlagged((prev) => prev.filter((_, i) => i !== index));
    if (items.length <= 1) setPreview(null);
  };

  const handleSubmit = async () => {
    if (items.length === 0) {
      showToast({
        type: 'error',
        title: t('log.noItemsTitle'),
        subtitle: t('log.noItemsBody'),
      });
      return;
    }
    setLoading(true);
    try {
      await logMeal(mealType, items);
      setItems([]);
      setFlagged([]);
      setPreview(null);
    } catch (err: any) {
      console.error('[LogMeal] Submit failed:', err.response?.data ?? err.message);
      const errorMsg = err.response?.data?.error ?? err.message ?? t('log.failedBody');
      showToast({ type: 'error', title: t('log.failedTitle'), subtitle: errorMsg });
    } finally {
      setLoading(false);
    }
  };

  const handleCaptureScanner = (result: ProgressiveNutritionData) => {
    setShowScanner(false);
    setServings('1');
    setScannedServing(result);
  };

  const addScannedServing = async () => {
    if (!scannedServing || !validServing) return;
    const { nutrition, product_name, serving_size } = scannedServing;
    await confirmAddItem({
      type: 'manual',
      food_type: product_name || t('scan.scannedFood'),
      quantity_g: (serving_size.value || 100) * amount,
      manual_macros: {
        calories: (nutrition.calories?.value ?? 0) * amount,
        protein: (nutrition.protein?.value ?? 0) * amount,
        carbs: (nutrition.total_carbohydrates?.value ?? 0) * amount,
        fat: (nutrition.total_fat?.value ?? 0) * amount,
      },
      method: 'raw',
      with_bones: false,
    }, () => setScannedServing(null));
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>

      <View style={[styles.header, { paddingTop: insets.top + Spacing.md }]}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.title}>{t('log.title')}</Text>
          <View style={styles.headerRightRow}>
            {items.length > 0 && (
              <View style={[styles.countBadge, { backgroundColor: activeMeal.bg, borderColor: activeMeal.border }]}>
                <View style={[styles.countDot, { backgroundColor: activeMeal.fg }]} />
                <Text style={[styles.countBadgeText, { color: activeMeal.fg }]}>
                  {items.length}{preview ? ` · ${Math.round(preview.calories)} kcal` : ''}
                </Text>
              </View>
            )}
            {!networkStatus && (
              <Ionicons name="cloud-offline" size={24} color={colors.textMuted} />
            )}
          </View>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.mealTypeScroll}
          accessibilityRole="radiogroup"
        >
          {MEAL_TYPES.map((mt) => {
            const meta = getMealMeta(isDark, mt.key);
            const selected = mealType === mt.key;
            return (
              <AnimatedPressable
                key={mt.key}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={getMealTypeLabel(lang, mt.key)}
                style={[
                  styles.mealTypeBtn,
                  selected && {
                    backgroundColor: meta.bg,
                    borderColor: meta.border,
                    borderWidth: 1.5,
                  },
                ]}
                onPress={() => setMealType(mt.key)}
                scaleTo={0.95}
              >
                <Ionicons
                  name={(selected ? mt.iconActive : mt.icon) as any}
                  size={16}
                  color={selected ? meta.fg : colors.textSecondary}
                />
                <Text style={[
                  styles.mealTypeText,
                  selected && { color: meta.fg, fontWeight: FontWeight.bold },
                ]}>
                  {getMealTypeLabel(lang, mt.key)}
                </Text>
                {selected && (
                  <Ionicons name="checkmark-circle" size={14} color={meta.fg} />
                )}
              </AnimatedPressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {items.length > 0 && (
          <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: activeMeal.fg }]}>
            <View style={styles.cardTitleRow}>
              <View style={[styles.mealDot, { backgroundColor: activeMeal.fg }]} />
              <Text style={styles.sectionTitleNoMargin}>{t('log.itemsToLog', { count: items.length })}</Text>
            </View>
            {items.map((item, idx) => {
              const label = item.type === 'manual'
                ? `${(item as any).food_type} · ${getCookingMethodLabel(lang, (item as any).method ?? 'raw')} · ${item.quantity_g}g${(item as any).bone_weight_g && (item as any).bone_weight_g > 0 ? ` · 🦴 ${(item as any).bone_weight_g}g` : ((item as any).with_bones ? ' · 🦴' : '')}`
                : `${item.type} · ${item.quantity_g}g`;
              return (
                <View key={idx} style={[styles.pendingItem, flagged[idx] && styles.pendingItemWarn]}>
                  <View style={styles.pendingLabelRow}>
                    {flagged[idx] && <Ionicons name="warning" size={16} color={colors.error} />}
                    <Text style={styles.pendingLabel} numberOfLines={1}>{label}</Text>
                  </View>
                  <AnimatedPressable onPress={() => removeItem(idx)} hitSlop={10} scaleTo={0.8} hapticStyle="Medium">
                    <Ionicons name="close-circle" size={20} color={colors.error} />
                  </AnimatedPressable>
                </View>
              );
            })}
            {preview && (
              <View style={styles.previewRow}>
                {[
                  { key: 'calories', label: t('macro.kcal'), value: preview.calories, color: colors.calories },
                  { key: 'protein',  label: 'P', value: preview.protein, color: colors.protein },
                  { key: 'carbs',    label: 'C', value: preview.carbs,   color: colors.carbs },
                  { key: 'fat',      label: 'F', value: preview.fat,     color: colors.fat },
                ].map((m) => (
                  <View
                    key={m.label}
                    style={[styles.previewPill, { backgroundColor: `${m.color}22`, borderColor: `${m.color}55` }]}
                  >
                    <Text style={[styles.previewValue, { color: getMacroFg(isDark, m.key) }]}>
                      {Math.round(m.value)}
                    </Text>
                    <Text style={styles.previewLabel}>{m.label}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {scannedServing && (
          <View style={styles.card}>
            <Text style={styles.scanBtnSub}>{t(scannedServing.is_estimate ? 'scan.estimate' : 'scan.printed')}</Text>
            <Text style={styles.sectionTitle}>{scannedServing.product_name || t('scan.scannedFood')}</Text>
            <Text style={styles.pendingLabel}>{t('scan.servings')}</Text>
            <TextInput style={[styles.servingsField, { color: colors.textPrimary, borderColor: colors.border }]}
              accessibilityLabel={t('scan.servings')} keyboardType="decimal-pad" value={servings} onChangeText={setServings} />
            {validServing && <Text style={styles.scanBtnSub}>
              {Math.round((scannedServing.nutrition.calories?.value ?? 0) * amount)} kcal
              {scannedServing.serving_size.value ? ` · ${Math.round(scannedServing.serving_size.value * amount)} g` : ''}
            </Text>}
            <AnimatedPressable style={[styles.submitBtn, !validServing && styles.submitBtnDisabled]} disabled={!validServing} onPress={addScannedServing}>
              <Text style={styles.submitText}>{t('form.addToMeal')}</Text>
            </AnimatedPressable>
            <Pressable accessibilityRole="button" style={styles.cancelScan} onPress={() => setScannedServing(null)}>
              <Text style={styles.scanBtnSub}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
        )}
        <AnimatedPressable style={[styles.scanBtn, { backgroundColor: colors.accent + '30' }]} onPress={() => setShowScanner(true)} disabled={loading} scaleTo={0.97}>
            <Ionicons name="scan-outline" size={22} color={colors.primary} />
            <View style={styles.scanBtnTextWrap}>
              <Text style={styles.scanBtnText}>{t('scan.labelTitle')}</Text>
              <Text style={styles.scanBtnSub}>{t('scan.labelHint')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </AnimatedPressable>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t('log.manualEntry')}</Text>
          <ManualEntryForm
            onSubmit={confirmAddItem}
            accentFg={activeMeal.fg}
            accentBg={activeMeal.bg}
            accentBorder={activeMeal.border}
          />
        </View>

        <AnimatedPressable
          style={[styles.submitBtn, items.length === 0 && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={loading || items.length === 0}
          scaleTo={0.96}
          accessibilityRole="button"
          accessibilityState={{ disabled: loading || items.length === 0 }}
        >
          {loading
            ? <ActivityIndicator color={colors.textInverse} />
            : <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={20}
                  color={items.length === 0 ? colors.textMuted : colors.textInverse}
                />
                <Text style={[styles.submitText, items.length === 0 && styles.submitTextDisabled]}>
                  {t('log.submit', { mealType: getMealTypeLabel(lang, mealType), count: items.length })}
                  {preview ? ` · ${Math.round(preview.calories)} kcal` : ''}
                </Text>
              </>
          }
        </AnimatedPressable>
      </ScrollView>

      <ScannerCamera 
        visible={showScanner} 
        onClose={() => setShowScanner(false)} 
        onCapture={handleCaptureScanner} 
      />
    </KeyboardAvoidingView>
  );
}

const getStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bgCard,
    paddingBottom: Spacing.md,
  },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  countDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  countBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
  },
  mealTypeScroll: {
    flexDirection: 'row',
  },
  mealTypeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 44,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 8,
    backgroundColor: colors.bgInput,
    ...logShadows.pill,
  },
  mealTypeText: {
    fontSize: FontSize.sm,
    color: colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 110,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  servingsField: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 48, marginVertical: 8, fontSize: 16 },
  cancelScan: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.sm,
  },
  mealDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sectionTitleNoMargin: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: colors.textPrimary,
  },
  pendingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  pendingItemWarn: {
    backgroundColor: `${colors.error}10`,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderBottomWidth: 0,
    marginBottom: 4,
  },
  pendingLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    paddingRight: Spacing.md,
  },
  pendingLabel: {
    fontSize: FontSize.md,
    color: colors.textPrimary,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  previewPill: {
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
    flex: 1,
    marginHorizontal: 2,
  },
  previewValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  previewLabel: {
    fontSize: FontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: Radius.lg,
    marginTop: Spacing.md,
    backgroundColor: colors.primary,
    ...logShadows.cta(colors.primary),
  },
  submitBtnDisabled: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  submitText: {
    color: colors.textInverse,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  submitTextDisabled: {
    color: colors.textMuted,
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bgElevated,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  scanBtnTextWrap: {
    flex: 1,
    gap: 2,
  },
  scanBtnText: {
    color: colors.primary,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  scanBtnSub: {
    color: colors.textMuted,
    fontSize: FontSize.xs,
  },
});
