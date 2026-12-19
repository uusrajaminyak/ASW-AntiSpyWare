#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEScan.h>
#include <BLEAdvertisedDevice.h>
#include <WiFiManager.h>
#include <WiFiClientSecure.h>
#include <esp_wifi.h>

// --- PENGATURAN SERVER ---
const char* serverName = "https://asw-anti-spy-ware.vercel.app/api/record-scan";

// --- DEFINISI PIN (SESUAI WIRING BREADBOARD) ---
#define IR_PIN        4
#define BUZZER_PIN    21
#define LED_NORMAL    19  // LED Biru
#define LED_ALERT     18  // LED Merah
#define BUTTON_PIN    15

// --- PARAMETER DETEKSI ---
const unsigned long scanInterval        = 5000;
const unsigned long multiClickThreshold = 800;
const unsigned long alertCooldownMs     = 60000;   // 60 detik untuk ancaman
const unsigned long infoCooldownMs      = 120000;  // 120 detik untuk Wi-Fi/BLE biasa
const unsigned long irCooldownMs        = 5000;
const int bleMinRssi                    = -75;
const int snifferMinRssi                = -68;     // Hanya pantau perangkat dalam ruangan
const uint32_t snifferByteThreshold     = 80000;   // ~80 KB dalam 3 detik (~210 kbps+)
const uint16_t snifferPktThreshold      = 120;     // Minimal 120 paket data besar

// --- VARIABEL SISTEM ---
unsigned long lastScanTime   = 0;
unsigned long lastIrSentTime = 0;
unsigned long alertLedUntil  = 0;
int currentMode     = 0;  // 0: Hybrid, 1: Mute, 2: Wi-Fi + Sniffer, 3: BLE Only
int activeScanPhase = 0;  // 0: Wi-Fi, 1: BLE, 2: Sniffer

uint8_t ownMac[6]      = {0};
uint8_t routerBssid[6] = {0};

// --- VARIABEL INTERUPSI TOMBOL ---
volatile int clickCount = 0;
volatile unsigned long lastClickTime    = 0;
volatile unsigned long lastDebounceTime = 0;

// --- STRUKTUR ANTREAN PENGIRIMAN (AMAN DARI KONFLIK RADIO BLE) ---
struct PendingEvent {
  char threatType[12];
  char mac[18];
  char details[96];
  bool triggerPhysicalAlarm;
};

#define MAX_PENDING 12
PendingEvent pendingQueue[MAX_PENDING];
int pendingCount = 0;

// --- CACHE ANTI-SPAM (DEDUPLIKASI) ---
struct CacheEntry {
  char mac[18];
  char threatType[12];
  int lastRssi;
  unsigned long lastSent;
  bool used;
};

#define CACHE_SIZE 32
CacheEntry reportCache[CACHE_SIZE];

// --- STRUKTUR SNIFFER PER-MAC ---
struct TrafficSlot {
  uint8_t mac[6];
  uint16_t packets;
  uint32_t totalBytes;
  int8_t peakRssi;
  bool used;
};

#define MAX_SNIFFER_SLOTS 16
TrafficSlot snifferTable[MAX_SNIFFER_SLOTS];
portMUX_TYPE snifferMux = portMUX_INITIALIZER_UNLOCKED;

// =========================================================================
// HELPER UTILITAS
// =========================================================================

