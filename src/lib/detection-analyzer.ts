import type {
  AnalyzedDetection,
  DetectionCategory,
  DeviceOriginInfo,
  DistanceEstimate,
  RiskLevel,
  ScanLog,
} from "@/types/scan";

const KNOWN_ROUTER_VENDORS = [
  "zte",
  "huawei",
  "fiberhome",
  "tp-link",
  "tplink",
  "d-link",
  "dlink",
  "tenda",
  "asus",
  "mikrotik",
  "nokia",
  "alcatel",
  "netgear",
  "linksys",
  "ubiquiti",
  "mercusys",
  "ruijie",
  "cisco",
  "h3c",
  "zyxel",
  "sagemcom",
  "technicolor",
  "arris",
  "totolink",
];

const DIY_HARDWARE_VENDORS = [
  "espressif",
  "raspberry",
  "arduino",
  "ai-thinker",
  "seeed",
];

export function getLocalDateKey(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "unknown";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isTodayDate(dateStr: string): boolean {
  return getLocalDateKey(dateStr) === getTodayDateKey();
}

export function formatDateHeading(dateKey: string): string {
  if (dateKey === "unknown") return "Tanggal tidak diketahui";
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday.toISOString());

  const formatted = date.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (dateKey === yesterdayKey) {
    return `Kemarin · ${formatted}`;
  }
  return formatted;
}

