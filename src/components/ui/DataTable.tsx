import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { AppText } from '@/components/ui/AppText';
import { MaterialIcons } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pressable, StyleSheet, View } from '@/rn';
import { theme } from '@/theme';

export interface DataTableColumn<T> {
  key: string;
  label: string;
  width?: string;
  align?: 'start' | 'center' | 'end';
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  /** Hide this (less important) column once the table's own width drops below this, instead of scrolling horizontally. */
  hideBelow?: number;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  keyExtractor: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  pageSize?: number;
}

/**
 * Generic desktop data table: sortable column headers, pagination, hover
 * states on rows, used for every list screen (apartments, payments,
 * expenses, activity log, overdue) instead of mobile-style stacked cards.
 */
export function DataTable<T>({
  columns,
  rows,
  keyExtractor,
  onRowClick,
  emptyMessage = 'لا توجد بيانات.',
  pageSize = 25,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setContainerWidth(width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const visibleColumns = useMemo(
    () => columns.filter((column) => !column.hideBelow || containerWidth === null || containerWidth >= column.hideBelow),
    [columns, containerWidth],
  );

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const column = columns.find((item) => item.key === sortKey);
    if (!column?.sortValue) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = column.sortValue!(a);
      const bv = column.sortValue!(b);
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv), 'ar');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [rows, sortKey, sortDir, columns]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = sorted.slice(currentPage * pageSize, currentPage * pageSize + pageSize);

  const toggleSort = (column: DataTableColumn<T>) => {
    if (!column.sortValue) return;
    if (sortKey === column.key) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(column.key);
      setSortDir('asc');
    }
    setPage(0);
  };

  if (rows.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  return (
    <View style={styles.wrap}>
      <View ref={wrapRef} style={styles.tableScroll}>
        <table style={tableStyle}>
          <thead>
            <tr>
              {visibleColumns.map((column) => (
                <th
                  key={column.key}
                  style={{
                    ...thStyle,
                    width: column.width,
                    textAlign: column.align ?? 'start',
                    cursor: column.sortValue ? 'pointer' : 'default',
                  }}
                  onClick={() => toggleSort(column)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{column.label}</span>
                    {column.sortValue ? (
                      <MaterialIcons
                        name={sortKey === column.key ? (sortDir === 'asc' ? 'arrow-drop-up' : 'arrow-drop-down') : 'unfold-more'}
                        size={16}
                        color={theme.colors.secondaryText}
                      />
                    ) : null}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr
                key={keyExtractor(row)}
                style={{ cursor: onRowClick ? 'pointer' : 'default' }}
                className="data-table-row"
                onClick={() => onRowClick?.(row)}
              >
                {visibleColumns.map((column) => (
                  <td key={column.key} style={{ ...tdStyle, textAlign: column.align ?? 'start' }}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </View>
      {pageCount > 1 ? (
        <View style={styles.pagination}>
          <Pressable
            accessibilityRole="button"
            disabled={currentPage === 0}
            onPress={() => setPage(currentPage - 1)}
            style={[styles.pageButton, currentPage === 0 && styles.pageButtonDisabled]}
          >
            <AppText style={styles.pageButtonText}>السابق</AppText>
          </Pressable>
          <AppText style={styles.pageLabel}>
            صفحة {currentPage + 1} من {pageCount}
          </AppText>
          <Pressable
            accessibilityRole="button"
            disabled={currentPage >= pageCount - 1}
            onPress={() => setPage(currentPage + 1)}
            style={[styles.pageButton, currentPage >= pageCount - 1 && styles.pageButtonDisabled]}
          >
            <AppText style={styles.pageButtonText}>التالي</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const tableStyle: React.CSSProperties = {
  width: '100%',
  tableLayout: 'fixed',
  borderCollapse: 'collapse',
  fontSize: 13,
};

const thStyle: React.CSSProperties = {
  // border-box so an explicit column `width` is the column's real rendered
  // width, padding included - otherwise padding adds on top of `width` and
  // every fixed-width column overflows its own budget (e.g. 24px per column
  // here), which silently overflows the whole table out of its container.
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderBottom: `2px solid ${theme.colors.border}`,
  color: theme.colors.secondaryText,
  fontFamily: theme.typography.bold,
  fontSize: 13,
  overflow: 'hidden',
  userSelect: 'none',
};

const tdStyle: React.CSSProperties = {
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderBottom: `1px solid ${theme.colors.border}`,
  color: theme.colors.text,
  fontSize: 13,
  height: 42,
  maxWidth: 0,
  overflow: 'hidden',
};

const styles = StyleSheet.create({
  wrap: {
    minWidth: 0,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  tableScroll: { overflowX: 'hidden', minWidth: 0, width: '100%' } as never,
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacingScale.sm,
    paddingBlock: theme.spacingScale.xs,
    borderTopWidth: theme.borderWidths.hairline,
    borderTopColor: theme.colors.border,
  },
  pageButton: {
    minHeight: 32,
    paddingInline: theme.spacingScale.sm,
    borderRadius: theme.radii.sm,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageButtonDisabled: { opacity: 0.4 },
  pageButtonText: { color: theme.colors.primary, fontSize: 13, fontFamily: theme.typography.bold },
  pageLabel: { color: theme.colors.secondaryText, fontSize: 13 },
});
