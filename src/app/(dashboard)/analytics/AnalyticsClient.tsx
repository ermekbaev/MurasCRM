"use client";

import { useState, useEffect } from "react";
import { formatCurrency } from "@/lib/utils";
import { plural } from "@/lib/money";
import { ORDER_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/constants";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  ShoppingCart,
  DollarSign,
  BarChart3,
  FileDown,
  FileText,
  Wallet,
  ArrowDownCircle,
  Calendar,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import DashboardGrid, {
  type Widget,
} from "@/components/dashboard/DashboardGrid";

const COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
];

const PERIODS = [
  { value: "week", label: "Неделя" },
  { value: "month", label: "Месяц" },
  { value: "quarter", label: "Квартал" },
  { value: "year", label: "Год" },
  { value: "custom", label: "Период" },
];

interface AnalyticsData {
  summary: {
    revenue: number;
    prevRevenue: number;
    revGrowth: number | null;
    ordersCount: number;
    prevOrdersCount: number;
    avgCheck: number;
    materialCosts: number;
    operatorWages: number;
    productionCost: number;
    /** Аренда, закупки, реклама — то, что записано в разделе «Деньги». */
    otherExpenses: number;
    totalExpenses: number;
    profit: number;
    prevProfit: number;
    profitGrowth: number | null;
  };
  ordersByStatus: { status: string; count: number }[];
  ordersByType: { type: string; count: number; revenue: number }[];
  ordersByPriority: { priority: string; count: number }[];
  topServices: { name: string; count: number; revenue: number }[];
  monthlyRevenue: { month: string; amount: number }[];
  operatorLoad: { name: string; role: string; tasks: number }[];
  equipmentLoad: { name: string; type: string; orders: number }[];
  operatorEarnings: { name: string; earnings: number; qty: number }[];
  details?: {
    orders: {
      number: string;
      date: string;
      client: string;
      type: string;
      status: string;
      priority: string;
      amount: number;
      paymentStatus: string;
      itemsCount: number;
    }[];
    items: {
      orderNumber: string;
      date: string;
      name: string;
      equipment: string;
      qty: number;
      unit: string;
      price: number;
      total: number;
    }[];
    byEquipment: {
      name: string;
      type: string;
      itemsCount: number;
      qty: number;
      revenue: number;
    }[];
  };
}