void formatMac(const uint8_t* mac, char* outBuf) {
  snprintf(outBuf, 18, "%02X:%02X:%02X:%02X:%02X:%02X",
           mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
}

bool shouldReportDevice(const char* mac, const char* threatType, int rssi, bool isHighPriority) {
  unsigned long now = millis();
  unsigned long cooldown = isHighPriority ? alertCooldownMs : infoCooldownMs;
  int oldestIdx = 0;
  unsigned long oldestTime = now;

  for (int i = 0; i < CACHE_SIZE; i++) {
    if (reportCache[i].used &&
        strcmp(reportCache[i].mac, mac) == 0 &&
        strcmp(reportCache[i].threatType, threatType) == 0) {

      bool cooldownExpired = (now - reportCache[i].lastSent) >= cooldown;
      bool movedMuchCloser = (rssi != 0) && ((rssi - reportCache[i].lastRssi) >= 10);

      if (cooldownExpired || movedMuchCloser) {
        reportCache[i].lastSent = now;
        reportCache[i].lastRssi = rssi;
        return true;
      }
      return false;
    }
    if (!reportCache[i].used) {
      oldestIdx = i;
      oldestTime = 0;
    } else if (oldestTime != 0 && reportCache[i].lastSent < oldestTime) {
      oldestTime = reportCache[i].lastSent;
      oldestIdx = i;
    }
  }

  // Simpan entri baru ke slot kosong atau paling lama
  strncpy(reportCache[oldestIdx].mac, mac, 17);
  reportCache[oldestIdx].mac[17] = '\0';
  strncpy(reportCache[oldestIdx].threatType, threatType, 11);
  reportCache[oldestIdx].threatType[11] = '\0';
  reportCache[oldestIdx].lastRssi = rssi;
  reportCache[oldestIdx].lastSent = now;
  reportCache[oldestIdx].used = true;
  return true;
}

void enqueueEvent(const char* threatType, const char* mac, const char* details, bool alarm) {
  if (pendingCount >= MAX_PENDING) return;
  strncpy(pendingQueue[pendingCount].threatType, threatType, 11);
  pendingQueue[pendingCount].threatType[11] = '\0';
  strncpy(pendingQueue[pendingCount].mac, mac, 17);
  pendingQueue[pendingCount].mac[17] = '\0';
  strncpy(pendingQueue[pendingCount].details, details, 95);
  pendingQueue[pendingCount].details[95] = '\0';
  pendingQueue[pendingCount].triggerPhysicalAlarm = alarm;
  pendingCount++;
}

// =========================================================================
// INTERRUPT & CALLBACK
// =========================================================================

void IRAM_ATTR handleButtonPress() {
  unsigned long currentTime = millis();
  if (currentTime - lastDebounceTime > 200) {
    clickCount++;
    lastClickTime = currentTime;
    lastDebounceTime = currentTime;
  }
}

void wifiSnifferCallback(void* buf, wifi_promiscuous_pkt_type_t type) {
  if (type != WIFI_PKT_DATA) return;

  const wifi_promiscuous_pkt_t* ppkt = (wifi_promiscuous_pkt_t*)buf;
  int pktLen = ppkt->rx_ctrl.sig_len;
  int rssi   = ppkt->rx_ctrl.rssi;

  // Abaikan paket kontrol kecil (< 350 byte) dan sinyal jauh
  if (pktLen < 350 || rssi < snifferMinRssi) return;

  const uint8_t* payload = ppkt->payload;
  // Addr2 (byte 10..15) adalah MAC Address pengirim (Transmitter)
  const uint8_t* txMac = payload + 10;

  // Abaikan trafik dari ESP32 sendiri atau dari Router utama (hindari false positive download biasa)
  if (memcmp(txMac, ownMac, 6) == 0) return;
  if (memcmp(txMac, routerBssid, 6) == 0) return;

  portENTER_CRITICAL(&snifferMux);
  int emptySlot = -1;
  for (int i = 0; i < MAX_SNIFFER_SLOTS; i++) {
    if (snifferTable[i].used && memcmp(snifferTable[i].mac, txMac, 6) == 0) {
      snifferTable[i].packets++;
      snifferTable[i].totalBytes += pktLen;
      if (rssi > snifferTable[i].peakRssi) snifferTable[i].peakRssi = (int8_t)rssi;
      portEXIT_CRITICAL(&snifferMux);
      return;
    }
    if (!snifferTable[i].used && emptySlot == -1) {
      emptySlot = i;
    }
  }
  if (emptySlot != -1) {
    memcpy(snifferTable[emptySlot].mac, txMac, 6);
    snifferTable[emptySlot].packets    = 1;
    snifferTable[emptySlot].totalBytes = pktLen;
    snifferTable[emptySlot].peakRssi   = (int8_t)rssi;
    snifferTable[emptySlot].used       = true;
  }
  portEXIT_CRITICAL(&snifferMux);
}

// =========================================================================
// AKTUATOR & JARINGAN
// =========================================================================

void triggerAlarm() {
  if (currentMode == 1) return;
  digitalWrite(LED_NORMAL, LOW);
  digitalWrite(LED_ALERT, HIGH);
  alertLedUntil = millis() + 1500;

  digitalWrite(BUZZER_PIN, HIGH);
  delay(60);
  digitalWrite(BUZZER_PIN, LOW);
}

void updateStatusLeds() {
  if (currentMode == 1) {
    // Mode Mute: kedua LED mati agar jelas sedang pause
    digitalWrite(LED_NORMAL, LOW);
    digitalWrite(LED_ALERT, LOW);
    return;
  }
  if (millis() < alertLedUntil) {
    digitalWrite(LED_NORMAL, LOW);
    digitalWrite(LED_ALERT, HIGH);
  } else {
    digitalWrite(LED_NORMAL, HIGH);
    digitalWrite(LED_ALERT, LOW);
  }
}

void kirimDataKeServer(const char* threatType, const char* macAddress, const char* details) {
  if (currentMode == 1) return;

  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    unsigned long startWait = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - startWait < 3000) {
      delay(100);
    }
  }

  if (WiFi.status() == WL_CONNECTED) {
    WiFiClientSecure client;
    client.setInsecure();

    HTTPClient http;
    http.setTimeout(5000);
    http.begin(client, serverName);
    http.addHeader("Content-Type", "application/json");

    StaticJsonDocument<256> doc;
    doc["threat_type"] = threatType;
    doc["mac_address"] = macAddress;
    doc["details"]     = details;

    String requestBody;
    serializeJson(doc, requestBody);

    int httpResponseCode = http.POST(requestBody);
    if (httpResponseCode > 0) {
      Serial.printf("=> Terkirim [%s | %s] (HTTP %d)\n", threatType, macAddress, httpResponseCode);
    } else {
      Serial.printf("=> Gagal kirim [%s]: Error %d\n", threatType, httpResponseCode);
    }
    http.end();
  }
}

