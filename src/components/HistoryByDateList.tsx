"use client";

import { useState } from "react";
import type { AnalyzedDetection, ScanLog } from "@/types/scan";
import { formatDateHeading } from "@/lib/detection-analyzer";
import { DetectionCard } from "@/components/DetectionCard";
import { IconCalendar, IconChevronDown } from "@/components/Icons";

export interface HistoryItem {
  key: string;
  log: ScanLog;
  isSafe: boolean;
  analysis: AnalyzedDetection;
  repeatCount: number;
}

export interface HistoryDateGroup {
  dateKey: string;
  items: HistoryItem[];
  urgentCount: number;
  checkCount: number;
}

interface HistoryByDateListProps {
  groups: HistoryDateGroup[];
  onRequestMarkSafe: (mac: string, title: string) => void;
}

export function HistoryByDateList({
  groups,
  onRequestMarkSafe,
}: HistoryByDateListProps) {
  // Default: buka tanggal riwayat terbaru saja agar halaman tetap rapi
  const [openDates, setOpenDates] = useState<Record<string, boolean>>({});
  const [onlyPriority, setOnlyPriority] = useState(false);

  if (groups.length === 0) {
    return (
      <div className="rounded-xl bg-[#11141B] border border-zinc-800 px-6 py-12 text-center">
        <div className="w-10 h-10 rounded-full bg-zinc-800/80 text-zinc-400 flex items-center justify-center mx-auto mb-3">
          <IconCalendar className="w-4 h-4" />
        </div>
        <h3 className="text-sm font-medium text-zinc-200">
          Belum ada riwayat sebelumnya
        </h3>
        <p className="text-xs text-zinc-500 mt-1">
          Hasil pemindaian dari hari-hari sebelumnya akan tersusun otomatis
          berdasarkan tanggal di sini.
        </p>
      </div>
    );
  }

  const isGroupOpen = (dateKey: string, idx: number) => {
    if (dateKey in openDates) return openDates[dateKey];
    return idx === 0;
  };

  const toggleDate = (dateKey: string, currentlyOpen: boolean) => {
    setOpenDates((prev) => ({ ...prev, [dateKey]: !currentlyOpen }));
  };

  const filteredGroups = groups
    .map((group) => ({
      ...group,
      visibleItems: onlyPriority
        ? group.items.filter(
            (i) =>
              !i.isSafe &&
              (i.analysis.risk === "urgent" || i.analysis.risk === "check"),
          )
        : group.items,
    }))
    .filter((group) => group.visibleItems.length > 0);

  return (
    <div className="space-y-3">
      {/* Minimal filter bar for history */}
      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 px-1">
        <span>{groups.length} hari tercatat</span>
        <button
          type="button"
          onClick={() => setOnlyPriority((prev) => !prev)}
          className={`px-2.5 py-1 rounded-md border text-xs transition-colors ${
            onlyPriority
              ? "bg-zinc-100 text-zinc-950 border-zinc-100 font-medium"
              : "bg-[#11141B] text-zinc-400 border-zinc-800 hover:text-zinc-200"
          }`}
        >
          {onlyPriority ? "Hanya Bahaya & Cek" : "Tampilkan semua"}
        </button>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="rounded-xl bg-[#11141B] border border-zinc-800 px-6 py-10 text-center">
          <p className="text-sm font-medium text-zinc-300">
            Tidak ada temuan Bahaya atau Cek di riwayat
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Matikan filter untuk melihat semua sinyal normal dari hari
            sebelumnya.
          </p>
        </div>
      ) : (
        filteredGroups.map((group, idx) => {
          const open = isGroupOpen(group.dateKey, idx);

          return (
            <div
              key={group.dateKey}
              className="rounded-xl bg-[#11141B] border border-zinc-800 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggleDate(group.dateKey, open)}
                className="w-full px-4 sm:px-5 py-3.5 bg-[#0D1016] hover:bg-[#131720] transition-colors flex flex-wrap items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconCalendar className="w-4 h-4 text-zinc-500 shrink-0" />
                  <span className="text-sm font-medium text-zinc-100">
                    {formatDateHeading(group.dateKey)}
                  </span>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    ({group.visibleItems.length} perangkat)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {group.urgentCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-red-500/10 text-red-400 border border-red-500/20 tabular-nums">
                      {group.urgentCount} Bahaya
                    </span>
                  )}
                  {group.checkCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20 tabular-nums">
                      {group.checkCount} Cek
                    </span>
                  )}
                  <IconChevronDown
                    className={`w-4 h-4 text-zinc-500 transition-transform ${
                      open ? "rotate-180 text-zinc-300" : ""
                    }`}
                  />
                </div>
              </button>

              {open && (
                <div className="border-t border-zinc-800/80 divide-y divide-zinc-800/80">
                  {group.visibleItems.map(
                    ({ key, log, isSafe, analysis, repeatCount }) => (
                      <DetectionCard
                        key={key}
                        log={log}
                        analysis={analysis}
                        isSafe={isSafe}
                        repeatCount={repeatCount}
                        onRequestMarkSafe={onRequestMarkSafe}
                      />
                    ),
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
