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
      <div className="rounded-xl bg-[#11141B] border border-zinc-800 px-6 py-12 text-center">
        <div className="w-10 h-10 rounded-full bg-zinc-800/80 text-zinc-400 flex items-center justify-center mx-auto mb-3">
          <IconDevice className="w-4 h-4" />
        </div>
        <h3 className="text-sm font-medium text-zinc-200">
          Belum ada perangkat tersimpan
        </h3>
        <p className="text-xs text-zinc-500 mt-1">
          Klik tombol Milik Saya pada hasil pemindaian untuk menyimpannya di sini.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-[#11141B] border border-zinc-800 overflow-hidden divide-y divide-zinc-800/80">
      {devices.map((device) => {
        const isConfirming = confirmMac === device.mac_address;
        const isRemoving = removingMac === device.mac_address;

        return (
          <div
            key={device.mac_address}
            className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <IconShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-100 truncate">
                  {device.device_name}
                </p>
                <p className="text-xs text-zinc-500 font-mono mt-0.5">
                  {device.mac_address}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              {isConfirming ? (
                <>
                  <span className="text-xs text-zinc-400 mr-1">Hapus?</span>
                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={async () => {
                      setRemovingMac(device.mac_address);
                      await onRemove(device.mac_address);
                      setRemovingMac(null);
                      setConfirmMac(null);
                    }}
                    className="px-2.5 py-1 rounded-md text-xs font-medium text-white bg-red-600 hover:bg-red-500 transition-colors disabled:opacity-50"
                  >
                    {isRemoving ? "..." : "Ya"}
                  </button>
                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={() => setConfirmMac(null)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-300 bg-zinc-800 hover:bg-zinc-700 transition-colors"
                  >
                    Batal
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmMac(device.mac_address)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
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