void flushPendingQueue() {
  for (int i = 0; i < pendingCount; i++) {
    if (pendingQueue[i].triggerPhysicalAlarm) {
      triggerAlarm();
    }
    kirimDataKeServer(pendingQueue[i].threatType, pendingQueue[i].mac, pendingQueue[i].details);
    delay(80);
  }
  pendingCount = 0;
}

// =========================================================================
// FASE PEMINDAIAN
// =========================================================================

void runWiFiScan() {
  Serial.println("\n[SCAN] Memindai Wi-Fi (Omni-Scan)...");
  int jumlahWiFi = WiFi.scanNetworks(false, true);

  if (jumlahWiFi > 0) {
    for (int i = 0; i < jumlahWiFi; ++i) {
      String namaWiFi = WiFi.SSID(i);
      String macStr   = WiFi.BSSIDstr(i);
      int rssi        = WiFi.RSSI(i);

      bool isHidden = (namaWiFi.length() == 0 || namaWiFi == "<hidden>");

      // Abaikan Wi-Fi publik yang sangat jauh agar tidak memenuhi log
      if (!isHidden && rssi < -80) continue;

      if (!shouldReportDevice(macStr.c_str(), "WIFI", rssi, isHidden)) continue;

      char detailBuf[96];
      if (isHidden) {
        Serial.printf("ANCAMAN: Hidden Wi-Fi [%s] (%d dBm)\n", macStr.c_str(), rssi);
        snprintf(detailBuf, sizeof(detailBuf), "Hidden SSID (%d dBm)", rssi);
        enqueueEvent("WIFI", macStr.c_str(), detailBuf, true);
      } else {
        Serial.printf("Wi-Fi Terlihat: %s (%d dBm)\n", namaWiFi.c_str(), rssi);
        snprintf(detailBuf, sizeof(detailBuf), "SSID: %s (%d dBm)", namaWiFi.c_str(), rssi);
        enqueueEvent("WIFI", macStr.c_str(), detailBuf, false);
      }
    }
  }
  WiFi.scanDelete();
  flushPendingQueue();
}

