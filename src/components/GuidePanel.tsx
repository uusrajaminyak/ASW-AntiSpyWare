"use client";

import { IconX } from "@/components/Icons";

interface GuidePanelProps {
  onClose: () => void;
}

export function GuidePanel({ onClose }: GuidePanelProps) {
  return (
    <section
      aria-label="Panduan membaca dashboard"
      className="rounded-xl bg-white border border-neutral-200 shadow-xs overflow-hidden"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-neutral-100 bg-neutral-50/70">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">
            Panduan Singkat untuk Pengguna
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Penjelasan sederhana tanpa istilah teknis agar Anda tahu apa yang
            perlu dilakukan.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panduan"
          className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 transition-colors"
        >
          <IconX className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
        {/* Column 1: Arti Label */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            1. Arti Tingkat Prioritas
          </h3>
          <ul className="space-y-2.5">
            <li className="flex items-start gap-2.5">
              <span className="mt-1 w-2 h-2 rounded-full bg-red-600 shrink-0" />
              <p className="text-xs text-neutral-600 leading-relaxed">
                <span className="font-semibold text-neutral-900">
                  Periksa segera:
                </span>{" "}
                Ditemukan sinyal yang sangat mirip kamera tersembunyi, alat
                pelacak, atau Wi-Fi rahasia. Ikuti langkah pengecekan di kartu.
              </p>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-1 w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <p className="text-xs text-neutral-600 leading-relaxed">
                <span className="font-semibold text-neutral-900">
                  Perlu dicek:
                </span>{" "}
                Ada sinyal Wi-Fi atau Bluetooth cukup dekat. Sering kali ini
                hanya gadget milik Anda, TV, atau speaker ruangan.
              </p>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-1 w-2 h-2 rounded-full bg-neutral-400 shrink-0" />
              <p className="text-xs text-neutral-600 leading-relaxed">
                <span className="font-semibold text-neutral-900">
                  Informasi:
                </span>{" "}
                Sinyal berada agak jauh (kemungkinan dari kamar sebelah atau
                luar ruangan).
              </p>
            </li>
          </ul>
        </div>

        {/* Column 2: Arti Jarak */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            2. Cara Membaca Perkiraan Jarak
          </h3>
          <p className="text-xs text-neutral-600 leading-relaxed">
            Semakin penuh batang indikator jarak, semakin dekat sumber sinyal
            tersebut dengan alat pemindai:
          </p>
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-neutral-800">
                4 batang — Sangat dekat
              </span>
              <span className="text-neutral-500 tabular-nums">0–1 meter</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-neutral-800">
                3 batang — Dekat
              </span>
              <span className="text-neutral-500 tabular-nums">1–3 meter</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-neutral-800">
                2 batang — Agak jauh
              </span>
              <span className="text-neutral-500 tabular-nums">3–10 meter</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-neutral-800">
                1 batang — Jauh
              </span>
              <span className="text-neutral-500 tabular-nums">&gt; 10 meter</span>
            </div>
          </div>
        </div>

        {/* Column 3: FAQ */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            3. Pertanyaan Umum
          </h3>
          <div className="space-y-2.5 text-xs text-neutral-600 leading-relaxed">
            <div>
              <p className="font-semibold text-neutral-900">
                Apakah semua daftar di sini pasti kamera pengintai?
              </p>
              <p className="mt-0.5">
                Tidak. Alat pemindai mendeteksi semua sinyal di sekitar,
                termasuk ponsel, jam pintar, earphone, dan Wi-Fi hotel.
              </p>
            </div>
            <div>
              <p className="font-semibold text-neutral-900">
                Bagaimana agar perangkat saya tidak muncul lagi?
              </p>
              <p className="mt-0.5">
                Klik tombol{" "}
                <span className="font-medium text-neutral-800">
                  Ini Milik Saya
                </span>{" "}
                pada kartu tersebut. Sistem akan mengingatnya sebagai perangkat
                aman.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
