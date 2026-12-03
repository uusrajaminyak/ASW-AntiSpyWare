"use client";

import { useState } from "react";
import type {
  AnalyzedDetection,
  DetectionCategory,
  DistanceEstimate,
  RiskLevel,
  ScanLog,
} from "@/types/scan";
import {
  formatExactTime,
  formatRelativeTime,
  hasTrackableMac,
} from "@/lib/detection-analyzer";
import {
  IconActivity,
  IconAlertTriangle,
  IconBluetooth,
  IconCamera,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconShieldCheck,
  IconTracker,
  IconWifi,
} from "@/components/Icons";

interface DetectionCardProps {
  log: ScanLog;
  analysis: AnalyzedDetection;
  isSafe: boolean;
  onRequestMarkSafe: (mac: string, title: string) => void;
}

function CategoryIcon({
  category,
  isSafe,
}: {
  category: DetectionCategory;
  isSafe: boolean;
}) {
  if (isSafe) return <IconShieldCheck className="w-5 h-5" />;
  switch (category) {
    case "camera":
      return <IconCamera className="w-5 h-5" />;
    case "tracker":
      return <IconTracker className="w-5 h-5" />;
    case "stream":
      return <IconActivity className="w-5 h-5" />;
    case "wifi":
      return <IconWifi className="w-5 h-5" />;
    case "bluetooth":
      return <IconBluetooth className="w-5 h-5" />;
    default:
      return <IconAlertTriangle className="w-5 h-5" />;
  }
}

function getRiskStyles(risk: RiskLevel) {
  switch (risk) {
    case "urgent":
      return {
        cardBorder: "border-red-200 bg-white",
        accentBar: "bg-red-600",
        iconBox: "bg-red-50 text-red-700 border-red-100",
        badge: "bg-red-50 text-red-700 border-red-200/80",
        dot: "bg-red-600",
      };
    case "check":
      return {
        cardBorder: "border-neutral-200 bg-white",
        accentBar: "bg-amber-500",
        iconBox: "bg-amber-50 text-amber-800 border-amber-100",
        badge: "bg-amber-50 text-amber-800 border-amber-200/80",
        dot: "bg-amber-500",
      };
    case "safe":
      return {
        cardBorder: "border-neutral-200/80 bg-neutral-50/70",
        accentBar: "bg-emerald-600",
        iconBox: "bg-emerald-50 text-emerald-700 border-emerald-100",
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
        dot: "bg-emerald-600",
      };
    default:
      return {
        cardBorder: "border-neutral-200 bg-white",
        accentBar: "bg-neutral-300",
        iconBox: "bg-neutral-100 text-neutral-600 border-neutral-200/60",
        badge: "bg-neutral-100 text-neutral-600 border-neutral-200/80",
        dot: "bg-neutral-400",
      };
  }
}

function ProximityMeter({ distance }: { distance: DistanceEstimate }) {
  const barColor =
    distance.level === 4
      ? "bg-red-600"
      : distance.level === 3
        ? "bg-amber-500"
        : "bg-neutral-500";

  return (
    <div className="inline-flex items-center gap-2.5 text-xs text-neutral-600">
      <div
        className="flex items-end gap-0.5 h-3.5"
        aria-label={`Kekuatan sinyal level ${distance.level} dari 4`}
      >
        {[1, 2, 3, 4].map((step) => {
          const heightClass =
            step === 1
              ? "h-1.5"
              : step === 2
                ? "h-2"
                : step === 3
                  ? "h-2.5"
                  : "h-3.5";
          const active = step <= distance.level;
          return (
            <span
              key={step}
              className={`w-1 rounded-[1px] ${heightClass} ${
                active ? barColor : "bg-neutral-200"
              }`}
            />
          );
        })}
      </div>
      <span>
        <span className="font-medium text-neutral-900">{distance.label}</span>
        <span className="text-neutral-500"> ({distance.rangeText})</span>
      </span>
    </div>
  );
}