void runBLEScan() {
  Serial.println("\n[SCAN] Memindai Bluetooth (Tracker & Omni-Scan)...");
  BLEScan* pBLEScan = BLEDevice::getScan();
  pBLEScan->setActiveScan(true);
  pBLEScan->setInterval(100);
  pBLEScan->setWindow(99);

  BLEScanResults foundDevices = pBLEScan->start(3, false);
  int jumlahBLE = foundDevices.getCount();
  Serial.printf("Total %d perangkat BLE tertangkap.\n", jumlahBLE);

  // Kumpulkan ke antrean dulu, JANGAN kirim HTTPS saat BLE masih memegang RAM & radio
  for (int i = 0; i < jumlahBLE; i++) {
    BLEAdvertisedDevice device = foundDevices.getDevice(i);
    int rssi = device.getRSSI();
    if (rssi < bleMinRssi) continue;

    String macStr = String(device.getAddress().toString().c_str());
    macStr.toUpperCase();
    String bleName = device.haveName() ? String(device.getName().c_str()) : "";

    bool isTracker = false;
    const char* trackerLabel = "";

    // 1. Cek Service UUID pelacak khusus (SmartTag & Tile)
    if (device.haveServiceUUID()) {
      if (device.isAdvertisingService(BLEUUID((uint16_t)0xFD5A))) {
        isTracker = true;
        trackerLabel = "Indikasi Pelacak Lokasi Samsung";
      } else if (device.isAdvertisingService(BLEUUID((uint16_t)0xFEED))) {
        isTracker = true;
        trackerLabel = "Indikasi Pelacak Lokasi Tile";
      }
    }

    // 2. Cek Manufacturer Data Apple Find My / AirTag (0x004C + Continuity Type 0x12, Len 0x19)
    if (!isTracker && device.haveManufacturerData()) {
      std::string mfg = device.getManufacturerData();
      if (mfg.length() >= 4) {
        uint8_t b0 = (uint8_t)mfg[0];
        uint8_t b1 = (uint8_t)mfg[1];
        uint16_t mfgId = ((uint16_t)b1 << 8) | b0;

        if (mfgId == 0x004C && (uint8_t)mfg[2] == 0x12 && (uint8_t)mfg[3] == 0x19) {
          isTracker = true;
          trackerLabel = "Indikasi Pelacak Lokasi Apple";
        }
      }
    }

    char detailBuf[96];
    if (isTracker) {
      if (shouldReportDevice(macStr.c_str(), "TRACKER", rssi, true)) {
        Serial.printf("ANCAMAN PELACAK: %s [%s] (%d dBm)\n", trackerLabel, macStr.c_str(), rssi);
        snprintf(detailBuf, sizeof(detailBuf), "%s (%d dBm)", trackerLabel, rssi);
        enqueueEvent("TRACKER", macStr.c_str(), detailBuf, true);
      }
    } else if (bleName.length() == 0) {
      // Hanya alarm fisik untuk perangkat anonim yang SANGAT dekat (> -62 dBm)
      bool veryClose = (rssi > -62);
      if (shouldReportDevice(macStr.c_str(), "BLE", rssi, veryClose)) {
        snprintf(detailBuf, sizeof(detailBuf), "Unnamed Device (%d dBm)", rssi);
        enqueueEvent("BLE", macStr.c_str(), detailBuf, veryClose);
      }
    } else {
      if (shouldReportDevice(macStr.c_str(), "BLE", rssi, false)) {
        snprintf(detailBuf, sizeof(detailBuf), "Nama: %s (%d dBm)", bleName.c_str(), rssi);
        enqueueEvent("BLE", macStr.c_str(), detailBuf, false);
      }
    }
  }

  // Bersihkan memori BLE sepenuhnya sebelum radio kembali dipakai Wi-Fi HTTPS
  pBLEScan->clearResults();
  delay(250);
  flushPendingQueue();
}

void runTrafficSniffer() {
  Serial.println("\n[SNIFFER] Memantau lonjakan upload / streaming video (3 detik)...");

  // Perbarui BSSID router aktif agar trafik download normal dari router diabaikan
  uint8_t* currentBssid = WiFi.BSSID();
  if (currentBssid != nullptr) {
    memcpy(routerBssid, currentBssid, 6);
  }

  portENTER_CRITICAL(&snifferMux);
  memset(snifferTable, 0, sizeof(snifferTable));
  portEXIT_CRITICAL(&snifferMux);

  wifi_promiscuous_filter_t filter = { .filter_mask = WIFI_PROMIS_FILTER_MASK_DATA };
  esp_wifi_set_promiscuous_filter(&filter);
  esp_wifi_set_promiscuous_rx_cb(&wifiSnifferCallback);
  esp_wifi_set_promiscuous(true);

  unsigned long startSniff = millis();
  while (millis() - startSniff < 3000) {
    // Tetap pantau tombol jika user ingin Mute di tengah sniffing
    if (clickCount > 0) break;
    delay(50);
  }

  esp_wifi_set_promiscuous(false);
  esp_wifi_set_promiscuous_rx_cb(NULL);
  delay(150);

  // Evaluasi perangkat yang mengirim data agresif
  for (int i = 0; i < MAX_SNIFFER_SLOTS; i++) {
    if (!snifferTable[i].used) continue;

    if (snifferTable[i].packets >= snifferPktThreshold &&
        snifferTable[i].totalBytes >= snifferByteThreshold) {

      char macBuf[18];
      formatMac(snifferTable[i].mac, macBuf);
      int rssi = snifferTable[i].peakRssi;
      uint32_t kb = snifferTable[i].totalBytes / 1024;

      if (shouldReportDevice(macBuf, "SNIFFER", rssi, true)) {
        Serial.printf("ANCAMAN STREAMING: %s mengirim %u KB / %u paket (%d dBm)\n",
                      macBuf, kb, snifferTable[i].packets, rssi);
        char detailBuf[96];
        snprintf(detailBuf, sizeof(detailBuf),
                 "Aktivitas Transfer Data Tinggi: %u KB (%d dBm)", kb, rssi);
        enqueueEvent("SNIFFER", macBuf, detailBuf, true);
      }
    }
  }

  flushPendingQueue();
}

