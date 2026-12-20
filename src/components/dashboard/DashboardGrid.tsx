"use client";

import { useState } from "react";
import { GridLayout, useContainerWidth } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { ArrowDown, ArrowUp, Check, LayoutGrid, Plus, RotateCcw, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { WIDGET_DEFS, mergeLayout, type DashboardLayout, type LayoutPage } from "@/lib/dashboardLayout";

export interface Widget {
  id: string;
  title: string;
  node: React.ReactNode;
}

// уже этого сетку не тянуть пальцем и не разложить: идём одним столбцом
const GRID_FROM = 900;

export default function DashboardGrid({
  page,
  widgets,
  saved,
  localOnly,
}: {
  page: LayoutPage;
  widgets: Widget[];
  saved: unknown;
  /** Демо: вход один на всех, поэтому раскладка гостя живёт только в его браузере */
  localOnly: boolean;
}) {
  // localStorage читаем сразу: до замера ширины виджеты не рисуются, так что разметка с сервером не разойдётся
  const localKey = `${page}-layout`;
  const [layout, setLayout] = useState<DashboardLayout>(() => {
    if (localOnly && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(localKey);
        if (raw) return mergeLayout(page, JSON.parse(raw));
      } catch {
        /* испорченная запись: остаётся стандартная раскладка */
      }
    }
    return mergeLayout(page, saved);
  });
  const [before, setBefore] = useState<DashboardLayout | null>(null); // не null = режим настройки
  const [error, setError] = useState("");
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const edit = before !== null;

  async function persist(next: DashboardLayout) {
    setError("");
    if (localOnly) {
      localStorage.setItem(localKey, JSON.stringify(next));
      return;
    }
    const res = await fetch(`/api/dashboard/layout?page=${page}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => null);
    if (!res?.ok) setError("Не получилось сохранить раскладку, проверьте интернет и нажмите «Настроить» ещё раз.");
  }

  const byId = new Map(widgets.map((w) => [w.id, w]));
  const visible = layout.order.filter((id) => byId.has(id) && !layout.hidden.includes(id));
  const removed = layout.order.filter((id) => byId.has(id) && layout.hidden.includes(id));
  const wide = width >= GRID_FROM;

  const hide = (id: string) => setLayout((l) => ({ ...l, hidden: [...l.hidden, id] }));
  const show = (id: string) =>
    setLayout((l) => ({
      ...l,
      hidden: l.hidden.filter((h) => h !== id),
      // возвращаем в самый низ, чтобы не расталкивать то, что уже расставлено
      items: l.items.map((p) => (p.i === id ? { ...p, y: 1000 } : p)),
    }));
  const move = (id: string, step: -1 | 1) =>
    setLayout((l) => {
      const other = visible[visible.indexOf(id) + step];
      if (!other) return l;
      return { ...l, order: l.order.map((o) => (o === id ? other : o === other ? id : o)) };
    });

  const gridItems = visible.map((id) => {
    const def = WIDGET_DEFS[page].find((d) => d.i === id)!;
    const pos = layout.items.find((p) => p.i === id)!;
    // maxH: выше экрана с запасом не нужно, и случайный рывок не растянет карточку на всю страницу
    return { ...pos, minW: def.minW, minH: def.minH, maxH: 24 };
  });

  const removeButton = (id: string) => (
    <button
      type="button"
      onClick={() => hide(id)}
      aria-label={`Убрать «${byId.get(id)!.title}»`}
      className="dash-cancel flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-fg-muted shadow-card hover:text-red-500"
    >
      <X size={14} />
    </button>
  );

  return (
    <div
      ref={containerRef}
      // без этого браузер, когда мышь уходит за край окна, сам крутит страницу, а карточка растёт вслед без остановки
      onMouseDownCapture={(e) => {
        if (edit && (e.target as HTMLElement).closest(".react-grid-item")) e.preventDefault();
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        {edit ? (
          <>
            <p className="mr-auto text-xs text-fg-muted">
              {wide ? "Перетаскивайте карточки и тяните за правый нижний угол" : "Меняйте порядок стрелками"}
            </p>
            {removed.map((id) => (
              <Button key={id} variant="outline" size="sm" onClick={() => show(id)}>
                <Plus size={14} />
                {byId.get(id)!.title}
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setLayout(mergeLayout(page, null))}>
              <RotateCcw size={14} />
              Вернуть как было
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setLayout(before);
                setBefore(null);
              }}
            >
              Отмена
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setBefore(null);
                persist(layout);
              }}
            >
              <Check size={14} />
              Готово
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setBefore(layout)}>
            <LayoutGrid size={14} />
            Настроить
          </Button>
        )}
      </div>
      {error && <p className="mb-3 text-sm text-red-500">{error}</p>}

      {!mounted ? null : wide ? (
        <GridLayout
          className="dash-grid"
          width={width}
          layout={gridItems}
          gridConfig={{ cols: 12, rowHeight: 20, margin: [16, 16], containerPadding: [0, 0] }}
          dragConfig={{ enabled: edit, cancel: ".dash-cancel" }}
          resizeConfig={{ enabled: edit, handles: ["se"] }}
          onLayoutChange={(next) => {
            if (!edit) return;
            setLayout((l) => ({
              ...l,
              items: l.items.map((p) => {
                const n = next.find((q) => q.i === p.i);
                return n ? { i: p.i, x: n.x, y: n.y, w: n.w, h: n.h } : p;
              }),
              // порядок для узкого экрана повторяет расстановку: сверху вниз, слева направо
              order: [
                ...[...next].sort((a, b) => a.y - b.y || a.x - b.x).map((n) => n.i),
                ...l.order.filter((id) => !next.some((n) => n.i === id)),
              ],
            }));
          }}
        >
          {visible.map((id) => (
            <div key={id} className={cn("group", edit && "cursor-move rounded-xl ring-1 ring-accent/50")}>
              <div className={cn("dash-cell h-full", edit && "pointer-events-none select-none")}>
                {byId.get(id)!.node}
              </div>
              {edit && <div className="absolute -right-2 -top-2 z-20">{removeButton(id)}</div>}
            </div>
          ))}
        </GridLayout>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visible.map((id, n) => (
            <div key={id} className={cn("min-w-0", !id.startsWith("stat-") && "sm:col-span-2")}>
              {edit && (
                <div className="mb-1 flex items-center gap-1.5">
                  <span className="mr-auto truncate text-xs text-fg-muted">{byId.get(id)!.title}</span>
                  {([-1, 1] as const).map((step) => (
                    <button
                      key={step}
                      type="button"
                      disabled={!visible[n + step]}
                      onClick={() => move(id, step)}
                      aria-label={step < 0 ? "Выше" : "Ниже"}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-fg-muted disabled:opacity-30"
                    >
                      {step < 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                    </button>
                  ))}
                  {removeButton(id)}
                </div>
              )}
              <div className={cn("dash-column", edit && "pointer-events-none")}>{byId.get(id)!.node}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
