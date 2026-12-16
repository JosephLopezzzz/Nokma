import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { confirmedLabel, labelFields, LabelDraft } from '../services/labelReader';
import type { ProgressiveNutritionData } from '../services/nutritionScanner';

interface Props {
  initial: LabelDraft;
  photo: string;
  onRetake: () => void;
  onClose: () => void;
  onConfirm: (data: ProgressiveNutritionData) => void;
}

export default function OfflineLabelReview({ initial, photo, onRetake, onClose, onConfirm }: Props) {
  const [draft, setDraft] = useState(initial);
  const [name, setName] = useState('');
  const { colors } = useTheme();
  const { t, lang } = useLanguage();
  const insets = useSafeAreaInsets();
  const fil = lang === 'filipino';
  const result = confirmedLabel(draft, name);
  const ink = { color: colors.textPrimary };
  const surface = { backgroundColor: colors.bgCard, borderColor: colors.border };
  function input(label: string, value: string, set: (value: string) => void, numeric = true) {
    return <View key={label} style={styles.field}>
      <Text style={[styles.label, ink]}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={set} keyboardType={numeric ? 'decimal-pad' : 'default'}
        placeholder={numeric ? '—' : undefined} placeholderTextColor={colors.textMuted} style={[styles.input, surface, ink]} />
    </View>;
  }
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <View style={[styles.page, { backgroundColor: colors.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <Text accessibilityRole="header" style={[styles.title, ink]}>{t('scan.review')}</Text>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <Image source={{ uri: photo }} resizeMode="contain" style={[styles.photo, surface]} accessibilityLabel={fil ? 'Larawan ng label' : 'Photographed nutrition label'} />
        <Text style={ink}>{fil ? 'Piliin ang column sa label. Itama ang mga numero at punan ang kulang.' : 'Choose the column on your label. Check the numbers and fill in any blanks.'}</Text>
        <View style={styles.actions}>
          {(['serving', '100g'] as const).map(basis => <Pressable key={basis} accessibilityRole="radio" accessibilityState={{ checked: basis === draft.basis }}
            onPress={() => setDraft(prev => {
              if (basis === prev.basis) return prev;
              const values = prev.alternate?.[basis] ?? prev.values;
              const alternate = prev.alternate && prev.basis ? { ...prev.alternate, [prev.basis]: prev.values } : prev.alternate;
              return { ...prev, basis, values, alternate };
            })} style={[styles.button, surface, basis === draft.basis && { borderColor: colors.accent, backgroundColor: colors.accent + '42' }]}>
            <Text style={ink}>{basis === 'serving' ? (fil ? 'Bawat serving' : 'Per serving') : (fil ? 'Bawat 100 g' : 'Per 100 g')}</Text>
          </Pressable>)}
        </View>
        {input(fil ? 'Pangalan ng pagkain (opsyonal)' : 'Food name (optional)', name, setName, false)}
        {input(fil ? 'Timbang ng isang serving (g)' : 'Weight of one serving (g)', draft.grams, grams => setDraft({ ...draft, grams }))}
        {labelFields.filter(f => f.required || initial.values[f.key] !== '' || initial.alternate?.[draft.basis ?? 'serving']?.[f.key]).map(f => input(f.label + ' (' + f.unit + ')', draft.values[f.key], value =>
          setDraft(prev => ({ ...prev, values: { ...prev.values, [f.key]: value } }))))}
        {result && <Text style={[styles.label, ink]}>{Math.round(result.nutrition.calories.value! * 10) / 10} kcal · {result.serving_size.value} g / serving</Text>}
      </ScrollView>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onRetake} style={[styles.button, surface]}><Text style={ink}>{t('scan.retake')}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !result }} disabled={!result} onPress={() => result && onConfirm(result)}
          style={[styles.button, { backgroundColor: colors.primary, borderColor: colors.primary, opacity: result ? 1 : 0.45 }]}>
          <Text style={{ color: colors.textInverse, fontWeight: '700' }}>{t('scan.useValues')}</Text>
        </Pressable>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 18, gap: 12 }, title: { fontSize: 25, fontWeight: '700' },
  body: { gap: 12, paddingBottom: 20 }, photo: { width: '100%', aspectRatio: 1.5, borderRadius: 12 },
  actions: { flexDirection: 'row', gap: 8 }, button: { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  field: { gap: 4 }, label: { fontSize: 14, fontWeight: '600' }, input: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10, fontSize: 16 },
});