// =========================================================================
// KONTROL MODE & SETUP
// =========================================================================

void processButtonClicks(int clicks) {
  if (clicks == 1) {
    currentMode = (currentMode == 1) ? 0 : 1;
    Serial.println(currentMode == 1
                   ? "\n>>> MODE: PAUSE / MUTE"
                   : "\n>>> MODE: HYBRID (Wi-Fi + BLE + Sniffer)");
  } else if (clicks == 2) {
    currentMode = 2;
    activeScanPhase = 0;
    Serial.println("\n>>> MODE: WI-FI + SNIFFER ONLY");
  } else if (clicks >= 3) {
    currentMode = 3;
    Serial.println("\n>>> MODE: BLE TRACKER ONLY");
  }

  for (int i = 0; i < clicks; i++) {
    digitalWrite(BUZZER_PIN, HIGH);
    delay(90);
    digitalWrite(BUZZER_PIN, LOW);
    delay(90);
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(IR_PIN, INPUT_PULLUP);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_NORMAL, OUTPUT);
  pinMode(LED_ALERT, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);

  attachInterrupt(digitalPinToInterrupt(BUTTON_PIN), handleButtonPress, FALLING);

  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(LED_NORMAL, HIGH);
  digitalWrite(LED_ALERT, LOW);

  WiFiManager wm;
  Serial.println("Mencoba terhubung ke Wi-Fi tersimpan...");
  bool res = wm.autoConnect("Privacy_Scanner_Setup");
  if (!res) {
    Serial.println("Gagal terhubung dan timeout, restart...");
    ESP.restart();
  }

  WiFi.macAddress(ownMac);
  uint8_t* bssid = WiFi.BSSID();
  if (bssid != nullptr) memcpy(routerBssid, bssid, 6);

  Serial.println("\nWi-Fi Terhubung!");
  BLEDevice::init("");
  Serial.println("Modul BLE Aktif!");
  Serial.println("Sistem Siap! Mode: HYBRID (Wi-Fi + BLE + Sniffer)");
}

void loop() {
  updateStatusLeds();

  // --- 1. CEK TOMBOL MULTI-KLIK ---
  if (clickCount > 0 && (millis() - lastClickTime) > multiClickThreshold) {
    int savedClicks = clickCount;
    clickCount = 0;
    processButtonClicks(savedClicks);
  }

  if (currentMode == 1) {
    delay(20);
    return;
  }

  // --- 2. SENSOR OPTIK (DENGAN FILTER GLITCH 80ms & NON-BLOCKING COOLDOWN) ---
  if (digitalRead(IR_PIN) == LOW && (millis() - lastIrSentTime > irCooldownMs)) {
    delay(80);
    if (digitalRead(IR_PIN) == LOW) {
      lastIrSentTime = millis();
      triggerAlarm();
      Serial.println("ANCAMAN OPTIK: Pantulan Lensa / IR Terdeteksi!");
      kirimDataKeServer("OPTIK", "-", "Pantulan inframerah terdeteksi");
    }
  }

  // --- 3. PENJADWALAN PEMINDAI SINYAL ---
  if (millis() - lastScanTime >= scanInterval) {
    if (currentMode == 0) {
      // Hybrid: bergantian Wi-Fi -> BLE -> Sniffer
      if (activeScanPhase == 0) {
        runWiFiScan();
        activeScanPhase = 1;
      } else if (activeScanPhase == 1) {
        runBLEScan();
        activeScanPhase = 2;
      } else {
        runTrafficSniffer();
        activeScanPhase = 0;
      }
    } else if (currentMode == 2) {
      // Wi-Fi + Sniffer Only
      if (activeScanPhase == 0) {
        runWiFiScan();
        activeScanPhase = 1;
      } else {
        runTrafficSniffer();
        activeScanPhase = 0;
      }
    } else if (currentMode == 3) {
      // BLE Only
      runBLEScan();
    }

    lastScanTime = millis();
  }
}