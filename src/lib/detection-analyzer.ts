import type {
  AnalyzedDetection,
  DeviceOriginInfo,
  DistanceEstimate,
  RiskLevel,
  ScanLog,
} from "@/types/scan";

export function formatRelativeTime(dateStr: string): string {
  const now = new Date();
  const then = new Date(dateStr);
  const diffMs = now.getTime() - then.getTime();
  if (Number.isNaN(diffMs)) return "-";

  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);

  if (diffSec < 45) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  if (diffHr < 24) return `${diffHr} jam lalu`;

  return then.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatExactTime(dateStr: string): string {
  const then = new Date(dateStr);
  if (Number.isNaN(then.getTime())) return "-";
  return then.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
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
      rangeText: "Sekitar 0–1 meter",
      plainHint: "Kemungkinan berada tepat di dekat Anda atau di dalam barang bawaan.",
    };
  }
  if (rssi >= -70) {
    return {
      rssi,
      level: 3,
      label: "Dekat",
      rangeText: "Sekitar 1–3 meter",
      plainHint: "Kemungkinan masih berada di dalam ruangan yang sama.",
    };
  }
  if (rssi >= -85) {
    return {
      rssi,
      level: 2,
      label: "Agak jauh",
      rangeText: "Sekitar 3–10 meter",
      plainHint: "Bisa berasal dari sudut ruangan lain atau ruangan sebelah.",
    };
  }
  return {
    rssi,
    level: 1,
    label: "Jauh",
    rangeText: "Lebih dari 10 meter",
    plainHint: "Kemungkinan besar berasal dari luar ruangan atau tetangga.",
  };
}

function extractEmbeddedVendor(details: string | null): string | null {
  if (!details) return null;
  const match = details.match(/\[Vendor:\s*([^\]]+)\]/i);
  return match ? match[1].trim() : null;
}

function stripMetadataTags(details: string | null): string | null {
  if (!details) return null;
  return details
    .replace(/\[AMAN\s*-\s*[^\]]+\]\s*/gi, "")
    .replace(/\[Vendor:\s*[^\]]+\]\s*/gi, "")
    .trim();
}

export function analyzeDeviceOrigin(
  mac: string | null,
  details: string | null,
): DeviceOriginInfo | null {
  if (!mac || mac === "-") return null;

  const embeddedVendor = extractEmbeddedVendor(details);
  const lowerEmbedded = embeddedVendor?.toLowerCase() ?? "";

  // Cek apakah vendor dari API atau OUI lokal termasuk papan sirkuit rakitan (DIY)
  const isEmbeddedDiy =
    lowerEmbedded.includes("espressif") ||
    lowerEmbedded.includes("raspberry") ||
    lowerEmbedded.includes("arduino") ||
    lowerEmbedded.includes("ai-thinker");

  if (isEmbeddedDiy && embeddedVendor) {
    return {
      title: "Perangkat elektronik rakitan",
      summary:
        "Sinyal ini berasal dari komponen sirkuit rakitan (bukan produk bermerek umum). Komponen jenis ini sering dipakai untuk merakit kamera atau alat pemantau buatan sendiri.",
      isSuspiciousHardware: true,
      rawVendor: embeddedVendor,
    };
  }

  // Deteksi alamat acak (fitur privasi bawaan ponsel/jam pintar modern)
  if (/^[0-9A-Fa-f][26aAeE][:-]/.test(mac) && !embeddedVendor) {
    return {
      title: "Kemungkinan ponsel atau jam pintar",
      summary:
        "Pola sinyalnya mirip dengan ponsel modern, tablet, atau smartwatch yang secara otomatis menyamarkan identitasnya demi privasi.",
      isSuspiciousHardware: false,
      rawVendor: null,
    };
  }

  const prefix = mac.substring(0, 8).toUpperCase().replace(/-/g, ":");
  const ouiDatabase: Record<string, { name: string; diy: boolean }> = {
    "A4:C1:38": { name: "Espressif (Modul Rakitan)", diy: true },
    "24:62:AB": { name: "Espressif (Modul Rakitan)", diy: true },
    "B8:27:EB": { name: "Raspberry Pi (Mini Komputer Rakitan)", diy: true },
    "DC:A6:32": { name: "Raspberry Pi (Mini Komputer Rakitan)", diy: true },
    "00:1A:11": { name: "Google", diy: false },
    "04:52:F3": { name: "Intel", diy: false },
    "28:E3:47": { name: "Apple", diy: false },
  };

  const known = ouiDatabase[prefix];
  if (known) {
    if (known.diy) {
      return {
        title: "Perangkat elektronik rakitan",
        summary:
          "Sinyal ini berasal dari komponen sirkuit rakitan. Periksa sekitar Anda karena komponen ini kerap digunakan pada kamera tersembunyi rakitan.",
        isSuspiciousHardware: true,
        rawVendor: known.name,
      };
    }
    return {
      title: `Perangkat merek ${known.name}`,
      summary:
        "Teridentifikasi sebagai perangkat elektronik dari pabrikan resmi. Pastikan apakah ada barang merek ini di sekitar Anda.",
      isSuspiciousHardware: false,
      rawVendor: known.name,
    };
  }

  if (embeddedVendor) {
    return {
      title: `Perangkat bermerek ${embeddedVendor}`,
      summary:
        "Berasal dari produsen elektronik resmi. Jika Anda tidak mengenali barang tersebut di ruangan ini, tetap lakukan pengecekan singkat.",
      isSuspiciousHardware: false,
      rawVendor: embeddedVendor,
    };
  }

  return {
    title: "Perangkat elektronik umum",
    summary:
      "Bisa berupa TV pintar, speaker, router, atau perangkat rumah tangga lain. Jika di ruangan ini tidak ada benda elektronik tersebut, sebaiknya periksa lebih dekat.",
    isSuspiciousHardware: false,
    rawVendor: null,
  };
}

