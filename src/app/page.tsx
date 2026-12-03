"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/utils/supabase";
import type { AnalyzedDetection, SafeDevice, ScanLog } from "@/types/scan";
import {
  analyzeDetection,
  formatTodayLabel,
  getLocalDateKey,
  getTodayDateKey,
  hasTrackableMac,
} from "@/lib/detection-analyzer";
import { DetectionCard } from "@/components/DetectionCard";
import { GuidePanel } from "@/components/GuidePanel";
import {
  HistoryByDateList,
  type HistoryDateGroup,
  type HistoryItem,
} from "@/components/HistoryByDateList";
import { MarkSafeModal } from "@/components/MarkSafeModal";
import { SafeDevicesList } from "@/components/SafeDevicesList";
import {
  IconAlertTriangle,
  IconCalendar,
  IconCheck,
  IconHelpCircle,
  IconInfo,
  IconMapPin,
  IconShieldCheck,
  IconX,
} from "@/components/Icons";

type TabType =
  | "priority"
  | "camera_tracker"
  | "wifi"
  | "bluetooth"
  | "all"
  | "history"
  | "safe";

type SortMode = "priority" | "recent";

interface DeduplicatedItem {
  key: string;
  log: ScanLog;
  isSafe: boolean;
  analysis: AnalyzedDetection;
  repeatCount: number;
}

interface ToastMessage {
  type: "success" | "error";
  text: string;
}

function deduplicateLogs(
  logs: ScanLog[],
  safeMap: Map<string, string>,
): DeduplicatedItem[] {
  const grouped = new Map<string, DeduplicatedItem>();

  for (const log of logs) {
    const safeName = log.mac_address ? safeMap.get(log.mac_address) : undefined;
    const isSafe = Boolean(safeName);
    const analysis = analyzeDetection(log, isSafe, safeName);

    // Gabungkan sinyal berulang dari perangkat yang sama (atau sensor non-MAC bertipe sama)
    const key = hasTrackableMac(log.mac_address)
      ? `${log.threat_type}:${log.mac_address}`
      : `${log.threat_type}:${analysis.title}`;

    const existing = grouped.get(key);
    if (existing) {
      existing.repeatCount += 1;
    } else {
      grouped.set(key, {
        key,
        log,
        isSafe,
        analysis,
        repeatCount: 1,
      });
    }
  }

  return Array.from(grouped.values());
}

