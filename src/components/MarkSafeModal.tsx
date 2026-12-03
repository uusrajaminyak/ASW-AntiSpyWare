"use client";

import { useEffect, useState } from "react";
import { IconCheck, IconX } from "@/components/Icons";

interface MarkSafeModalProps {
  macAddress: string | null;
  detectionTitle: string;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (mac: string, customName: string) => void;
}

const PRESET_NAMES = [
  "Ponsel Pribadi",
  "Earphone / TWS",
  "Smartwatch",
  "Laptop / Tablet",
  "Wi-Fi Ruangan",
  "TV / Speaker Ruangan",
];

export function MarkSafeModal({
  macAddress,
  detectionTitle,
  isSubmitting,
  onClose,
  onConfirm,
}: MarkSafeModalProps) {
  const [selectedName, setSelectedName] = useState("Ponsel Pribadi");
  const [customInput, setCustomInput] = useState("");

  useEffect(() => {
    if (!macAddress) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [macAddress, isSubmitting, onClose]);

  if (!macAddress) return null;

  const finalName = (customInput.trim() || selectedName).trim();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-safe-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl bg-white border border-neutral-200 shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-neutral-100">
          <div>
            <h3
              id="mark-safe-title"
              className="text-base font-semibold text-neutral-900"
            >
              Tandai sebagai perangkat milik Anda
            </h3>
            <p className="text-sm text-neutral-500 mt-1">
              Sinyal dari perangkat ini tidak akan lagi memicu peringatan di
              dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="rounded-lg bg-neutral-50 border border-neutral-200/80 px-3.5 py-2.5">
            <p className="text-xs text-neutral-500">Temuan yang ditandai</p>
            <p className="text-sm font-medium text-neutral-900 mt-0.5">
              {detectionTitle}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-neutral-700 mb-2">
              Pilih jenis perangkat agar mudah diingat
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESET_NAMES.map((preset) => {
                const isSelected = !customInput && selectedName === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setSelectedName(preset);
                      setCustomInput("");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      isSelected
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="custom-device-name"
              className="block text-xs font-medium text-neutral-700 mb-1.5"
            >
              Atau tulis nama sendiri (opsional)
            </label>
            <input
              id="custom-device-name"
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Contoh: HP Budi, Wi-Fi Hotel Kamar 302"
              maxLength={48}
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10"
            />
          </div>

          <p className="text-xs text-neutral-500 leading-relaxed">
            Anda bisa membatalkan pilihan ini kapan saja melalui tab{" "}
            <span className="font-medium text-neutral-700">Perangkat Saya</span>.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-neutral-50 border-t border-neutral-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg text-sm font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-100 transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isSubmitting || !finalName}
            onClick={() => onConfirm(macAddress, finalName)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-neutral-900 hover:bg-neutral-800 transition-colors disabled:opacity-50"
          >
            <IconCheck className="w-4 h-4" />
            {isSubmitting ? "Menyimpan..." : "Simpan sebagai aman"}
          </button>
        </div>
      </div>
    </div>
  );
}
