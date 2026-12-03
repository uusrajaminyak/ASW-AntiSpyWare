export type RiskLevel = "urgent" | "check" | "info" | "safe";

export type DetectionCategory =
  | "camera"
  | "tracker"
  | "stream"
  | "wifi"
  | "bluetooth"
  | "other";

export interface ScanLog {
  id: string;
  created_at: string;
  threat_type: string;
  mac_address: string | null;
  location: string | null;
  details: string | null;
}

export interface SafeDevice {
  mac_address: string;
  device_name: string;
}

export interface DistanceEstimate {
  rssi: number;
  level: 1 | 2 | 3 | 4; // 4 = sangat dekat, 1 = jauh
  label: string;
  rangeText: string;
  plainHint: string;
}

export interface DeviceOriginInfo {
  title: string;
  summary: string;
  isSuspiciousHardware: boolean;
  rawVendor: string | null;
}

export interface AnalyzedDetection {
  category: DetectionCategory;
  categoryLabel: string;
  risk: RiskLevel;
  riskLabel: string;
  riskPriority: number; // higher = more urgent
  title: string;
  summary: string;
  whyFlagged: string;
  checkSteps: string[];
  distance: DistanceEstimate | null;
  origin: DeviceOriginInfo | null;
  cleanedDetails: string | null;
}