export default function Dashboard() {
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [safeDevices, setSafeDevices] = useState<SafeDevice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [todayKey, setTodayKey] = useState<string>("");
  const [todayLabel, setTodayLabel] = useState<string>("Hari ini");
  const [locationName, setLocationName] = useState<string>("Mendeteksi...");
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("priority");
  const [sortMode, setSortMode] = useState<SortMode>("priority");
  const [markSafeTarget, setMarkSafeTarget] = useState<{
    mac: string;
    title: string;
  } | null>(null);
  const [isSavingSafe, setIsSavingSafe] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: ToastMessage["type"], text: string) => {
    setToast({ type, text });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let mounted = true;

    const loadInitialData = async () => {
      try {
        const [logsRes, safeRes] = await Promise.all([
          supabase
            .from("scan_logs")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(200),
          supabase.from("safe_devices").select("*"),
        ]);

        if (!mounted) return;
        setTodayKey(getTodayDateKey());
        setTodayLabel(formatTodayLabel());
        if (logsRes?.data) setLogs(logsRes.data);
        if (safeRes?.data) setSafeDevices(safeRes.data);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    loadInitialData();

    const channel = supabase
      .channel("realtime-logs")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "scan_logs" },
        (payload: { new: ScanLog }) =>
          setLogs((prev) => [payload.new, ...prev.slice(0, 199)]),
      )
      .subscribe();

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
            );
            const data = await res.json();
            const city =
              data.address?.city ||
              data.address?.county ||
              data.address?.town ||
              data.address?.village ||
              "Lokasi aktif";
            if (mounted) setLocationName(city);
          } catch {
            if (mounted) setLocationName("Lokasi aktif");
          }
        },
        () => {
          if (mounted) setLocationName("Lokasi nonaktif");
        },
      );
    } else {
      queueMicrotask(() => {
        if (mounted) setLocationName("Lokasi nonaktif");
      });
    }

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const safeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of safeDevices) {
      map.set(d.mac_address, d.device_name);
    }
    return map;
  }, [safeDevices]);

  // Pisahkan log hari ini dengan log hari-hari sebelumnya (Riwayat)
  const { todayLogs, pastLogsByDate } = useMemo(() => {
    const currentKey = todayKey || getTodayDateKey();
    const today: ScanLog[] = [];
    const pastMap = new Map<string, ScanLog[]>();

    for (const log of logs) {
      const key = getLocalDateKey(log.created_at);
      if (key === currentKey) {
        today.push(log);
      } else {
        const list = pastMap.get(key);
        if (list) list.push(log);
        else pastMap.set(key, [log]);
      }
    }

    return { todayLogs: today, pastLogsByDate: pastMap };
  }, [logs, todayKey]);

  const todayDetections = useMemo<DeduplicatedItem[]>(() => {
    return deduplicateLogs(todayLogs, safeMap);
  }, [todayLogs, safeMap]);

  // Susun riwayat berdasarkan tanggal (terbaru dulu) dengan deduplikasi per tanggal
  const historyGroups = useMemo<HistoryDateGroup[]>(() => {
    const sortedDateKeys = Array.from(pastLogsByDate.keys()).sort((a, b) =>
      b.localeCompare(a),
    );

    return sortedDateKeys.map((dateKey) => {
      const dateLogs = pastLogsByDate.get(dateKey) ?? [];
      const items: HistoryItem[] = deduplicateLogs(dateLogs, safeMap).sort(
        (a, b) => {
          if (b.analysis.riskPriority !== a.analysis.riskPriority) {
            return b.analysis.riskPriority - a.analysis.riskPriority;
          }
          return (
            new Date(b.log.created_at).getTime() -
            new Date(a.log.created_at).getTime()
          );
        },
      );

      let urgentCount = 0;
      let checkCount = 0;
      for (const item of items) {
        if (item.isSafe) continue;
        if (item.analysis.risk === "urgent") urgentCount += 1;
        else if (item.analysis.risk === "check") checkCount += 1;
      }

      return { dateKey, items, urgentCount, checkCount };
    });
  }, [pastLogsByDate, safeMap]);

  // Metrik utama hanya menghitung hasil hari ini
  const metrics = useMemo(() => {
    let urgentCount = 0;
    let checkCount = 0;

    for (const item of todayDetections) {
      if (item.isSafe) continue;
      if (item.analysis.risk === "urgent") urgentCount += 1;
      else if (item.analysis.risk === "check") checkCount += 1;
    }

    return {
      urgentCount,
      checkCount,
      safeCount: safeDevices.length,
    };
  }, [todayDetections, safeDevices.length]);

  const tabCounts = useMemo(() => {
    let priority = 0;
    let cameraTracker = 0;
    let wifi = 0;
    let bluetooth = 0;

    for (const item of todayDetections) {
      if (
        !item.isSafe &&
        (item.analysis.risk === "urgent" || item.analysis.risk === "check")
      ) {
        priority += 1;
      }
      if (
        item.analysis.category === "camera" ||
        item.analysis.category === "tracker" ||
        item.analysis.category === "stream"
      ) {
        cameraTracker += 1;
      } else if (item.analysis.category === "wifi") {
        wifi += 1;
      } else if (item.analysis.category === "bluetooth") {
        bluetooth += 1;
      }
    }

    return {
      priority,
      cameraTracker,
      wifi,
      bluetooth,
      all: todayDetections.length,
      history: historyGroups.length,
      safe: safeDevices.length,
    };
  }, [todayDetections, historyGroups.length, safeDevices.length]);

  const visibleTodayItems = useMemo(() => {
    const filtered = todayDetections.filter(({ isSafe, analysis }) => {
      switch (activeTab) {
        case "priority":
          return (
            !isSafe &&
            (analysis.risk === "urgent" || analysis.risk === "check")
          );
        case "camera_tracker":
          return (
            analysis.category === "camera" ||
            analysis.category === "tracker" ||
            analysis.category === "stream"
          );
        case "wifi":
          return analysis.category === "wifi";
        case "bluetooth":
          return analysis.category === "bluetooth";
        case "all":
          return true;
        default:
          return false;
      }
    });

    if (sortMode === "priority") {
      return [...filtered].sort((a, b) => {
        if (b.analysis.riskPriority !== a.analysis.riskPriority) {
          return b.analysis.riskPriority - a.analysis.riskPriority;
        }
        return (
          new Date(b.log.created_at).getTime() -
          new Date(a.log.created_at).getTime()
        );
      });
    }

    return filtered;
  }, [todayDetections, activeTab, sortMode]);

  const handleConfirmMarkSafe = async (mac: string, customName: string) => {
    setIsSavingSafe(true);
    try {
      const { error } = await supabase
        .from("safe_devices")
        .insert([{ mac_address: mac, device_name: customName }]);

      if (error) {
        showToast("error", `Gagal menyimpan: ${error.message}`);
        return;
      }

      setSafeDevices((prev) => {
        if (prev.some((d) => d.mac_address === mac)) return prev;
        return [...prev, { mac_address: mac, device_name: customName }];
      });
      setMarkSafeTarget(null);
      showToast("success", `"${customName}" ditandai aman.`);
    } finally {
      setIsSavingSafe(false);
    }
  };

  const handleRemoveSafeDevice = async (mac: string) => {
    const { error } = await supabase
      .from("safe_devices")
      .delete()
      .eq("mac_address", mac);

    if (error) {
      showToast("error", `Gagal menghapus: ${error.message}`);
      return;
    }

    setSafeDevices((prev) => prev.filter((d) => d.mac_address !== mac));
    showToast("success", "Dihapus dari daftar aman.");
  };

  // Ringkasan status khusus hari ini
  const roomStatus = useMemo(() => {
    if (metrics.urgentCount > 0) {
      return {
        tone: "urgent" as const,
        title: `${metrics.urgentCount} sinyal perlu diperiksa segera`,
        subtitle:
          "Terdeteksi indikasi kamera, pelacak, atau sinyal tersembunyi hari ini.",
      };
    }
    if (metrics.checkCount > 0) {
      return {
        tone: "check" as const,
        title: `${metrics.checkCount} perangkat dekat belum dikenali`,
        subtitle:
          "Tidak ada indikasi bahaya hari ini. Pastikan saja bukan gadget milik Anda.",
      };
    }
    if (todayDetections.length === 0) {
      return {
        tone: "safe" as const,
        title: "Belum ada pemindaian hari ini",
        subtitle:
          "Ruangan terpantau tenang. Data hari sebelumnya tersimpan di tab Riwayat.",
      };
    }
    return {
      tone: "safe" as const,
      title: "Ruangan terpantau aman hari ini",
      subtitle:
        "Tidak ditemukan indikasi kamera tersembunyi maupun pelacak di sekitar Anda.",
    };
  }, [metrics.urgentCount, metrics.checkCount, todayDetections.length]);

  const statusVisual =
    roomStatus.tone === "urgent"
      ? {
          iconWrap: "bg-red-500/10 text-red-400 border-red-500/20",
          accent: "bg-red-500",
          icon: <IconAlertTriangle className="w-5 h-5" />,
        }
      : roomStatus.tone === "check"
        ? {
            iconWrap: "bg-amber-500/10 text-amber-300 border-amber-500/20",
            accent: "bg-amber-400",
            icon: <IconInfo className="w-5 h-5" />,
          }
        : {
            iconWrap: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
            accent: "bg-emerald-500",
            icon: <IconShieldCheck className="w-5 h-5" />,
          };

  const tabs: { id: TabType; label: string; count: number }[] = [
    { id: "priority", label: "Prioritas", count: tabCounts.priority },
    {
      id: "camera_tracker",
      label: "Kamera & Pelacak",
      count: tabCounts.cameraTracker,
    },
    { id: "wifi", label: "Wi-Fi", count: tabCounts.wifi },
    { id: "bluetooth", label: "Bluetooth", count: tabCounts.bluetooth },
    { id: "all", label: "Semua", count: tabCounts.all },
    { id: "history", label: "Riwayat", count: tabCounts.history },
    { id: "safe", label: "Perangkat Saya", count: tabCounts.safe },
  ];

  const isTodayFeedTab = activeTab !== "safe" && activeTab !== "history";

  return (
    <div className="min-h-screen flex flex-col bg-[#090B0F] text-zinc-100">
      {/* ── Top Bar ── */}
      <header className="sticky top-0 z-30 bg-[#090B0F]/90 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center shrink-0">
              <IconShieldCheck className="w-4 h-4" />
            </div>
            <h1 className="text-sm font-semibold text-zinc-100 tracking-tight truncate">
              Pemantau Privasi
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:inline-flex items-center gap-1.5 text-xs text-zinc-400 px-2.5 py-1 rounded-md bg-[#11141B] border border-zinc-800">
              <IconMapPin className="w-3.5 h-3.5 text-zinc-500" />
              <span className="max-w-[140px] truncate">{locationName}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Aktif
            </div>

            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              aria-expanded={showGuide}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md border transition-colors ${
                showGuide
                  ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                  : "bg-[#11141B] text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-white"
              }`}
            >
              <IconHelpCircle className="w-3.5 h-3.5" />
              Panduan
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* ── Compact Room Status Card (Today) ── */}
        <section
          aria-label="Status ruangan hari ini"
          className="rounded-xl bg-[#11141B] border border-zinc-800 overflow-hidden"
        >
          <div className={`h-[2px] w-full ${statusVisual.accent}`} />

          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${statusVisual.iconWrap}`}
              >
                {statusVisual.icon}
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-zinc-100 tracking-tight">
                  {isLoading ? "Memuat data pemindai..." : roomStatus.title}
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  {isLoading
                    ? "Mengambil pemindaian terbaru dari sensor."
                    : roomStatus.subtitle}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs text-zinc-400 bg-[#0D1016] border border-zinc-800 px-2.5 py-1 rounded-md shrink-0 self-start sm:self-center">
              <IconCalendar className="w-3.5 h-3.5 text-zinc-500" />
              <span>Hari ini · {todayLabel}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 border-t border-zinc-800/80 divide-x divide-zinc-800/80 bg-[#0D1016]">
            <div className="px-4 sm:px-5 py-3">
              <p className="text-[11px] text-zinc-500">Bahaya (Hari ini)</p>
              <p
                className={`text-lg font-semibold tabular-nums mt-0.5 ${
                  metrics.urgentCount > 0 ? "text-red-400" : "text-zinc-200"
                }`}
              >
                {metrics.urgentCount}
              </p>
            </div>
            <div className="px-4 sm:px-5 py-3">
              <p className="text-[11px] text-zinc-500">Perlu Cek (Hari ini)</p>
              <p
                className={`text-lg font-semibold tabular-nums mt-0.5 ${
                  metrics.checkCount > 0 ? "text-amber-300" : "text-zinc-200"
                }`}
              >
                {metrics.checkCount}
              </p>
            </div>
            <div className="px-4 sm:px-5 py-3">
              <p className="text-[11px] text-zinc-500">Perangkat Aman</p>
              <p className="text-lg font-semibold text-zinc-200 tabular-nums mt-0.5">
                {metrics.safeCount}
              </p>
            </div>
          </div>
        </section>

        {/* ── Expandable Beginner Guide ── */}
        {showGuide && <GuidePanel onClose={() => setShowGuide(false)} />}

        {/* ── Detection Feed & History ── */}
        <section aria-label="Hasil pemindaian" className="space-y-3">
          {/* Tabs + Sort */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="Filter kategori"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0"
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      isActive
                        ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                        : "bg-[#11141B] text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[11px] tabular-nums ${
                        isActive ? "text-zinc-600" : "text-zinc-500"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {isTodayFeedTab && (
              <div className="inline-flex rounded-lg border border-zinc-800 bg-[#11141B] p-0.5 self-end md:self-auto">
                <button
                  type="button"
                  onClick={() => setSortMode("priority")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    sortMode === "priority"
                      ? "bg-zinc-800 text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Prioritas
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode("recent")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    sortMode === "recent"
                      ? "bg-zinc-800 text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Terbaru
                </button>
              </div>
            )}
          </div>

          {/* Content Area */}
          {activeTab === "safe" ? (
            <SafeDevicesList
              devices={safeDevices}
              onRemove={handleRemoveSafeDevice}
            />
          ) : activeTab === "history" ? (
            <HistoryByDateList
              groups={historyGroups}
              onRequestMarkSafe={(mac, title) =>
                setMarkSafeTarget({ mac, title })
              }
            />
          ) : isLoading ? (
            <div className="rounded-xl bg-[#11141B] border border-zinc-800 divide-y divide-zinc-800/80">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="px-5 py-4 flex items-center gap-3.5 animate-pulse"
                >
                  <div className="w-9 h-9 rounded-lg bg-zinc-800" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-44 bg-zinc-800 rounded" />
                    <div className="h-2.5 w-60 bg-zinc-800/70 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleTodayItems.length === 0 ? (
            <div className="rounded-xl bg-[#11141B] border border-zinc-800 px-6 py-12 text-center">
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <IconShieldCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-medium text-zinc-200">
                {todayDetections.length === 0
                  ? "Belum ada hasil pemindaian hari ini"
                  : activeTab === "priority"
                    ? "Tidak ada temuan prioritas hari ini"
                    : "Belum ada data di kategori ini hari ini"}
              </h3>
              <p className="text-xs text-zinc-500 mt-1">
                {todayDetections.length === 0
                  ? "Data pemindaian hari-hari sebelumnya tersimpan rapi di tab Riwayat."
                  : activeTab === "priority"
                    ? "Router biasa dan sinyal jauh hari ini ada di tab Semua."
                    : "Hasil pemindaian baru akan langsung muncul otomatis."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {activeTab === "priority" && tabCounts.all > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("all")}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-800 hover:bg-zinc-700 transition-colors"
                  >
                    Lihat semua hari ini ({tabCounts.all})
                  </button>
                )}
                {tabCounts.history > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("history")}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-300 bg-[#0D1016] border border-zinc-800 hover:border-zinc-700 hover:text-white transition-colors"
                  >
                    Buka Riwayat ({tabCounts.history} hari)
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#11141B] border border-zinc-800 overflow-hidden">
              <div className="px-4 sm:px-5 py-2.5 border-b border-zinc-800/80 bg-[#0D1016] flex items-center justify-between text-[11px] text-zinc-500">
                <span>
                  Hari ini · {visibleTodayItems.length} perangkat unik
                </span>
                <span>Klik baris untuk detail &amp; saran</span>
              </div>

              <div className="divide-y divide-zinc-800/80">
                {visibleTodayItems.map(
                  ({ key, log, isSafe, analysis, repeatCount }) => (
                    <DetectionCard
                      key={key}
                      log={log}
                      analysis={analysis}
                      isSafe={isSafe}
                      repeatCount={repeatCount}
                      onRequestMarkSafe={(mac, title) =>
                        setMarkSafeTarget({ mac, title })
                      }
                    />
                  ),
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-zinc-800/70 mt-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between text-[11px] text-zinc-500">
          <span>Pemantau Privasi Ruangan</span>
          <span>Pembaruan otomatis aktif</span>
        </div>
      </footer>

      {/* ── Modal: Mark Device as Personal / Safe ── */}
      <MarkSafeModal
        macAddress={markSafeTarget?.mac ?? null}
        detectionTitle={markSafeTarget?.title ?? ""}
        isSubmitting={isSavingSafe}
        onClose={() => setMarkSafeTarget(null)}
        onConfirm={handleConfirmMarkSafe}
      />

      {/* ── Inline Toast Feedback ── */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-xs rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 px-3.5 py-2.5 shadow-xl flex items-center gap-2.5 text-xs"
        >
          <span
            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
              toast.type === "success" ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {toast.type === "success" ? (
              <IconCheck className="w-3.5 h-3.5" />
            ) : (
              <IconAlertTriangle className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup"
            className="text-zinc-500 hover:text-zinc-200 transition-colors"
          >
            <IconX className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