export default function AnalyticsClient({
  savedLayout,
  localOnly,
}: {
  savedLayout: unknown;
  localOnly: boolean;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const gridColor = isDark ? "#334155" : "#f0f0f0";
  const tickColor = isDark ? "#94a3b8" : "#6b7280";
  const tooltipStyle = isDark
    ? {
        background: "#1e293b",
        border: "1px solid #334155",
        color: "#f1f5f9",
        fontSize: 12,
        borderRadius: 8,
      }
    : { border: "1px solid #e5e7eb", fontSize: 12, borderRadius: 8 };

  const [period, setPeriod] = useState("month");
  const todayStr = new Date().toISOString().slice(0, 10);
  const firstOfMonthStr = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  )
    .toISOString()
    .slice(0, 10);
  const [dateFrom, setDateFrom] = useState(firstOfMonthStr);
  const [dateTo, setDateTo] = useState(todayStr);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (period === "custom" && (!dateFrom || !dateTo)) return;
    setLoading(true);
    const url =
      period === "custom"
        ? `/api/analytics?period=custom&from=${dateFrom}&to=${dateTo}`
        : `/api/analytics?period=${period}`;
    fetch(url)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [period, dateFrom, dateTo]);

  async function handleExportExcel() {
    if (!data) return;
    setExporting(true);
    try {
      const { utils, writeFile } = await import("xlsx");

      const MONEY = '#,##0" ₽"';
      const QTY = "#,##0.00";
      const PCT = '0.0"%"';

      // Build a sheet from rows, set column widths and per-column number formats.
      function makeSheet(
        rows: (string | number)[][],
        cols: { width: number; fmt?: string }[],
      ) {
        const ws = utils.aoa_to_sheet(rows);
        ws["!cols"] = cols.map((c) => ({ wch: c.width }));
        const ref = ws["!ref"];
        if (ref) {
          const range = utils.decode_range(ref);
          for (let C = range.s.c; C <= range.e.c; C++) {
            const fmt = cols[C]?.fmt;
            if (!fmt) continue;
            for (let R = range.s.r + 1; R <= range.e.r; R++) {
              const cell = ws[utils.encode_cell({ r: R, c: C })];
              if (cell && cell.t === "n") cell.z = fmt;
            }
          }
        }
        return ws;
      }

      const periodLabel =
        period === "custom"
          ? `${dateFrom} – ${dateTo}`
          : PERIODS.find((p) => p.value === period)?.label || period;

      // Fetch detailed per-order / per-equipment breakdown for export
      const detailUrl =
        period === "custom"
          ? `/api/analytics?period=custom&from=${dateFrom}&to=${dateTo}&detailed=1`
          : `/api/analytics?period=${period}&detailed=1`;
      const detailed: AnalyticsData = await fetch(detailUrl).then((r) =>
        r.json(),
      );
      const details = detailed.details;

      const wb = utils.book_new();

      // Sheet 1: Summary (no header row, so format the value column explicitly)
      const s = data.summary;
      const summaryRows: [string, number | string][] = [
        ["Период", periodLabel],
        ["Оборот (выручка)", s.revenue],
        ["Расходы (всего)", s.totalExpenses],
        ["  в т.ч. материалы", s.materialCosts],
        ["  в т.ч. себестоимость", s.productionCost],
        ["  в т.ч. ЗП операторов", s.operatorWages],
        ["  в т.ч. прочие (аренда, закупки, реклама)", s.otherExpenses],
        ["Прибыль", s.profit],
        ["Заказов", s.ordersCount],
        ["Средний чек", Math.round(s.avgCheck)],
        ["Выручка (пред. период)", s.prevRevenue],
        ["Рост выручки %", s.revGrowth ?? "—"],
        ["Прибыль (пред. период)", s.prevProfit],
        ["Рост прибыли %", s.profitGrowth ?? "—"],
      ];
      const summarySheet = utils.aoa_to_sheet(summaryRows);
      summarySheet["!cols"] = [{ wch: 26 }, { wch: 18 }];
      const moneyRows = [1, 2, 3, 4, 5, 6, 8, 9, 11]; // value-column rows holding currency
      const pctRows = [10, 12];
      for (const r of moneyRows) {
        const cell = summarySheet[utils.encode_cell({ r, c: 1 })];
        if (cell && cell.t === "n") cell.z = MONEY;
      }
      for (const r of pctRows) {
        const cell = summarySheet[utils.encode_cell({ r, c: 1 })];
        if (cell && cell.t === "n") cell.z = PCT;
      }
      utils.book_append_sheet(wb, summarySheet, "Сводка");

      // Sheet 2: Monthly revenue
      utils.book_append_sheet(
        wb,
        makeSheet(
          [
            ["Месяц", "Выручка"],
            ...data.monthlyRevenue.map((r) => [r.month, r.amount]),
          ],
          [{ width: 12 }, { width: 18, fmt: MONEY }],
        ),
        "По месяцам",
      );

      // Sheet 3: By equipment / type
      utils.book_append_sheet(
        wb,
        makeSheet(
          [
            ["Оборудование / тип", "Заказов", "Выручка"],
            ...data.ordersByType.map((r) => [r.type, r.count, r.revenue]),
          ],
          [{ width: 28 }, { width: 12 }, { width: 18, fmt: MONEY }],
        ),
        "По оборудованию",
      );

      // Sheet 4: Top services
      utils.book_append_sheet(
        wb,
        makeSheet(
          [
            ["Услуга", "Заказов", "Выручка"],
            ...data.topServices.map((s) => [s.name, s.count, s.revenue]),
          ],
          [{ width: 36 }, { width: 12 }, { width: 18, fmt: MONEY }],
        ),
        "Топ услуг",
      );

      // Sheet 5: Operator earnings
      if (data.operatorEarnings?.length) {
        utils.book_append_sheet(
          wb,
          makeSheet(
            [
              ["Оператор", "Кол-во (ед.)", "Начислено ЗП"],
              ...data.operatorEarnings.map((o) => [
                o.name,
                Number(o.qty.toFixed(2)),
                Math.round(o.earnings),
              ]),
            ],
            [{ width: 28 }, { width: 14, fmt: QTY }, { width: 18, fmt: MONEY }],
          ),
          "ЗП операторов",
        );
      }

      // Detailed sheets
      if (details) {
        // Per equipment: how much was produced + revenue
        utils.book_append_sheet(
          wb,
          makeSheet(
            [
              ["Оборудование", "Тип", "Позиций", "Кол-во (ед.)", "Выручка"],
              ...details.byEquipment.map((e) => [
                e.name,
                e.type,
                e.itemsCount,
                Number(e.qty.toFixed(2)),
                Math.round(e.revenue),
              ]),
            ],
            [
              { width: 28 },
              { width: 16 },
              { width: 10 },
              { width: 14, fmt: QTY },
              { width: 18, fmt: MONEY },
            ],
          ),
          "Станки — детально",
        );

        // Per order
        utils.book_append_sheet(
          wb,
          makeSheet(
            [
              [
                "№ заказа",
                "Дата",
                "Клиент",
                "Тип",
                "Статус",
                "Приоритет",
                "Оплата",
                "Позиций",
                "Сумма",
              ],
              ...details.orders.map((o) => [
                o.number,
                o.date,
                o.client,
                o.type,
                o.status,
                o.priority,
                o.paymentStatus,
                o.itemsCount,
                o.amount,
              ]),
            ],
            [
              { width: 14 },
              { width: 12 },
              { width: 26 },
              { width: 16 },
              { width: 12 },
              { width: 14 },
              { width: 12 },
              { width: 10 },
              { width: 16, fmt: MONEY },
            ],
          ),
          "Заказы — детально",
        );

        // Per order item
        utils.book_append_sheet(
          wb,
          makeSheet(
            [
              [
                "№ заказа",
                "Дата",
                "Позиция",
                "Оборудование",
                "Кол-во",
                "Ед.",
                "Цена",
                "Сумма",
              ],
              ...details.items.map((i) => [
                i.orderNumber,
                i.date,
                i.name,
                i.equipment,
                i.qty,
                i.unit,
                i.price,
                i.total,
              ]),
            ],
            [
              { width: 14 },
              { width: 12 },
              { width: 32 },
              { width: 24 },
              { width: 12, fmt: QTY },
              { width: 8 },
              { width: 14, fmt: MONEY },
              { width: 16, fmt: MONEY },
            ],
          ),
          "Позиции — детально",
        );
      }

      const safeLabel = periodLabel.replace(/[\\/:*?"<>|]/g, "-");
      const dateStr = new Date()
        .toLocaleDateString("ru-RU")
        .replace(/[\\/:*?"<>|]/g, ".");
      writeFile(wb, `Аналитика_${safeLabel}_${dateStr}.xlsx`);
    } finally {
      setExporting(false);
    }
  }

  async function handleExportPDF() {
    if (!data) return;
    setExportingPdf(true);
    try {
      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");
      const periodLabel =
        period === "custom"
          ? `${dateFrom} – ${dateTo}`
          : PERIODS.find((p) => p.value === period)?.label || period;
      const doc = new jsPDF();

      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text("Аналитика", 14, 18);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(
        `Период: ${periodLabel} | Дата: ${new Date().toLocaleDateString("ru-RU")}`,
        14,
        26,
      );

      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Сводка", 14, 38);
      autoTable(doc, {
        startY: 42,
        head: [["Показатель", "Значение"]],
        body: [
          [
            "Оборот (выручка)",
            `${data.summary.revenue.toLocaleString("ru-RU")} ₽`,
          ],
          [
            "Расходы (всего)",
            `${data.summary.totalExpenses.toLocaleString("ru-RU")} ₽`,
          ],
          [
            "  в т.ч. материалы",
            `${data.summary.materialCosts.toLocaleString("ru-RU")} ₽`,
          ],
          [
            "  в т.ч. себестоимость",
            `${data.summary.productionCost.toLocaleString("ru-RU")} ₽`,
          ],
          [
            "  в т.ч. ЗП операторов",
            `${data.summary.operatorWages.toLocaleString("ru-RU")} ₽`,
          ],
          [
            "  в т.ч. прочие",
            `${data.summary.otherExpenses.toLocaleString("ru-RU")} ₽`,
          ],
          ["Прибыль", `${data.summary.profit.toLocaleString("ru-RU")} ₽`],
          [
            "Выручка (пред. период)",
            `${data.summary.prevRevenue.toLocaleString("ru-RU")} ₽`,
          ],
          ["Заказов", String(data.summary.ordersCount)],
          [
            "Средний чек",
            `${data.summary.avgCheck.toLocaleString("ru-RU", { maximumFractionDigits: 0 })} ₽`,
          ],
          [
            "Рост выручки",
            data.summary.revGrowth !== null
              ? `${data.summary.revGrowth.toFixed(1)}%`
              : "—",
          ],
          [
            "Рост прибыли",
            data.summary.profitGrowth !== null
              ? `${data.summary.profitGrowth.toFixed(1)}%`
              : "—",
          ],
        ],
        styles: { fontSize: 9 },
        headStyles: { fillColor: [99, 102, 241] },
      });

      const y1 =
        (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          ?.finalY ?? 0 + 8;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("Топ-5 услуг", 14, y1);
      autoTable(doc, {
        startY: y1 + 4,
        head: [["Услуга", "Заказов", "Выручка"]],
        body: data.topServices.map((s) => [
          s.name,
          String(s.count),
          `${s.revenue.toLocaleString("ru-RU")} руб.`,
        ]),
        styles: { fontSize: 9 },
        headStyles: { fillColor: [99, 102, 241] },
      });

      const y2 =
        (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          ?.finalY ?? 0 + 8;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("Выручка по типам работ", 14, y2);
      autoTable(doc, {
        startY: y2 + 4,
        head: [["Тип", "Заказов", "Выручка"]],
        body: data.ordersByType.map((t) => [
          t.type,
          String(t.count),
          `${t.revenue.toLocaleString("ru-RU")} руб.`,
        ]),
        styles: { fontSize: 9 },
        headStyles: { fillColor: [99, 102, 241] },
      });

      if (data.operatorLoad?.length) {
        const y3 =
          (doc as unknown as { lastAutoTable: { finalY: number } })
            .lastAutoTable?.finalY ?? 0 + 8;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text("Загруженность сотрудников", 14, y3);
        autoTable(doc, {
          startY: y3 + 4,
          head: [["Сотрудник", "Задач"]],
          body: data.operatorLoad.map((o) => [o.name, String(o.tasks)]),
          styles: { fontSize: 9 },
          headStyles: { fillColor: [99, 102, 241] },
        });
      }

      doc.save(
        `Аналитика_${periodLabel}_${new Date().toLocaleDateString("ru-RU")}.pdf`,
      );
    } finally {
      setExportingPdf(false);
    }
  }

  if (!data) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <div className="text-fg-subtle">Загрузка данных...</div>
      </div>
    );
  }

  const { summary } = data;

  const GrowthIndicator = ({ value }: { value: number | null }) => {
    if (value === null)
      return <span className="text-fg-subtle text-xs">—</span>;
    if (value > 0)
      return (
        <span className="flex items-center gap-1 text-green-600 text-xs font-medium">
          <TrendingUp size={12} /> +{value.toFixed(1)}%
        </span>
      );
    if (value < 0)
      return (
        <span className="flex items-center gap-1 text-red-600 text-xs font-medium">
          <TrendingDown size={12} /> {value.toFixed(1)}%
        </span>
      );
    return (
      <span className="flex items-center gap-1 text-fg-subtle text-xs">
        <Minus size={12} /> 0%
      </span>
    );
  };

  const widgets: Widget[] = [];
  widgets.push({
    id: "stat-revenue",
    title: "Оборот",
    node: (
      <Card padding="md" className="@container h-full">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-fg-muted">Оборот</p>
            <p className="text-xl font-bold text-fg mt-1">
              {formatCurrency(summary.revenue)}
            </p>
            <div className="mt-1">
              <GrowthIndicator value={summary.revGrowth} />
            </div>
          </div>
          <div className="hidden @[13rem]:block p-2 bg-accent-soft rounded-lg text-accent">
            <DollarSign size={18} />
          </div>
        </div>
      </Card>
    ),
  });
  widgets.push({
    id: "stat-expenses",
    title: "Расходы",
    node: (
      <Card padding="md" className="@container h-full">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-fg-muted">Расходы</p>
            <p className="text-xl font-bold text-fg mt-1">
              {formatCurrency(summary.totalExpenses)}
            </p>
            <div className="mt-1">
              <p className="text-xs text-fg-subtle">
                Материалы: {formatCurrency(summary.materialCosts)}
              </p>
              <p className="text-xs text-fg-subtle">
                Себест.: {formatCurrency(summary.productionCost)}
              </p>
              <p className="text-xs text-fg-subtle">
                ЗП: {formatCurrency(summary.operatorWages)}
              </p>
              <p className="text-xs text-fg-subtle">
                Прочие: {formatCurrency(summary.otherExpenses)}
              </p>
            </div>
          </div>
          <div className="hidden @[13rem]:block p-2 bg-red-50 dark:bg-red-900/30 rounded-lg text-red-500 dark:text-red-400">
            <ArrowDownCircle size={18} />
          </div>
        </div>
      </Card>
    ),
  });
  widgets.push({
    id: "stat-profit",
    title: "Прибыль",
    node: (
      <Card padding="md" className="@container h-full">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-fg-muted">Прибыль</p>
            <p
              className={`text-xl font-bold mt-1 ${summary.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
            >
              {formatCurrency(summary.profit)}
            </p>
            <div className="mt-1">
              <GrowthIndicator value={summary.profitGrowth} />
            </div>
          </div>
          <div
            className={`hidden @[13rem]:block p-2 rounded-lg ${summary.profit >= 0 ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400" : "bg-red-50 dark:bg-red-900/30 text-red-500"}`}
          >
            <TrendingUp size={18} />
          </div>
        </div>
      </Card>
    ),
  });
  widgets.push({
    id: "stat-orders",
    title: "Заказов",
    node: (
      <Card padding="md" className="@container h-full">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-fg-muted">Заказов</p>
            <p className="text-xl font-bold text-fg mt-1">
              {summary.ordersCount}
            </p>
            <p className="text-xs text-fg-subtle mt-1">
              было: {summary.prevOrdersCount}
            </p>
          </div>
          <div className="hidden @[13rem]:block p-2 bg-green-50 dark:bg-green-900/30 rounded-lg text-green-600 dark:text-green-400">
            <ShoppingCart size={18} />
          </div>
        </div>
      </Card>
    ),
  });
  widgets.push({
    id: "stat-check",
    title: "Средний чек",
    node: (
      <Card padding="md" className="@container h-full">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-fg-muted">Средний чек</p>
            <p className="text-xl font-bold text-fg mt-1">
              {formatCurrency(summary.avgCheck)}
            </p>
          </div>
          <div className="hidden @[13rem]:block p-2 bg-purple-50 dark:bg-purple-900/30 rounded-lg text-purple-600 dark:text-purple-400">
            <Wallet size={18} />
          </div>
        </div>
      </Card>
    ),
  });
  widgets.push({
    id: "months",
    title: "Выручка по месяцам",
    node: (
      <Card padding="md" className="flex h-full flex-col">
        <h2 className="font-semibold text-fg mb-4">
          Выручка по месяцам (12 мес.)
        </h2>
        <div className="relative min-h-[200px] flex-1">
          <div className="absolute inset-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyRevenue}>
                <defs>
                  <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--accent)"
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--accent)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: tickColor }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: tickColor }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${(v / 1000).toFixed(0)}к`}
                />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v)), "Выручка"]}
                  contentStyle={tooltipStyle}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  fill="url(#grad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>
    ),
  });
  widgets.push({
    id: "by-equipment",
    title: "По оборудованию",
    node: (
      <Card padding="md" className="flex h-full flex-col">
        <h2 className="font-semibold text-fg mb-4">Выручка по оборудованию</h2>
        {data.ordersByType.length === 0 ? (
          <div className="h-40 flex items-center justify-center text-fg-subtle text-sm">
            Нет данных
          </div>
        ) : (
          <div
            className="relative flex-1"
            style={{ minHeight: Math.max(180, data.ordersByType.length * 28) }}
          >
            <div className="absolute inset-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.ordersByType.map((d) => ({
                    name:
                      d.type.length > 16 ? d.type.slice(0, 16) + "…" : d.type,
                    fullName: d.type,
                    revenue: d.revenue,
                    count: d.count,
                  }))}
                  layout="vertical"
                  margin={{ left: 8, right: 16 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={gridColor}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 10, fill: tickColor }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${(v / 1000).toFixed(0)}к`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    interval={0}
                    width={120}
                    tick={{ fontSize: 10, fill: tickColor }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(v, name) => [
                      name === "revenue" ? formatCurrency(Number(v)) : v,
                      name === "revenue" ? "Выручка" : "Позиций",
                    ]}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullName ?? ""
                    }
                    contentStyle={tooltipStyle}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="var(--accent)"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </Card>
    ),
  });
  widgets.push({
    id: "statuses",
    title: "По статусам",
    node: (
      <Card padding="md" className="flex h-full flex-col">
        <h2 className="font-semibold text-fg mb-4">Заявки по статусам</h2>
        {data.ordersByStatus.length === 0 ? (
          <div className="h-40 flex items-center justify-center text-fg-subtle text-sm">
            Нет данных
          </div>
        ) : (
          <div className="flex min-h-[180px] flex-1 items-center gap-4">
            <div className="relative w-1/2 self-stretch">
              <div className="absolute inset-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.ordersByStatus.map((d) => ({
                        name:
                          ORDER_STATUS_LABELS[
                            d.status as keyof typeof ORDER_STATUS_LABELS
                          ] || d.status,
                        value: d.count,
                      }))}
                      cx="50%"
                      cy="50%"
                      innerRadius="50%"
                      outerRadius="90%"
                      dataKey="value"
                    >
                      {data.ordersByStatus.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="flex-1 space-y-1.5">
              {data.ordersByStatus.map((d, idx) => (
                <div
                  key={d.status}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ background: COLORS[idx % COLORS.length] }}
                    />
                    <span className="text-fg-muted text-xs">
                      {ORDER_STATUS_LABELS[
                        d.status as keyof typeof ORDER_STATUS_LABELS
                      ] || d.status}
                    </span>
                  </span>
                  <span className="font-medium text-fg">{d.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    ),
  });
  widgets.push({
    id: "top-services",
    title: "Топ-5 услуг",
    node: (
      <Card padding="md">
        <h2 className="font-semibold text-fg mb-4">Топ-5 услуг по выручке</h2>
        {data.topServices.length === 0 ? (
          <div className="h-32 flex items-center justify-center text-fg-subtle text-sm">
            Нет данных
          </div>
        ) : (
          <div className="space-y-3">
            {data.topServices.map((s, idx) => (
              <div key={idx}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-fg-muted truncate flex-1">
                    {s.name}
                  </span>
                  <span className="font-semibold text-fg ml-2">
                    {formatCurrency(s.revenue)}
                  </span>
                </div>
                <div className="h-1.5 bg-surface-hover rounded-full overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-full"
                    style={{
                      width: `${data.topServices[0] ? (s.revenue / data.topServices[0].revenue) * 100 : 0}%`,
                      background: COLORS[idx % COLORS.length],
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    ),
  });
  widgets.push({
    id: "priorities",
    title: "По приоритетам",
    node: (
      <Card padding="md">
        <h2 className="font-semibold text-fg mb-4">Заявки по приоритетам</h2>
        {data.ordersByPriority.length === 0 ? (
          <div className="h-32 flex items-center justify-center text-fg-subtle text-sm">
            Нет данных
          </div>
        ) : (
          <div className="space-y-2">
            {data.ordersByPriority
              .sort((a, b) => {
                const order = ["VERY_URGENT", "URGENT", "NORMAL", "LOW"];
                return order.indexOf(a.priority) - order.indexOf(b.priority);
              })
              .map((d) => {
                const total = data.ordersByPriority.reduce(
                  (sum, x) => sum + x.count,
                  0,
                );
                const pct = total > 0 ? (d.count / total) * 100 : 0;
                return (
                  <div key={d.priority}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-fg-muted">
                        {PRIORITY_LABELS[
                          d.priority as keyof typeof PRIORITY_LABELS
                        ] || d.priority}
                      </span>
                      <span className="font-medium text-fg">
                        {d.count} ({pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-surface-hover rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: "var(--accent)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </Card>
    ),
  });
  if (data.equipmentLoad?.length > 0) {
    widgets.push({
      id: "equipment-load",
      title: "Загрузка оборудования",
      node: (
        <Card padding="md">
          <h2 className="font-semibold text-fg mb-4 flex items-center gap-2">
            <BarChart3 size={16} className="text-accent" />
            Загруженность оборудования (активные заявки)
          </h2>
          <div className="space-y-3">
            {data.equipmentLoad.map((eq, idx) => {
              const max = data.equipmentLoad[0]?.orders || 1;
              const pct = (eq.orders / max) * 100;
              const color =
                pct >= 80 ? "#ef4444" : pct >= 50 ? "#f59e0b" : "#10b981";
              return (
                <div key={idx}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-fg-muted font-medium">{eq.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-fg-subtle">{eq.type}</span>
                      <span className="font-semibold text-fg">
                        {eq.orders} {plural(eq.orders, ["заявка", "заявки", "заявок"])}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-surface-hover rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, background: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ),
    });
  }
  if (data.operatorLoad?.length > 0) {
    widgets.push({
      id: "operator-load",
      title: "Загрузка сотрудников",
      node: (
        <Card padding="md">
          <h2 className="font-semibold text-fg mb-4 flex items-center gap-2">
            <BarChart3 size={16} className="text-accent" />
            Загруженность сотрудников (задачи за период)
          </h2>
          <div className="space-y-3">
            {data.operatorLoad.map((op, idx) => {
              const max = data.operatorLoad[0]?.tasks || 1;
              const pct = (op.tasks / max) * 100;
              return (
                <div key={idx}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-fg-muted font-medium">{op.name}</span>
                    <span className="text-fg-muted font-semibold">
                      {op.tasks} {plural(op.tasks, ["задача", "задачи", "задач"])}
                    </span>
                  </div>
                  <div className="h-2 bg-surface-hover rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        background: COLORS[idx % COLORS.length],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ),
    });
  }
  if (data.operatorEarnings && data.operatorEarnings.length > 0) {
    widgets.push({
      id: "operator-earnings",
      title: "ЗП операторов",
      node: (
        <Card padding="md">
          <h2 className="font-semibold text-fg mb-4 flex items-center gap-2">
            <Wallet size={16} className="text-emerald-600" />
            ЗП операторов за период
          </h2>
          <div className="space-y-3">
            {data.operatorEarnings.map((op, idx) => {
              const max = data.operatorEarnings[0]?.earnings || 1;
              const pct = (op.earnings / max) * 100;
              return (
                <div key={idx}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-fg-muted font-medium">{op.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-fg-subtle">
                        {op.qty.toFixed(2)} ед.
                      </span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(op.earnings)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-surface-hover rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all bg-emerald-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ),
    });
  }

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <PageHeader
        icon={<BarChart3 size={18} className="text-accent" />}
        helpSlug="analytics"
        title="Аналитика"
        subtitle="Выручка, загрузка и структура заказов"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              onClick={handleExportExcel}
              loading={exporting}
            >
              <FileDown size={15} /> Excel
            </Button>
            <Button
              variant="outline"
              onClick={handleExportPDF}
              loading={exportingPdf}
            >
              <FileText size={15} /> PDF
            </Button>
            {period === "custom" && (
              <div className="flex items-center gap-2">
                <Calendar size={14} className="text-fg-subtle" />
                <input
                  type="date"
                  value={dateFrom}
                  max={dateTo}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-2 py-1.5 text-sm border border-line rounded-lg bg-surface text-fg-muted focus:outline-none focus:border-accent focus:ring-[3px] focus:ring-accent/20"
                />
                <span className="text-fg-subtle text-sm">—</span>
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom}
                  max={todayStr}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-2 py-1.5 text-sm border border-line rounded-lg bg-surface text-fg-muted focus:outline-none focus:border-accent focus:ring-[3px] focus:ring-accent/20"
                />
              </div>
            )}
            <div className="flex rounded-lg border border-line bg-surface p-0.5">
              {PERIODS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setPeriod(p.value)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    period === p.value
                      ? "bg-accent-soft text-accent-fg"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {p.value === "custom" && <Calendar size={13} />}
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div
        className={
          loading ? "opacity-60 transition-opacity" : "transition-opacity"
        }
      >
        <DashboardGrid
          page="analytics"
          widgets={widgets}
          saved={savedLayout}
          localOnly={localOnly}
        />
      </div>
    </div>
  );
}
