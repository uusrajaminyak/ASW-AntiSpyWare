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
  "HP Pribadi",
  "Earphone / TWS",
  "Smartwatch",
  "Laptop",
  "Wi-Fi Rumah",
  "TV / Speaker",
];

export function MarkSafeModal({
  macAddress,
  detectionTitle,
  isSubmitting,
  onClose,
  onConfirm,
}: MarkSafeModalProps) {
  const [selectedName, setSelectedName] = useState("HP Pribadi");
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-safe-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl bg-[#11141B] border border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-zinc-800/80">
          <div>
            <h3
              id="mark-safe-title"
              className="text-sm font-semibold text-zinc-100"
            >
              Tandai sebagai milik Anda
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Sinyal dari <span className="text-zinc-200">{detectionTitle}</span>{" "}
              tidak akan lagi memicu peringatan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup dialog"
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div>
            <p className="text-xs text-zinc-400 mb-2">Label perangkat</p>
            <div className="flex flex-wrap gap-1.5">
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
                        ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                        : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-white"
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
              className="block text-xs text-zinc-400 mb-1.5"
            >
              Nama lain (opsional)
            </label>
            <input
              id="custom-device-name"
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Contoh: Wi-Fi Kamar"
              maxLength={48}
              className="w-full rounded-lg border border-zinc-800 bg-[#0A0C10] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-[#0D1016] border-t border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isSubmitting || !finalName}
            onClick={() => onConfirm(macAddress, finalName)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white transition-colors disabled:opacity-50"
          >
            <IconCheck className="w-3.5 h-3.5" />
            {isSubmitting ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </div>
    </div>
  );
}