export function DetectionCard({
  log,
  analysis,
  isSafe,
  onRequestMarkSafe,
}: DetectionCardProps) {
  // Untuk temuan urgent, langkah pengecekan langsung terbuka agar user tidak bingung
  const [showSteps, setShowSteps] = useState(analysis.risk === "urgent");
  const [showTechnical, setShowTechnical] = useState(false);

  const styles = getRiskStyles(analysis.risk);
  const canMarkSafe = !isSafe && hasTrackableMac(log.mac_address);

  return (
    <article
      className={`relative rounded-xl border transition-colors overflow-hidden ${styles.cardBorder}`}
    >
      {/* Left accent stripe for quick visual scanning */}
      <div
        className={`absolute left-0 top-0 bottom-0 w-1 ${styles.accentBar}`}
        aria-hidden="true"
      />

      <div className="pl-5 pr-5 py-4 sm:py-5">
        {/* Top Row: Icon, Title, Badge, Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div
              className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${styles.iconBox}`}
            >
              <CategoryIcon category={analysis.category} isSafe={isSafe} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-md border ${styles.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />
                  {analysis.riskLabel}
                </span>
                <span className="text-xs text-neutral-500">
                  {analysis.categoryLabel}
                </span>
              </div>

              <h3 className="text-base font-semibold text-neutral-900 mt-1.5 leading-snug">
                {analysis.title}
              </h3>

              <p className="text-sm text-neutral-600 mt-1 leading-relaxed">
                {analysis.summary}
              </p>
            </div>
          </div>

          {canMarkSafe && (
            <button
              type="button"
              onClick={() =>
                onRequestMarkSafe(log.mac_address!, analysis.title)
              }
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 hover:border-neutral-300 hover:text-neutral-900 transition-colors self-start"
            >
              <IconCheck className="w-3.5 h-3.5" />
              Ini Milik Saya
            </button>
          )}
        </div>

        {/* Hardware alert callout only when DIY/suspicious circuit detected */}
        {!isSafe && analysis.origin?.isSuspiciousHardware && (
          <div className="mt-3.5 sm:ml-[54px] rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5">
            <p className="text-xs font-semibold text-red-900">
              Catatan penting: {analysis.origin.title}
            </p>
            <p className="text-xs text-red-800/90 mt-0.5 leading-relaxed">
              {analysis.origin.summary}
            </p>
          </div>
        )}

        {/* Metadata Strip: Distance, Device Type Hint, Time */}
        <div className="mt-3.5 sm:ml-[54px] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-500">
          {analysis.distance && !isSafe && (
            <ProximityMeter distance={analysis.distance} />
          )}

          {!isSafe &&
            analysis.origin &&
            !analysis.origin.isSuspiciousHardware && (
              <span className="text-neutral-600">
                Perkiraan jenis:{" "}
                <span className="font-medium text-neutral-800">
                  {analysis.origin.title}
                </span>
              </span>
            )}

          <span
            className="inline-flex items-center gap-1 text-neutral-500 tabular-nums"
            title={formatExactTime(log.created_at)}
          >
            <IconClock className="w-3.5 h-3.5 text-neutral-400" />
            {formatRelativeTime(log.created_at)}
          </span>
        </div>

        {/* Actionable Guidance & Optional Technical Details */}
        {!isSafe && (
          <div className="mt-4 sm:ml-[54px] pt-3.5 border-t border-neutral-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowSteps((prev) => !prev)}
                aria-expanded={showSteps}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800 hover:text-neutral-950 transition-colors"
              >
                <IconChevronDown
                  className={`w-3.5 h-3.5 text-neutral-500 transition-transform ${
                    showSteps ? "rotate-180" : ""
                  }`}
                />
                {showSteps
                  ? "Sembunyikan langkah pengecekan"
                  : "Cara mengecek perangkat ini"}
              </button>

              <button
                type="button"
                onClick={() => setShowTechnical((prev) => !prev)}
                aria-expanded={showTechnical}
                className="text-xs text-neutral-400 hover:text-neutral-600 transition-colors"
              >
                {showTechnical ? "Tutup info teknis" : "Info teknis"}
              </button>
            </div>

            {showSteps && (
              <div className="mt-3 rounded-lg bg-neutral-50 border border-neutral-200/70 p-3.5 space-y-2.5">
                <p className="text-xs text-neutral-600 leading-relaxed">
                  <span className="font-semibold text-neutral-800">
                    Mengapa ini muncul?{" "}
                  </span>
                  {analysis.whyFlagged}
                </p>

                {analysis.distance && (
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    <span className="font-semibold text-neutral-800">
                      Posisi perkiraan:{" "}
                    </span>
                    {analysis.distance.plainHint}
                  </p>
                )}

                {analysis.checkSteps.length > 0 && (
                  <div className="pt-1">
                    <p className="text-xs font-semibold text-neutral-800 mb-1.5">
                      Yang bisa Anda lakukan sekarang:
                    </p>
                    <ol className="space-y-1.5 text-xs text-neutral-700 leading-relaxed list-decimal list-outside ml-4">
                      {analysis.checkSteps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}

            {showTechnical && (
              <div className="mt-2.5 rounded-lg bg-neutral-50 border border-neutral-200/70 px-3.5 py-3 text-xs text-neutral-600 font-mono space-y-1.5">
                <div className="flex flex-wrap gap-x-6 gap-y-1">
                  <span>
                    <span className="text-neutral-400">TIPE:</span>{" "}
                    {log.threat_type}
                  </span>
                  <span>
                    <span className="text-neutral-400">MAC:</span>{" "}
                    {log.mac_address || "-"}
                  </span>
                  {analysis.distance && (
                    <span>
                      <span className="text-neutral-400">SINYAL:</span>{" "}
                      {analysis.distance.rssi} dBm
                    </span>
                  )}
                  {analysis.origin?.rawVendor && (
                    <span>
                      <span className="text-neutral-400">VENDOR:</span>{" "}
                      {analysis.origin.rawVendor}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-neutral-400">WAKTU:</span>{" "}
                  {formatExactTime(log.created_at)}
                </div>
                {log.location && (
                  <div>
                    <span className="text-neutral-400">LOKASI SENSOR:</span>{" "}
                    {log.location}
                  </div>
                )}
                {log.details && (
                  <div className="break-all">
                    <span className="text-neutral-400">LOG MENTAH:</span>{" "}
                    {log.details}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
