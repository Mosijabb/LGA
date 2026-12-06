export interface ColumnDef<T> {
  accessorKey: keyof T | string;
  header: string;
  cell?: (value: unknown, row: T) => React.ReactNode;
  enableSorting?: boolean;
  enableFiltering?: boolean;
  filterOptions?: { value: string; label: string }[];
  width?: string;
  minWidth?: string;
  maxWidth?: string;
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  totalCount: number;
  pageSize: number;
  pageIndex: number;
  sortBy?: { key: string; direction: "asc" | "desc" } | null;
  filters?: Record<string, string | string[]>;
  loading?: boolean;
  emptyMessage?: string;
  rowKey: keyof T | ((row: T) => string);
  onPageChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onSortChange: (sortBy: { key: string; direction: "asc" | "desc" } | null) => void;
  onFilterChange: (filters: Record<string, string | string[]>) => void;
  onRowClick?: (row: T) => void;
  onSelectionChange?: (selectedIds: string[]) => void;
  selectedIds?: string[];
  selectable?: boolean;
  showColumnVisibility?: boolean;
  className?: string;
}