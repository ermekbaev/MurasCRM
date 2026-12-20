// Раскладка главной (20.12): где какой виджет стоит, какого размера и что убрано.
// Сетка 12 колонок, строка 20px, зазор 16px: высота виджета = h * 36 - 16.

export interface GridPos {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DashboardLayout {
  /** Позиции в сетке на широком экране */
  items: GridPos[];
  /** Порядок на узком экране, где всё идёт одним столбцом */
  order: string[];
  hidden: string[];
}

type WidgetDef = GridPos & { minW: number; minH: number };

export const WIDGET_DEFS: WidgetDef[] = [
  { i: "stat-active", x: 0, y: 0, w: 3, h: 3, minW: 2, minH: 3 },
  { i: "stat-revenue", x: 3, y: 0, w: 3, h: 3, minW: 2, minH: 3 },
  { i: "stat-done", x: 6, y: 0, w: 3, h: 3, minW: 2, minH: 3 },
  { i: "stat-unassigned", x: 9, y: 0, w: 3, h: 3, minW: 2, minH: 3 },
  { i: "revenue-chart", x: 0, y: 3, w: 12, h: 8, minW: 4, minH: 6 },
  { i: "recent-orders", x: 0, y: 11, w: 8, h: 16, minW: 4, minH: 6 },
  { i: "top-clients", x: 8, y: 11, w: 4, h: 11, minW: 3, minH: 5 },
  { i: "operators", x: 8, y: 22, w: 4, h: 7, minW: 3, minH: 4 },
  { i: "equipment", x: 8, y: 29, w: 4, h: 10, minW: 3, minH: 5 },
  { i: "low-stock", x: 8, y: 39, w: 4, h: 5, minW: 3, minH: 4 },
];

export const defaultLayout = (): DashboardLayout => ({
  items: WIDGET_DEFS.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })),
  order: WIDGET_DEFS.map((d) => d.i),
  hidden: [],
});

/** Сохранённое поверх стандартного: новые виджеты появляются сами, исчезнувшие отбрасываются. */
export function mergeLayout(saved: unknown): DashboardLayout {
  const base = defaultLayout();
  const s = saved as Partial<DashboardLayout> | null;
  if (!s || !Array.isArray(s.items)) return base;
  const known = new Set(base.order);
  const order = (s.order ?? []).filter((id) => known.has(id));
  return {
    items: base.items.map((d) => s.items!.find((p) => p.i === d.i) ?? d),
    order: [...order, ...base.order.filter((id) => !order.includes(id))],
    hidden: (s.hidden ?? []).filter((id) => known.has(id)),
  };
}
