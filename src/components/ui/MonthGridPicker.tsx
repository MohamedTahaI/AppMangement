import { useState } from 'react';
import { MaterialIcons } from '@/components/ui/Icon';
import { Pressable, StyleSheet, View } from '@/rn';

import { AppText } from './AppText';
import { Card } from './Card';
import { getMonthLabel } from './MonthPicker';
import { theme } from './theme';

const MONTH_NAMES = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

export interface MonthGridPickerProps {
  /** 'single' keeps at most one month selected; 'multi' allows several. */
  mode: 'single' | 'multi';
  /** Selected months, as 'YYYY-MM'. Empty by default — this component never pre-selects one. */
  value: string[];
  onChange: (months: string[]) => void;
  minYear?: number;
  maxYear?: number;
}

function monthNameOnly(month: string): string {
  const index = Number(month.slice(5, 7)) - 1;
  return MONTH_NAMES[index] ?? month;
}

export function MonthGridPicker({ mode, value, onChange, minYear = 2026, maxYear = 2035 }: MonthGridPickerProps) {
  const [year, setYear] = useState(() => {
    const fromValue = value[0] ? Number(value[0].slice(0, 4)) : NaN;
    return Number.isInteger(fromValue) && fromValue >= minYear && fromValue <= maxYear ? fromValue : minYear;
  });

  const changeYear = (delta: number) => {
    const nextYear = year + delta;
    if (nextYear < minYear || nextYear > maxYear) return;
    setYear(nextYear);
  };

  const toggleMonth = (month: string) => {
    const checked = value.includes(month);
    if (mode === 'single') {
      onChange(checked ? [] : [month]);
      return;
    }
    onChange(checked ? value.filter((item) => item !== month) : [...value, month]);
  };

  const summary = value.length === 0
    ? 'لم يتم اختيار شهر بعد'
    : [...value].sort().map((month) => getMonthLabel(month)).join('، ');

  return (
    <View style={styles.container}>
      <Card style={styles.yearCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="السنة السابقة"
          accessibilityState={{ disabled: year <= minYear }}
          disabled={year <= minYear}
          onPress={() => changeYear(-1)}
          style={[styles.yearArrow, year <= minYear && styles.yearArrowDisabled]}>
          <MaterialIcons name="chevron-right" size={theme.sizes.iconLarge} color={year <= minYear ? theme.colors.muted : theme.colors.primary} />
        </Pressable>
        <AppText style={styles.yearText}>{year}</AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="السنة التالية"
          accessibilityState={{ disabled: year >= maxYear }}
          disabled={year >= maxYear}
          onPress={() => changeYear(1)}
          style={[styles.yearArrow, year >= maxYear && styles.yearArrowDisabled]}>
          <MaterialIcons name="chevron-left" size={theme.sizes.iconLarge} color={year >= maxYear ? theme.colors.muted : theme.colors.primary} />
        </Pressable>
      </Card>
      <View className="month-picker-grid" style={styles.grid}>
        {Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`).map((month) => {
          const checked = value.includes(month);
          return (
            <Pressable
              key={month}
              className="month-picker-cell"
              accessibilityRole={mode === 'multi' ? 'checkbox' : 'radio'}
              accessibilityState={{ checked }}
              onPress={() => toggleMonth(month)}
              style={styles.cellPressable}>
              <View style={[styles.cell, checked && styles.cellSelected]}>
                <AppText style={styles.cellName} numberOfLines={1}>{monthNameOnly(month)}</AppText>
                {checked ? (
                  <View style={styles.cellCheck}>
                    <MaterialIcons name="check-circle" size={theme.sizes.iconSmall} color={theme.colors.primary} />
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <AppText style={styles.summary}>{summary}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: theme.spacingScale.xs, minWidth: 0 },
  yearCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  yearArrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radii.pill },
  yearArrowDisabled: { opacity: 0.5 },
  yearText: { color: theme.colors.text, fontSize: theme.typography.section, fontFamily: theme.typography.extraBold },
  grid: { display: 'grid', minWidth: 0 },
  cellPressable: { minWidth: 0, width: '100%' },
  cell: {
    position: 'relative',
    width: '100%',
    height: 56,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingInline: 10,
    borderRadius: theme.radii.sm,
    borderWidth: theme.borderWidths.strong,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  cellSelected: { borderColor: theme.colors.primary },
  cellName: { color: theme.colors.text, fontSize: theme.typography.small, fontFamily: theme.typography.bold, textAlign: 'center' },
  cellCheck: { position: 'absolute', top: 4, insetInlineEnd: 4 },
  summary: { color: theme.colors.secondaryText, fontSize: theme.typography.small, fontFamily: theme.typography.medium, textAlign: 'auto' },
});
