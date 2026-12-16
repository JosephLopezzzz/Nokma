import React from 'react';
import {
  View, Text, StyleSheet
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontSize, FontWeight, Spacing, Radius, ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import type { Food, Recipe, RestaurantFood } from '../types';
import AnimatedPressable from './AnimatedPressable';

type FoodCardItem =
  | { source: 'food';       data: Food }
  | { source: 'recipe';     data: Recipe }
  | { source: 'restaurant'; data: RestaurantFood };

interface FoodCardProps {
  item:      FoodCardItem;
  onPress?:  () => void;
  onAdd?:    () => void;
  compact?:  boolean;
  allergenWarning?: string;
}

export default function FoodCard({ item, onPress, onAdd, compact = false, allergenWarning }: FoodCardProps) {
  const { t } = useLanguage();
  const { colors } = useTheme();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  let name = '';
  let calories = 0;
  let protein  = 0;
  let carbs    = 0;
  let fat      = 0;
  let badge    = '';

  if (item.source === 'food') {
    const f = item.data as Food;
    name     = f.name;
    calories = f.calories_per_100g;
    protein  = f.protein_per_100g;
    carbs    = f.carbs_per_100g;
    fat      = f.fat_per_100g;
    badge    = f.is_raw ? t('card.per100gRaw') : t('card.per100g');
  } else if (item.source === 'recipe') {
    const r = item.data as any;
    name     = r.name;
    const isPortioned = !!r.macros_per_portion;
    const macros = r.macros_per_portion ?? r.macros_per_100g ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
    calories = macros.calories ?? 0;
    protein  = macros.protein ?? 0;
    carbs    = macros.carbs ?? 0;
    fat      = macros.fat ?? 0;
    badge    = isPortioned
      ? t('card.recipePortion', { country: r.country, grams: Math.round(r.macros_per_portion.portion_g) })
      : t('card.recipePer100g', { country: r.country });
  } else {
    const rf = item.data as RestaurantFood;
    name     = rf.name;
    calories = rf.calories;
    protein  = rf.protein;
    carbs    = rf.carbs;
    fat      = rf.fat;
    badge    = rf.serving_size_g > 0 ? `${rf.restaurant_name} · ${Math.round(rf.serving_size_g)} g` : rf.restaurant_name;
  }

  return (
    <AnimatedPressable onPress={onPress} style={styles.card} scaleTo={0.98}>
      <View style={styles.top}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.portion}>{badge} · {Math.round(calories)} {t('macro.kcal')}</Text>
          {!compact && <Text style={styles.macroLine}>P {Math.round(protein)} g     C {Math.round(carbs)} g     F {Math.round(fat)} g</Text>}
        </View>
        {onAdd && !compact && (
          <AnimatedPressable accessibilityRole="button" accessibilityLabel={t('search.addNamed', { name })}
            onPress={onAdd} style={styles.addBtn} scaleTo={0.95} hapticStyle="Medium">
            <Ionicons name="add" size={22} color={colors.textPrimary} />
          </AnimatedPressable>
        )}
      </View>

      {allergenWarning ? (
        <View style={styles.allergenBadge}>
          <Ionicons name="warning" size={12} color="#fff" />
          <Text style={styles.allergenBadgeText} numberOfLines={2}>{allergenWarning}</Text>
        </View>
      ) : null}

    </AnimatedPressable>
  );
}

const getStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: Spacing.sm,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  nameRow: {
    flex: 1,
    marginRight: 8,
    gap: 4,
  },
  name: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: colors.textPrimary,
  },
  portion: { fontSize: 14, color: colors.textSecondary },
  macroLine: { fontSize: 13, fontWeight: '500', color: colors.textSecondary, marginTop: 3 },
  allergenBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.error,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 8,
    maxWidth: '100%',
  },
  allergenBadgeText: {
    color: '#fff',
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    flexShrink: 1,
  },
  addBtn: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center', width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent + '35' },
});
