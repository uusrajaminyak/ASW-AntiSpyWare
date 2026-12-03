"use client";

import { IconX } from "@/components/Icons";

interface GuidePanelProps {
  onClose: () => void;
}

export function GuidePanel({ onClose }: GuidePanelProps) {
  return (
    <section
      aria-label="Panduan membaca dashboard"
      className="rounded-xl bg-[#11141B] border border-zinc-800 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-zinc-800/80">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Cara Membaca Hasil
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panduan"
          className="p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
        >
          <IconX className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
        <div className="space-y-2.5">
          <p className="font-medium text-zinc-200">Arti Status</p>
          <div className="space-y-2 text-zinc-400">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />
              <span>
                <strong className="text-zinc-200 font-medium">Bahaya</strong> —
                Mirip kamera, pelacak, atau alat rakitan.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              <span>
                <strong className="text-zinc-200 font-medium">Cek</strong> —
                Sinyal dekat yang belum dikenal.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-zinc-500 shrink-0" />
              <span>
                <strong className="text-zinc-200 font-medium">Normal</strong> —
                Router Wi-Fi biasa atau sinyal jauh.
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="font-medium text-zinc-200">Indikator Jarak</p>
          <div className="space-y-1.5 text-zinc-400 tabular-nums">
            <div className="flex justify-between">
              <span className="text-zinc-300">Sangat dekat (4 batang)</span>
              <span>&lt; 1 meter</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-300">Dekat (3 batang)</span>
              <span>1–3 meter</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-300">Agak jauh (2 batang)</span>
              <span>3–10 meter</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-300">Jauh (1 batang)</span>
              <span>&gt; 10 meter</span>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="font-medium text-zinc-200">Tips Singkat</p>
          <ul className="space-y-1.5 text-zinc-400 list-disc list-outside ml-3.5 leading-relaxed">
            <li>Klik baris mana saja untuk melihat penjelasan dan saran cek.</li>
            <li>
              Jika HP, earphone, atau Wi-Fi Anda ikut terdeteksi, klik{" "}
              <span className="text-zinc-200 font-medium">Milik Saya</span>.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
