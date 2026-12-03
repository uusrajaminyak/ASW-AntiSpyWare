"use client";

import { useState } from "react";
import type { SafeDevice } from "@/types/scan";
import { IconDevice, IconShieldCheck, IconTrash } from "@/components/Icons";

interface SafeDevicesListProps {
  devices: SafeDevice[];
  onRemove: (mac: string) => Promise<void>;
}

export function SafeDevicesList({ devices, onRemove }: SafeDevicesListProps) {
  const [removingMac, setRemovingMac] = useState<string | null>(null);
  const [confirmMac, setConfirmMac] = useState<string | null>(null);

  if (devices.length === 0) {
    return (
      <div className="rounded-xl bg-white border border-neutral-200 px-6 py-12 text-center">
        <div className="w-11 h-11 rounded-full bg-neutral-100 text-neutral-500 flex items-center justify-center mx-auto mb-3">
          <IconDevice className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-neutral-900">
          Belum ada perangkat pribadi tersimpan
        </h3>
        <p className="text-xs text-neutral-500 mt-1.5 max-w-md mx-auto leading-relaxed">
          Saat Anda menandai sinyal sebagai{" "}
          <span className="font-medium text-neutral-700">Ini Milik Saya</span>{" "}
          pada hasil pemindaian, perangkat tersebut akan tersimpan di sini agar
          tidak memicu peringatan berulang.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white border border-neutral-200 overflow-hidden divide-y divide-neutral-100">
      <div className="px-5 py-3.5 bg-neutral-50/70">
        <p className="text-xs text-neutral-600">
          Perangkat di bawah ini dianggap aman dan tidak dihitung sebagai
          peringatan di ruangan Anda.
        </p>
      </div>

      {devices.map((device) => {
        const isConfirming = confirmMac === device.mac_address;
        const isRemoving = removingMac === device.mac_address;

        return (
          <div
            key={device.mac_address}
            className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <IconShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-neutral-900 truncate">
                  {device.device_name}
                </p>
                <p className="text-xs text-neutral-500 font-mono mt-0.5">
                  ID Perangkat: {device.mac_address}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              {isConfirming ? (
                <>
                  <span className="text-xs text-neutral-600 mr-1">
                    Hapus dari daftar aman?
                  </span>
                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={async () => {
                      setRemovingMac(device.mac_address);
                      await onRemove(device.mac_address);
                      setRemovingMac(null);
                      setConfirmMac(null);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    {isRemoving ? "Menghapus..." : "Ya, hapus"}
                  </button>
                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={() => setConfirmMac(null)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 transition-colors"
                  >
                    Batal
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmMac(device.mac_address)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 hover:text-red-700 hover:bg-red-50 border border-transparent hover:border-red-100 transition-colors"
                >
                  <IconTrash className="w-3.5 h-3.5" />
                  Hapus
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