export function formatTodayLabel(): string {
  return new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatRelativeTime(dateStr: string): string {
  const now = new Date();
  const then = new Date(dateStr);
  const diffMs = now.getTime() - then.getTime();
  if (Number.isNaN(diffMs)) return "-";

  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);

  if (diffSec < 45) return "Baru saja";
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  if (diffHr < 24) return `${diffHr} jam lalu`;

  return then.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export function formatExactTime(dateStr: string): string {
  const then = new Date(dateStr);
  if (Number.isNaN(then.getTime())) return "-";
  return then.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function extractRssiDistance(
  details: string | null,
): DistanceEstimate | null {
  if (!details) return null;
  const match = details.match(/\((-?\d+)\s*dBm\)/i);
  if (!match) return null;

  const rssi = parseInt(match[1], 10);
  if (Number.isNaN(rssi)) return null;

  if (rssi >= -50) {
    return {
      rssi,
      level: 4,
      label: "Sangat dekat",
      shortRange: "< 1 m",
    };
  }
  if (rssi >= -70) {
    return {
      rssi,
      level: 3,
      label: "Dekat",
      shortRange: "1–3 m",
    };
  }
  if (rssi >= -85) {
    return {
      rssi,
      level: 2,
      label: "Agak jauh",
      shortRange: "3–10 m",
    };
  }
  return {
    rssi,
    level: 1,
    label: "Jauh",
    shortRange: "> 10 m",
  };
}

function extractEmbeddedVendor(details: string | null): string | null {
  if (!details) return null;
  const match = details.match(/\[Vendor:\s*([^\]]+)\]/i);
  return match ? match[1].trim() : null;
}

function cleanVendorName(raw: string): string {
  // Rapikan nama panjang seperti "zte corporation" -> "ZTE"
  const trimmed = raw
    .replace(/\b(corporation|corp\.?|co\.?,?\s*ltd\.?|inc\.?|technologies|technology|limited|electronics)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!trimmed) return raw;
  if (trimmed.length <= 4) return trimmed.toUpperCase();
  return trimmed
    .split(" ")
    .map((w) =>
      w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase(),
    )
    .join(" ");
}

export function analyzeDeviceOrigin(
  mac: string | null,
  details: string | null,
): DeviceOriginInfo | null {
  if (!mac || mac === "-") return null;

  const embeddedVendor = extractEmbeddedVendor(details);
  const lowerVendor = embeddedVendor?.toLowerCase() ?? "";

  if (
    embeddedVendor &&
    DIY_HARDWARE_VENDORS.some((kw) => lowerVendor.includes(kw))
  ) {
    return {
      shortLabel: `Alat rakitan (${cleanVendorName(embeddedVendor)})`,
      isSuspiciousHardware: true,
      isKnownRouter: false,
      rawVendor: embeddedVendor,
    };
  }

  if (
    embeddedVendor &&
    KNOWN_ROUTER_VENDORS.some((kw) => lowerVendor.includes(kw))
  ) {
    return {
      shortLabel: `Router ${cleanVendorName(embeddedVendor)}`,
      isSuspiciousHardware: false,
      isKnownRouter: true,
      rawVendor: embeddedVendor,
    };
  }

  // Randomized MAC (ponsel / smartwatch modern)
  if (/^[0-9A-Fa-f][26aAeE][:-]/.test(mac) && !embeddedVendor) {
    return {
      shortLabel: "Mirip ponsel / jam pintar",
      isSuspiciousHardware: false,
      isKnownRouter: false,
      rawVendor: null,
    };
  }

  const prefix = mac.substring(0, 8).toUpperCase().replace(/-/g, ":");
  const ouiDatabase: Record<string, { label: string; diy: boolean }> = {
    "A4:C1:38": { label: "Alat rakitan (Espressif)", diy: true },
    "24:62:AB": { label: "Alat rakitan (Espressif)", diy: true },
    "B8:27:EB": { label: "Alat rakitan (Raspberry Pi)", diy: true },
    "DC:A6:32": { label: "Alat rakitan (Raspberry Pi)", diy: true },
    "00:1A:11": { label: "Perangkat Google", diy: false },
    "04:52:F3": { label: "Perangkat Intel", diy: false },
    "28:E3:47": { label: "Perangkat Apple", diy: false },
  };

  const known = ouiDatabase[prefix];
  if (known) {
    return {
      shortLabel: known.label,
      isSuspiciousHardware: known.diy,
      isKnownRouter: false,
      rawVendor: known.label,
    };
  }

  if (embeddedVendor) {
    return {
      shortLabel: cleanVendorName(embeddedVendor),
      isSuspiciousHardware: false,
      isKnownRouter: false,
      rawVendor: embeddedVendor,
    };
  }

  return {
    shortLabel: "Elektronik umum",
    isSuspiciousHardware: false,
    isKnownRouter: false,
    rawVendor: null,
  };
}

export function hasTrackableMac(mac: string | null): boolean {
  return Boolean(mac && mac.trim() !== "" && mac.trim() !== "-");
}

function mapTypeToCategory(threatType: string): DetectionCategory {
  switch (threatType) {
    case "OPTIK":
      return "camera";
    case "TRACKER":
      return "tracker";
    case "SNIFFER":
      return "stream";
    case "WIFI":
      return "wifi";
    case "BLE":
      return "bluetooth";
    default:
      return "other";
  }
}

function mapCategoryLabel(category: DetectionCategory): string {
  switch (category) {
    case "camera":
      return "Kamera";
    case "tracker":
      return "Pelacak";
    case "stream":
      return "Transmisi";
    case "wifi":
      return "Wi-Fi";
    case "bluetooth":
      return "Bluetooth";
    default:
      return "Sinyal";
  }
}

export function analyzeDetection(
  log: ScanLog,
  isSafe: boolean,
  safeDeviceName?: string,
): AnalyzedDetection {
  const distance = extractRssiDistance(log.details);
  const origin = analyzeDeviceOrigin(log.mac_address, log.details);
  const category = mapTypeToCategory(log.threat_type);
  const categoryLabel = mapCategoryLabel(category);

  if (isSafe) {
    return {
      category,
      categoryLabel,
      risk: "safe",
      riskLabel: "Aman",
      riskPriority: 0,
      title: safeDeviceName || "Perangkat Pribadi",
      subtitle: "Sudah ditandai sebagai milik Anda",
      meaning: "Perangkat ini Anda tandai aman sehingga tidak memicu peringatan.",
      steps: [],
      distance,
      origin,
    };
  }

  const isDiy = Boolean(origin?.isSuspiciousHardware);

  switch (log.threat_type) {
    case "OPTIK":
      return {
        category: "camera",
        categoryLabel: "Kamera",
        risk: "urgent",
        riskLabel: "Bahaya",
        riskPriority: 4,
        title: "Pantulan mirip lensa kamera",
        subtitle: "Periksa area sekitar secara fisik",
        meaning:
          "Sensor menangkap pantulan cahaya kecil yang menyerupai lensa kamera tersembunyi.",
        steps: [
          "Matikan lampu ruangan lalu arahkan senter HP ke sudut mencurigakan.",
          "Cek lubang kecil pada cermin, jam dinding, stopkontak, atau ventilasi.",
        ],
        distance,
        origin,
      };

    case "SNIFFER":
      return {
        category: "stream",
        categoryLabel: "Transmisi",
        risk: "urgent",
        riskLabel: "Bahaya",
        riskPriority: 4,
        title: "Pengiriman data video / suara aktif",
        subtitle: "Aktivitas sinyal sangat padat di sekitar",
        meaning:
          "Ada perangkat yang terus-menerus mengirim data padat, mirip kamera atau mikrofon aktif.",
        steps: [
          "Pastikan tidak ada HP atau TV di ruangan yang sedang video call / streaming.",
          "Periksa benda yang tersambung listrik seperti adaptor, jam meja, atau detektor asap.",
        ],
        distance,
        origin,
      };

    case "TRACKER": {
      const isApple = Boolean(log.details?.toLowerCase().includes("apple"));
      const isSamsung = Boolean(log.details?.toLowerCase().includes("samsung"));
      const name = isApple
        ? "Pelacak Apple AirTag"
        : isSamsung
          ? "Pelacak Samsung SmartTag"
          : "Alat pelacak lokasi";

      return {
        category: "tracker",
        categoryLabel: "Pelacak",
        risk: "urgent",
        riskLabel: "Bahaya",
        riskPriority: 4,
        title: name,
        subtitle: origin?.shortLabel || "Sinyal pelacak lokasi terdeteksi",
        meaning:
          "Sinyal ini berasal dari alat pelacak yang bisa diselipkan diam-diam di tas atau kendaraan.",
        steps: [
          "Pastikan bukan AirTag, SmartTag, atau HP milik Anda sendiri.",
          "Jika bukan milik Anda, periksa saku tas, koper, atau bagian dalam kendaraan.",
        ],
        distance,
        origin,
      };
    }

    case "WIFI": {
      const isHidden =
        !log.details || log.details.toLowerCase().includes("hidden ssid");

      if (isHidden) {
        const isNearby = !distance || distance.level >= 3;
        const risk: RiskLevel = isDiy || isNearby ? "urgent" : "check";
        return {
          category: "wifi",
          categoryLabel: "Wi-Fi",
          risk,
          riskLabel: risk === "urgent" ? "Bahaya" : "Cek",
          riskPriority: risk === "urgent" ? 3 : 2,
          title: "Wi-Fi Tersembunyi",
          subtitle: origin?.shortLabel || "Nama jaringan disembunyikan",
          meaning: isNearby
            ? "Wi-Fi tanpa nama terdeteksi cukup dekat. Sebagian kamera rahasia menyembunyikan nama Wi-Fi-nya."
            : "Wi-Fi tanpa nama terdeteksi agak jauh — bisa dari ruangan sebelah atau HP orang lain.",
          steps: [
            "Periksa benda elektronik yang menghadap ruangan (jam, stopkontak, lampu).",
            "Jika ini Wi-Fi tersembunyi milik Anda sendiri, klik Milik Saya.",
          ],
          distance,
          origin,
        };
      }

      const match = (log.details ?? "").match(/SSID:\s*(.*?)\s*(?:\(|$)/i);
      const wifiName = match?.[1]?.trim() || "Tanpa Nama";

      // Router bermerek resmi (ZTE, Huawei, TP-Link, dll.) dianggap Normal agar tidak bikin panik
      let risk: RiskLevel = "normal";
      if (isDiy) {
        risk = "urgent";
      } else if (!origin?.isKnownRouter && distance && distance.level >= 4) {
        risk = "check";
      }

      const riskLabel =
        risk === "urgent" ? "Bahaya" : risk === "check" ? "Cek" : "Normal";

      return {
        category: "wifi",
        categoryLabel: "Wi-Fi",
        risk,
        riskLabel,
        riskPriority: risk === "urgent" ? 3 : risk === "check" ? 2 : 1,
        title: wifiName,
        subtitle: origin?.shortLabel || "Jaringan Wi-Fi sekitar",
        meaning: isDiy
          ? "Wi-Fi ini berasal dari papan sirkuit rakitan yang kerap dipakai untuk kamera buatan sendiri."
          : origin?.isKnownRouter
            ? "Kemungkinan besar ini router internet biasa di rumah atau ruangan sekitar."
            : "Sinyal Wi-Fi aktif di sekitar. Pastikan nama jaringan ini wajar dan bukan menyamar.",
        steps: isDiy
          ? [
              "Cari perangkat asing di sekitar ruangan sesuai jarak sinyal.",
              "Jika Anda sendiri yang menyalakan proyek mikrokontroler, klik Milik Saya.",
            ]
          : [
              "Abaikan jika ini Wi-Fi rumah, kos, hotel, atau tetangga.",
              "Klik Milik Saya bila ini router milik Anda agar masuk daftar aman.",
            ],
        distance,
        origin,
      };
    }

    case "BLE": {
      const isUnnamed =
        !log.details || log.details.toLowerCase().includes("unnamed device");
      const matchBle = (log.details ?? "").match(/Nama:\s*(.*?)\s*(?:\(|$)/i);
      const bleName = isUnnamed
        ? "Bluetooth Tanpa Nama"
        : matchBle?.[1]?.trim() || "Perangkat Bluetooth";

      const isVeryClose = Boolean(distance && distance.level >= 4);
      const risk: RiskLevel = isDiy ? "urgent" : isVeryClose ? "check" : "normal";
      const riskLabel =
        risk === "urgent" ? "Bahaya" : risk === "check" ? "Cek" : "Normal";

      return {
        category: "bluetooth",
        categoryLabel: "Bluetooth",
        risk,
        riskLabel,
        riskPriority: risk === "urgent" ? 3 : risk === "check" ? 2 : 1,
        title: bleName,
        subtitle: origin?.shortLabel || "Perangkat Bluetooth sekitar",
        meaning: isUnnamed
          ? "Sinyal Bluetooth tanpa nama — umumnya HP, earphone (TWS), atau smartwatch, namun bisa juga pelacak."
          : "Perangkat Bluetooth aktif di sekitar Anda.",
        steps: [
          "Pastikan bukan HP, earphone (TWS), smartwatch, atau speaker milik Anda.",
          "Jika jaraknya sangat dekat dan Anda tidak membawa perangkat tersebut, cek tas atau meja sekitar.",
        ],
        distance,
        origin,
      };
    }

    default:
      return {
        category: "other",
        categoryLabel: "Sinyal",
        risk: isDiy ? "urgent" : "normal",
        riskLabel: isDiy ? "Bahaya" : "Normal",
        riskPriority: isDiy ? 3 : 1,
        title: "Sinyal Tidak Dikenal",
        subtitle: origin?.shortLabel || "Aktivitas nirkabel",
        meaning: "Aktivitas sinyal nirkabel tambahan yang terekam sensor.",
        steps: [
          "Umumnya aman jika berada di tempat ramai.",
          "Pantau kembali jika muncul terus-menerus di ruangan sepi.",
        ],
        distance,
        origin,
      };
  }
}