export function hasTrackableMac(mac: string | null): boolean {
  return Boolean(mac && mac.trim() !== "" && mac.trim() !== "-");
}

export function analyzeDetection(
  log: ScanLog,
  isSafe: boolean,
  safeDeviceName?: string,
): AnalyzedDetection {
  const distance = extractRssiDistance(log.details);
  const origin = analyzeDeviceOrigin(log.mac_address, log.details);
  const cleanedDetails = stripMetadataTags(log.details);

  if (isSafe) {
    return {
      category: mapTypeToCategory(log.threat_type),
      categoryLabel: mapCategoryLabel(mapTypeToCategory(log.threat_type)),
      risk: "safe",
      riskLabel: "Milik Anda",
      riskPriority: 0,
      title: safeDeviceName || "Perangkat Pribadi",
      summary:
        "Perangkat ini sudah Anda tandai sebagai milik pribadi sehingga tidak lagi dihitung sebagai peringatan.",
      whyFlagged: "Tercatat dalam daftar perangkat aman Anda.",
      checkSteps: [],
      distance,
      origin,
      cleanedDetails,
    };
  }

  const boostToUrgent = Boolean(origin?.isSuspiciousHardware);

  switch (log.threat_type) {
    case "OPTIK":
      return {
        category: "camera",
        categoryLabel: "Kamera & Lensa",
        risk: "urgent",
        riskLabel: "Periksa segera",
        riskPriority: 4,
        title: "Terdeteksi pantulan mirip lensa kamera",
        summary:
          "Sensor menangkap pantulan cahaya kecil yang polanya menyerupai lensa kamera tersembunyi.",
        whyFlagged:
          "Lensa kamera memantulkan cahaya secara khas meskipun ukurannya sangat kecil dan tersembunyi di balik benda biasa.",
        checkSteps: [
          "Redupkan atau matikan lampu ruangan agar pantulan lebih mudah terlihat.",
          "Nyalakan senter ponsel dan arahkan perlahan ke area mencurigakan (lubang sekrup, bingkai cermin, jam dinding, atau ventilasi).",
          "Perhatikan jika muncul titik pantulan kecil berwarna merah, biru, atau keunguan.",
        ],
        distance,
        origin,
        cleanedDetails,
      };

    case "SNIFFER":
      return {
        category: "stream",
        categoryLabel: "Transmisi Aktif",
        risk: "urgent",
        riskLabel: "Periksa segera",
        riskPriority: 4,
        title: "Terdeteksi pengiriman data video atau suara yang padat",
        summary:
          "Ada perangkat nirkabel di sekitar yang sedang mengirim data sangat aktif secara terus-menerus.",
        whyFlagged:
          "Aktivitas pengiriman data berkecepatan tinggi di ruangan yang sepi merupakan ciri khas kamera atau mikrofon yang sedang menyiarkan rekaman langsung.",
        checkSteps: [
          "Pastikan tidak ada ponsel, laptop, atau TV di ruangan yang sedang melakukan panggilan video atau streaming.",
          "Periksa benda elektronik yang tersambung ke listrik (adaptor charger, stopkontak, router tambahan, atau detektor asap).",
          "Jika menemukan perangkat asing yang mencurigakan, segera tutup lensanya atau cabut dayanya bila aman, lalu laporkan ke pengelola tempat.",
        ],
        distance,
        origin,
        cleanedDetails,
      };

    case "TRACKER": {
      const isApple = Boolean(log.details?.toLowerCase().includes("apple"));
      const isSamsung = Boolean(log.details?.toLowerCase().includes("samsung"));
      const brandLabel = isApple
        ? "Apple AirTag atau perangkat Apple"
        : isSamsung
          ? "Samsung SmartTag atau perangkat Samsung"
          : "alat pelacak lokasi";

      return {
        category: "tracker",
        categoryLabel: "Alat Pelacak",
        risk: "urgent",
        riskLabel: "Periksa segera",
        riskPriority: 4,
        title: "Terdeteksi sinyal alat pelacak lokasi",
        summary: `Alat menangkap sinyal dari ${brandLabel} yang biasa dipakai untuk melacak posisi benda atau seseorang.`,
        whyFlagged:
          "Pelacak berukuran koin ini bisa diselipkan diam-diam di tas, jaket, atau kendaraan tanpa disadari pemiliknya.",
        checkSteps: [
          "Pastikan terlebih dahulu sinyal ini bukan berasal dari iPhone, AirTag, atau SmartTag milik Anda sendiri.",
          "Jika Anda tidak membawa perangkat tersebut, periksa saku tas, koper, mantel, atau sudut kendaraan Anda.",
          "Jika ini memang barang milik Anda, tekan tombol 'Ini Milik Saya' agar tidak muncul peringatan lagi.",
        ],
        distance,
        origin,
        cleanedDetails,
      };
    }

    case "WIFI": {
      const isHidden =
        !log.details || log.details.toLowerCase().includes("hidden ssid");

      if (isHidden) {
        return {
          category: "wifi",
          categoryLabel: "Jaringan Wi-Fi",
          risk: "urgent",
          riskLabel: "Periksa segera",
          riskPriority: 3,
          title: "Ditemukan sinyal Wi-Fi tersembunyi",
          summary:
            "Ada perangkat di sekitar yang memancarkan jaringan Wi-Fi tetapi sengaja menyembunyikan namanya.",
          whyFlagged:
            "Sebagian kamera pengintai nirkabel menyembunyikan nama Wi-Fi agar tidak terlihat di daftar Wi-Fi ponsel biasa.",
          checkSteps: [
            "Perhatikan perkiraan jarak sinyal di bawah untuk mempersempit area pencarian.",
            "Periksa benda elektronik yang menghadap ke area pribadi (jam meja, stopkontak ganda, lampu tidur, atau hiasan dinding).",
            "Jika Anda berada di rumah sendiri dan memang menyembunyikan nama router Wi-Fi pribadi, tandai sebagai 'Ini Milik Saya'.",
          ],
          distance,
          origin,
          cleanedDetails,
        };
      }

      const match = (log.details ?? "").match(/SSID:\s*(.*?)\s*(?:\(|$)/i);
      const wifiName = match?.[1]?.trim() || "Tidak bernama";
      const isClose = distance && distance.level >= 3;
      const risk: RiskLevel = boostToUrgent
        ? "urgent"
        : isClose
          ? "check"
          : "info";

      return {
        category: "wifi",
        categoryLabel: "Jaringan Wi-Fi",
        risk,
        riskLabel:
          risk === "urgent"
            ? "Periksa segera"
            : risk === "check"
              ? "Perlu dicek"
              : "Informasi",
        riskPriority: risk === "urgent" ? 3 : risk === "check" ? 2 : 1,
        title: `Jaringan Wi-Fi "${wifiName}"`,
        summary: boostToUrgent
          ? "Jaringan Wi-Fi ini dipancarkan oleh perangkat rakitan yang perlu diwaspadai."
          : "Terdeteksi sinyal Wi-Fi aktif di sekitar ruangan. Umumnya ini router biasa, namun tetap perhatikan namanya.",
        whyFlagged:
          "Beberapa kamera tersembunyi menyamar dengan nama Wi-Fi acak atau nama perangkat rumah tangga (seperti Smart-TV) meski benda tersebut tidak ada di ruangan.",
        checkSteps: [
          `Cek apakah nama "${wifiName}" merupakan Wi-Fi resmi tempat Anda berada atau milik ruangan sebelah.`,
          "Waspadai jika namanya menyerupai perangkat tertentu (misal nama kamera atau TV) padahal tidak ada alat tersebut di ruangan ini.",
          "Jika ini Wi-Fi milik Anda atau tempat yang Anda kenal, tekan 'Ini Milik Saya'.",
        ],
        distance,
        origin,
        cleanedDetails,
      };
    }

    case "BLE": {
      const isUnnamed =
        !log.details || log.details.toLowerCase().includes("unnamed device");

      if (isUnnamed) {
        const isVeryClose = distance && distance.level >= 4;
        const risk: RiskLevel =
          boostToUrgent || isVeryClose ? "check" : "info";
        return {
          category: "bluetooth",
          categoryLabel: "Sinyal Bluetooth",
          risk: boostToUrgent ? "urgent" : risk,
          riskLabel: boostToUrgent
            ? "Periksa segera"
            : risk === "check"
              ? "Perlu dicek"
              : "Informasi",
          riskPriority: boostToUrgent ? 3 : risk === "check" ? 2 : 1,
          title: "Perangkat Bluetooth tanpa nama",
          summary:
            "Terdeteksi sinyal Bluetooth di sekitar Anda yang tidak menampilkan nama perangkat.",
          whyFlagged:
            "Banyak perangkat pribadi (earphone, smartwatch, ponsel) memancarkan sinyal Bluetooth tanpa nama, tetapi sebagian alat pelacak juga bekerja dengan cara serupa.",
          checkSteps: [
            "Cek apakah Anda sedang membawa earphone nirkabel (TWS), jam tangan pintar, atau ponsel dengan Bluetooth menyala.",
            "Jika jaraknya 'Sangat dekat' namun Anda tidak membawa aksesoris Bluetooth, periksa tas atau meja di sekitar Anda.",
            "Tekan 'Ini Milik Saya' jika Anda yakin ini berasal dari gadget pribadi Anda.",
          ],
          distance,
          origin,
          cleanedDetails,
        };
      }

      const matchBle = (log.details ?? "").match(/Nama:\s*(.*?)\s*(?:\(|$)/i);
      const bleName = matchBle?.[1]?.trim() || "Tidak diketahui";
      const risk: RiskLevel = boostToUrgent ? "urgent" : "check";

      return {
        category: "bluetooth",
        categoryLabel: "Sinyal Bluetooth",
        risk,
        riskLabel: risk === "urgent" ? "Periksa segera" : "Perlu dicek",
        riskPriority: risk === "urgent" ? 3 : 2,
        title: `Perangkat Bluetooth "${bleName}"`,
        summary:
          "Perangkat Bluetooth ini aktif memancarkan sinyal dari area sekitar Anda.",
        whyFlagged:
          "Sinyal Bluetooth biasanya berjarak pendek (dalam satu ruangan), sehingga besar kemungkinan alatnya berada cukup dekat.",
        checkSteps: [
          `Pastikan apakah "${bleName}" adalah speaker, TV, earphone, atau ponsel milik Anda atau orang di sekitar.`,
          "Jika nama perangkat terasa asing dan jaraknya dekat, lihat benda elektronik di sekitar ruangan.",
          "Jika ini perangkat Anda sendiri, tekan 'Ini Milik Saya' agar tersimpan aman.",
        ],
        distance,
        origin,
        cleanedDetails,
      };
    }

    default:
      return {
        category: "other",
        categoryLabel: "Sinyal Lainnya",
        risk: boostToUrgent ? "urgent" : "info",
        riskLabel: boostToUrgent ? "Periksa segera" : "Informasi",
        riskPriority: boostToUrgent ? 3 : 1,
        title: "Aktivitas sinyal tidak dikenal",
        summary:
          "Alat mencatat adanya aktivitas sinyal nirkabel yang belum masuk kategori utama.",
        whyFlagged:
          "Dicatat otomatis sebagai informasi tambahan untuk membantu pemantauan ruangan.",
        checkSteps: [
          "Jika Anda berada di tempat umum yang ramai, sinyal ini umumnya wajar.",
          "Jika berada di ruangan privat, perhatikan apakah sinyal tetap muncul saat perangkat lain dimatikan.",
        ],
        distance,
        origin,
        cleanedDetails,
      };
  }
}

function mapTypeToCategory(threatType: string): AnalyzedDetection["category"] {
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

function mapCategoryLabel(category: AnalyzedDetection["category"]): string {
  switch (category) {
    case "camera":
      return "Kamera & Lensa";
    case "tracker":
      return "Alat Pelacak";
    case "stream":
      return "Transmisi Aktif";
    case "wifi":
      return "Jaringan Wi-Fi";
    case "bluetooth":
      return "Sinyal Bluetooth";
    default:
      return "Sinyal Lainnya";
  }
}
