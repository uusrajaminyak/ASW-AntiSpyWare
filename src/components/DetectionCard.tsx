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
  IconShieldCheck,
  IconTracker,
  IconWifi,
} from "@/components/Icons";

interface DetectionCardProps {
  log: ScanLog;
  analysis: AnalyzedDetection;
  isSafe: boolean;
  repeatCount?: number;
  onRequestMarkSafe: (mac: string, title: string) => void;
}

function CategoryIcon({
  category,
  isSafe,
}: {
  category: DetectionCategory;
  isSafe: boolean;
}) {
  if (isSafe) return <IconShieldCheck className="w-4 h-4" />;
  switch (category) {
    case "camera":
      return <IconCamera className="w-4 h-4" />;
    case "tracker":
      return <IconTracker className="w-4 h-4" />;
    case "stream":
      return <IconActivity className="w-4 h-4" />;
    case "wifi":
      return <IconWifi className="w-4 h-4" />;
    case "bluetooth":
      return <IconBluetooth className="w-4 h-4" />;
    default:
      return <IconAlertTriangle className="w-4 h-4" />;
  }
}

function getRiskStyles(risk: RiskLevel) {
  switch (risk) {
    case "urgent":
      return {
        iconBox: "bg-red-500/10 text-red-400 border-red-500/20",
        badge: "bg-red-500/10 text-red-400 border-red-500/25",
        dot: "bg-red-400",
      };
    case "check":
      return {
        iconBox: "bg-amber-500/10 text-amber-300 border-amber-500/20",
        badge: "bg-amber-500/10 text-amber-300 border-amber-500/25",
        dot: "bg-amber-400",
      };
    case "safe":
      return {
        iconBox: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
        dot: "bg-emerald-400",
      };
    default:
      return {
        iconBox: "bg-zinc-800/80 text-zinc-400 border-zinc-700/60",
        badge: "bg-zinc-800/80 text-zinc-400 border-zinc-700/60",
        dot: "bg-zinc-500",
      };
  }
}

function ProximityCompact({ distance }: { distance: DistanceEstimate }) {
  const barColor =
    distance.level === 4
      ? "bg-red-400"
      : distance.level === 3
        ? "bg-amber-400"
        : "bg-zinc-400";

  return (
    <div
      className="inline-flex items-center gap-2 text-xs text-zinc-400"
      title={`Perkiraan jarak: ${distance.label} (${distance.shortRange})`}
    >
      <div
        className="flex items-end gap-[2px] h-3"
        aria-label={`Jarak level ${distance.level} dari 4`}
      >
        {[1, 2, 3, 4].map((step) => {
          const h =
            step === 1
              ? "h-1"
              : step === 2
                ? "h-1.5"
                : step === 3
                  ? "h-2"
                  : "h-3";
          return (
            <span
              key={step}
              className={`w-[3px] rounded-[1px] ${h} ${
                step <= distance.level ? barColor : "bg-zinc-700/70"
              }`}
            />
          );
        })}
      </div>
      <span className="tabular-nums whitespace-nowrap">
        <span className="text-zinc-200">{distance.label}</span>
        <span className="text-zinc-500 ml-1">{distance.shortRange}</span>
      </span>
    </div>
  );
}

export function DetectionCard({
  log,
  analysis,
  isSafe,
  repeatCount = 1,
  onRequestMarkSafe,
}: DetectionCardProps) {
  const [expanded, setExpanded] = useState(false);

  const styles = getRiskStyles(analysis.risk);
  const canMarkSafe = !isSafe && hasTrackableMac(log.mac_address);

  return (
    <div className="transition-colors hover:bg-[#151922]/80">
      {/* Compact Primary Row */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setExpanded((prev) => !prev);
          }
        }}
        className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
      >
        {/* Left: Icon + Title + Single Concise Meta Line */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${styles.iconBox}`}
          >
            <CategoryIcon category={analysis.category} isSafe={isSafe} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-medium text-zinc-100 truncate">
                {analysis.title}
              </h3>
              {repeatCount > 1 && (
                <span
                  className="text-[11px] text-zinc-500 tabular-nums shrink-0"
                  title={`Terdeteksi ${repeatCount} kali`}
                >
                  {repeatCount}x
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 mt-0.5">
              <span className="text-zinc-400">{analysis.categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  analysis.origin?.isSuspiciousHardware
                    ? "text-red-400 font-medium"
                    : "truncate"
                }
              >
                {analysis.subtitle}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className="tabular-nums shrink-0"
                title={formatExactTime(log.created_at)}
              >
                {formatRelativeTime(log.created_at)}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Proximity + Risk Badge + Action + Expand Chevron */}
        <div className="flex items-center justify-between sm:justify-end gap-3 pl-12 sm:pl-0 shrink-0">
          {analysis.distance && !isSafe && (
            <ProximityCompact distance={analysis.distance} />
          )}

          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border whitespace-nowrap ${styles.badge}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />
            {analysis.riskLabel}
          </span>

          {canMarkSafe && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestMarkSafe(log.mac_address!, analysis.title);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-zinc-300 bg-zinc-800/70 border border-zinc-700/80 hover:bg-zinc-700/80 hover:text-white transition-colors whitespace-nowrap"
            >
              <IconCheck className="w-3 h-3" />
              Milik Saya
            </button>
          )}

          <IconChevronDown
            className={`w-4 h-4 text-zinc-500 transition-transform shrink-0 ${
              expanded ? "rotate-180 text-zinc-300" : ""
            }`}
          />
        </div>
      </div>

      {/* Expandable Concise Detail Panel */}
      {expanded && (
        <div className="px-4 sm:px-5 pb-4 pt-1 sm:pl-[68px]">
          <div className="rounded-lg bg-[#0C0F14] border border-zinc-800/90 p-3.5 space-y-3">
            <p className="text-xs text-zinc-300 leading-relaxed">
              {analysis.meaning}
            </p>

            {analysis.steps.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Saran
                </p>
                <ul className="space-y-1 text-xs text-zinc-400 leading-relaxed list-disc list-outside ml-4">
                  {analysis.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Quiet 1-line technical footer */}
            <div className="pt-2.5 border-t border-zinc-800/80 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-zinc-500">
              <span>ID: {log.mac_address || "-"}</span>
              {analysis.distance && <span>Sinyal: {analysis.distance.rssi} dBm</span>}
              {analysis.origin?.rawVendor && (
                <span>Pabrikan: {analysis.origin.rawVendor}</span>
              )}
              <span>Waktu: {formatExactTime(log.created_at)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
