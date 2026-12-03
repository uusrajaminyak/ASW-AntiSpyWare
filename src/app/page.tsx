"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/utils/supabase";
import type { SafeDevice, ScanLog } from "@/types/scan";
import { analyzeDetection, hasTrackableMac } from "@/lib/detection-analyzer";
import { DetectionCard } from "@/components/DetectionCard";
import { GuidePanel } from "@/components/GuidePanel";
import { MarkSafeModal } from "@/components/MarkSafeModal";
import { SafeDevicesList } from "@/components/SafeDevicesList";
import {
  IconAlertTriangle,
  IconCheck,
  IconHelpCircle,
  IconInfo,
  IconMapPin,
  IconShieldCheck,
  IconX,
} from "@/components/Icons";

type TabType =
  | "active"
  | "camera_tracker"
  | "wifi"
  | "bluetooth"
  | "all"
  | "safe";

type SortMode = "priority" | "recent";

interface ToastMessage {
  type: "success" | "error";
  text: string;
}

export default function Dashboard() {
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [safeDevices, setSafeDevices] = useState<SafeDevice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [locationName, setLocationName] = useState<string>("Mendeteksi lokasi...");
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("active");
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
    const timer = setTimeout(() => setToast(null), 4000);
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
            .limit(50),
          supabase.from("safe_devices").select("*"),
        ]);

        if (!mounted) return;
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
          setLogs((prev) => [payload.new, ...prev.slice(0, 49)]),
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
              "Lokasi terdeteksi";
            if (mounted) setLocationName(city);
          } catch {
            if (mounted) setLocationName("Lokasi aktif");
          }
        },
        () => {
          if (mounted) setLocationName("Lokasi tidak dibagikan");
        },
      );
    } else {
      queueMicrotask(() => {
        if (mounted) setLocationName("Lokasi tidak tersedia");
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

  const analyzedLogs = useMemo(() => {
    return logs.map((log) => {
      const safeName = log.mac_address ? safeMap.get(log.mac_address) : undefined;
      const isSafe = Boolean(safeName);
      const analysis = analyzeDetection(log, isSafe, safeName);
      return { log, isSafe, analysis };
    });
  }, [logs, safeMap]);

  // Hitung temuan unik berdasarkan MAC (atau jenis temuan untuk sensor tanpa MAC seperti OPTIK/SNIFFER)
  const metrics = useMemo(() => {
    const urgentKeys = new Set<string>();
    const checkKeys = new Set<string>();
    const todayStr = new Date().toDateString();
    let todayCount = 0;

    for (const item of analyzedLogs) {
      const logDate = new Date(item.log.created_at);
      if (logDate.toDateString() === todayStr) todayCount += 1;

      if (item.isSafe) continue;

      const uniqueKey = hasTrackableMac(item.log.mac_address)
        ? `${item.log.threat_type}:${item.log.mac_address}`
        : `${item.log.threat_type}:${item.log.id}`;

      if (item.analysis.risk === "urgent") {
        urgentKeys.add(uniqueKey);
      } else if (item.analysis.risk === "check") {
        checkKeys.add(uniqueKey);
      }
    }

    return {
      urgentCount: urgentKeys.size,
      checkCount: checkKeys.size,
      safeCount: safeDevices.length,
      todayCount,
    };
  }, [analyzedLogs, safeDevices.length]);

  const tabCounts = useMemo(() => {
    let active = 0;
    let cameraTracker = 0;
    let wifi = 0;
    let bluetooth = 0;

    for (const item of analyzedLogs) {
      if (!item.isSafe) active += 1;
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
      active,
      cameraTracker,
      wifi,
      bluetooth,
      all: analyzedLogs.length,
      safe: safeDevices.length,
    };
  }, [analyzedLogs, safeDevices.length]);

  const visibleItems = useMemo(() => {
    const filtered = analyzedLogs.filter(({ isSafe, analysis }) => {
      switch (activeTab) {
        case "active":
          return !isSafe;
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
  }, [analyzedLogs, activeTab, sortMode]);

  const handleConfirmMarkSafe = async (mac: string, customName: string) => {
    setIsSavingSafe(true);
    try {
      const { error } = await supabase
        .from("safe_devices")
        .insert([{ mac_address: mac, device_name: customName }]);

      if (error) {
        showToast("error", `Gagal menyimpan perangkat: ${error.message}`);
        return;
      }

      setSafeDevices((prev) => {
        if (prev.some((d) => d.mac_address === mac)) return prev;
        return [...prev, { mac_address: mac, device_name: customName }];
      });
      setMarkSafeTarget(null);
      showToast("success", `"${customName}" disimpan sebagai perangkat aman.`);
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
      showToast("error", `Gagal menghapus perangkat: ${error.message}`);
      return;
    }

    setSafeDevices((prev) => prev.filter((d) => d.mac_address !== mac));
    showToast("success", "Perangkat dihapus dari daftar aman.");
  };

  // Status ruangan utama yang mudah dipahami dalam 3 detik
  const roomStatus = useMemo(() => {
    if (metrics.urgentCount > 0) {
      return {
        tone: "urgent" as const,
        badge: "Perlu perhatian segera",
        title: `Ditemukan ${metrics.urgentCount} sinyal berisiko tinggi di sekitar Anda`,
        description:
          "Alat mendeteksi indikasi yang menyerupai lensa kamera, pelacak lokasi, Wi-Fi tersembunyi, atau perangkat rakitan. Silakan ikuti langkah pengecekan pada daftar di bawah.",
      };
    }
    if (metrics.checkCount > 0) {
      return {
        tone: "check" as const,
        badge: "Perlu pengecekan singkat",
        title: `Ada ${metrics.checkCount} perangkat di dekat Anda yang belum dikenali`,
        description:
          "Tidak ditemukan tanda kamera pengintai atau pelacak berbahaya. Namun ada sinyal Wi-Fi atau Bluetooth cukup dekat — pastikan apakah itu milik Anda atau benda elektronik biasa di ruangan ini.",
      };
    }
    return {
      tone: "safe" as const,
      badge: "Kondisi aman",
      title: "Ruangan terpantau aman",
      description:
        "Tidak ditemukan indikasi kamera tersembunyi, pelacak lokasi, maupun sinyal nirkabel yang mencurigakan di sekitar ruangan saat ini.",
    };
  }, [metrics.urgentCount, metrics.checkCount]);

  const statusVisual =
    roomStatus.tone === "urgent"
      ? {
          border: "border-red-200",
          topBar: "bg-red-600",
          iconWrap: "bg-red-50 text-red-700 border-red-100",
          badge: "bg-red-50 text-red-700 border-red-200",
          icon: <IconAlertTriangle className="w-6 h-6" />,
        }
      : roomStatus.tone === "check"
        ? {
            border: "border-amber-200",
            topBar: "bg-amber-500",
            iconWrap: "bg-amber-50 text-amber-800 border-amber-100",
            badge: "bg-amber-50 text-amber-800 border-amber-200",
            icon: <IconInfo className="w-6 h-6" />,
          }
        : {
            border: "border-emerald-200",
            topBar: "bg-emerald-600",
            iconWrap: "bg-emerald-50 text-emerald-700 border-emerald-100",
            badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
            icon: <IconShieldCheck className="w-6 h-6" />,
          };

  const tabs: { id: TabType; label: string; count: number }[] = [
    { id: "active", label: "Perlu Dicek", count: tabCounts.active },
    {
      id: "camera_tracker",
      label: "Kamera & Pelacak",
      count: tabCounts.cameraTracker,
    },
    { id: "wifi", label: "Wi-Fi", count: tabCounts.wifi },
    { id: "bluetooth", label: "Bluetooth", count: tabCounts.bluetooth },
    { id: "all", label: "Semua", count: tabCounts.all },
    { id: "safe", label: "Perangkat Saya", count: tabCounts.safe },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-neutral-900">
      {/* ── Top Bar ── */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-neutral-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-neutral-900 text-white flex items-center justify-center shrink-0">
              <IconShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-neutral-900 tracking-tight truncate">
                Pemantau Privasi
              </h1>
              <p className="text-xs text-neutral-500 hidden sm:block">
                Pemeriksa keamanan dan sinyal ruangan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className="hidden md:inline-flex items-center gap-1.5 text-xs text-neutral-600 bg-neutral-100/90 px-3 py-1.5 rounded-lg"
              title="Lokasi perangkat Anda saat ini"
            >
              <IconMapPin className="w-3.5 h-3.5 text-neutral-500" />
              <span className="max-w-[160px] truncate">{locationName}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1.5 rounded-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              <span className="hidden sm:inline">Pemindai aktif</span>
              <span className="sm:hidden">Aktif</span>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              aria-expanded={showGuide}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                showGuide
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              <IconHelpCircle className="w-3.5 h-3.5" />
              Panduan
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Mobile location row */}
        <div className="flex md:hidden items-center gap-1.5 text-xs text-neutral-500">
          <IconMapPin className="w-3.5 h-3.5" />
          <span>Area pemantauan: {locationName}</span>
        </div>

        {/* ── Hero: Room Verdict + Integrated Metrics ── */}
        <section
          aria-label="Ringkasan status ruangan"
          className={`rounded-xl bg-white border ${statusVisual.border} shadow-xs overflow-hidden`}
        >
          <div className={`h-1 w-full ${statusVisual.topBar}`} />

          <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
            <div
              className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${statusVisual.iconWrap}`}
            >
              {statusVisual.icon}
            </div>

            <div className="flex-1 min-w-0">
              <span
                className={`inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-md border ${statusVisual.badge}`}
              >
                {roomStatus.badge}
              </span>
              <h2 className="text-lg sm:text-xl font-semibold text-neutral-900 tracking-tight mt-2">
                {isLoading ? "Memuat hasil pemindaian..." : roomStatus.title}
              </h2>
              <p className="text-sm text-neutral-600 mt-1.5 leading-relaxed max-w-3xl">
                {isLoading
                  ? "Sedang mengambil data terbaru dari perangkat pemindai ruangan."
                  : roomStatus.description}
              </p>
            </div>
          </div>

          {/* Integrated Metric Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-neutral-100 divide-y sm:divide-y-0 divide-x divide-neutral-100 bg-neutral-50/50">
            <div className="px-5 py-3.5">
              <p className="text-xs text-neutral-500">Periksa segera</p>
              <p
                className={`text-xl font-semibold tabular-nums mt-0.5 ${
                  metrics.urgentCount > 0
                    ? "text-red-700"
                    : "text-neutral-900"
                }`}
              >
                {metrics.urgentCount}
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Risiko tinggi
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-xs text-neutral-500">Perlu dipastikan</p>
              <p
                className={`text-xl font-semibold tabular-nums mt-0.5 ${
                  metrics.checkCount > 0
                    ? "text-amber-700"
                    : "text-neutral-900"
                }`}
              >
                {metrics.checkCount}
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Perangkat di dekat Anda
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-xs text-neutral-500">Perangkat Anda</p>
              <p className="text-xl font-semibold text-neutral-900 tabular-nums mt-0.5">
                {metrics.safeCount}
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Sudah ditandai aman
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-xs text-neutral-500">Pemindaian hari ini</p>
              <p className="text-xl font-semibold text-neutral-900 tabular-nums mt-0.5">
                {metrics.todayCount}
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Total catatan masuk
              </p>
            </div>
          </div>
        </section>

        {/* ── Beginner Guide Panel (Expandable) ── */}
        {showGuide && <GuidePanel onClose={() => setShowGuide(false)} />}

        {/* ── Reassurance Tip for Non-IT Users ── */}
        {!showGuide && tabCounts.active > 0 && activeTab !== "safe" && (
          <div className="rounded-xl bg-white border border-neutral-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-600">
            <div className="flex items-start sm:items-center gap-2">
              <IconInfo className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5 sm:mt-0" />
              <p>
                Tidak semua sinyal di bawah ini berbahaya. Jika Anda mengenali
                ponsel, earphone, atau Wi-Fi milik sendiri, klik{" "}
                <span className="font-semibold text-neutral-900">
                  Ini Milik Saya
                </span>{" "}
                agar tidak muncul lagi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="text-xs font-semibold text-neutral-900 hover:underline shrink-0 self-end sm:self-center"
            >
              Cara membaca hasil
            </button>
          </div>
        )}

        {/* ── Detection Feed Section ── */}
        <section aria-label="Daftar hasil pemindaian" className="space-y-4">
          {/* Tabs + Sort Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter kategori temuan"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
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
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-600 border-neutral-200 hover:text-neutral-900 hover:border-neutral-300"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeTab !== "safe" && (
              <div className="flex items-center gap-2 self-end lg:self-auto">
                <span className="text-xs text-neutral-500">Urutkan:</span>
                <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setSortMode("priority")}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      sortMode === "priority"
                        ? "bg-neutral-900 text-white"
                        : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    Prioritas
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortMode("recent")}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      sortMode === "recent"
                        ? "bg-neutral-900 text-white"
                        : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    Terbaru
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Content Area */}
          {activeTab === "safe" ? (
            <SafeDevicesList
              devices={safeDevices}
              onRemove={handleRemoveSafeDevice}
            />
          ) : isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="rounded-xl bg-white border border-neutral-200 p-5 animate-pulse"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-lg bg-neutral-100" />
                    <div className="flex-1 space-y-2.5">
                      <div className="h-3 w-28 bg-neutral-100 rounded" />
                      <div className="h-4 w-64 bg-neutral-100 rounded" />
                      <div className="h-3 w-full max-w-md bg-neutral-100 rounded" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="rounded-xl bg-white border border-neutral-200 px-6 py-14 text-center">
              <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-3">
                <IconShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-neutral-900">
                {activeTab === "active"
                  ? "Tidak ada temuan yang perlu diperiksa"
                  : "Belum ada catatan pada kategori ini"}
              </h3>
              <p className="text-xs text-neutral-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                {activeTab === "active"
                  ? "Perangkat pemindai terus bekerja secara otomatis. Jika ada sinyal baru yang mencurigakan, hasilnya akan langsung muncul di sini."
                  : "Ketika alat pemindai menangkap sinyal pada kategori ini, informasinya akan tampil secara otomatis."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleItems.map(({ log, isSafe, analysis }) => (
                <DetectionCard
                  key={log.id}
                  log={log}
                  analysis={analysis}
                  isSafe={isSafe}
                  onRequestMarkSafe={(mac, title) =>
                    setMarkSafeTarget({ mac, title })
                  }
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-neutral-200/80 bg-white mt-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-500">
          <span>Pemantau Privasi Ruangan</span>
          <span>Data diperbarui otomatis dari perangkat pemindai</span>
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
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl bg-neutral-900 text-white px-4 py-3 shadow-lg flex items-center gap-3 text-xs"
        >
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
              toast.type === "success"
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-red-500/20 text-red-300"
            }`}
          >
            {toast.type === "success" ? (
              <IconCheck className="w-3.5 h-3.5" />
            ) : (
              <IconAlertTriangle className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="leading-snug flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup notifikasi"
            className="text-neutral-400 hover:text-white transition-colors"
          >
            <IconX className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
