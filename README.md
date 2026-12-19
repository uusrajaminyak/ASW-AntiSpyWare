# ASW-AntiSpyWare

A portable privacy and counter-surveillance system combining an ESP32 hardware scanner with a real-time web monitoring dashboard to detect hidden cameras, wireless audio bugs, and Bluetooth tracking devices in a room.

Instead of displaying raw wireless logs that only security specialists can interpret, the system enriches each detection automatically and translates it into clear risk levels, estimated distance, and practical inspection steps.

---

## Hardware and Dashboard Preview

### ESP32 Scanner Prototype

![ESP32 Scanner Prototype](screenshots/Hardware.jpeg)

*Assembled ESP32 prototype featuring the IR/optical reflection sensor module, dual status and alert LEDs, mode-selection pushbutton, and active piezo buzzer.*

### Web Monitoring Dashboard

| Detection History and Threat Alerts | Trusted Device Management |
| :---: | :---: |
| ![Detection History](screenshots/Riwayat.jpeg) | ![Trusted Devices](screenshots/PerangkatSaya.jpeg) |

---

## How It Works

1. **Multi-Vector Scanning (ESP32):** A compact ESP32 scanner continuously sweeps the surrounding area for optical reflections, hidden Wi-Fi networks, Bluetooth trackers, and suspiciously heavy wireless data streams.
2. **Immediate Physical Alert:** When a high-priority signal is detected, the device triggers an onboard red LED and buzzer alert while queuing the event for upload.
3. **Automated Enrichment and Analysis (Web Backend):** Events are sent over HTTPS to the web application, which checks the device against the user's trusted device list, identifies the hardware manufacturer via MAC vendor lookup, and logs the event.
4. **Live Privacy Dashboard (Web Client):** Users monitor alerts in real time, review estimated proximity, mark their own phones or routers as safe, and browse past scans grouped by date.

---

## Core Capabilities

### Hardware Scanner (ESP32)
- **Optical / IR Lens Detection:** Monitors an infrared/optical sensor to flag potential hidden camera lens reflections.
- **Bluetooth Tracker Detection:** Identifies common personal tracking tags—including Apple AirTag / Find My, Samsung SmartTag, and Tile—as well as unnamed Bluetooth devices at very close range.
- **Hidden Wi-Fi Detection:** Scans for nearby access points, alerting on hidden SSIDs while logging nearby visible networks.
- **Active Streaming Traffic Sniffer:** Uses Wi-Fi promiscuous mode to detect nearby transmitters sending sustained high-volume data bursts (typical of active hidden Wi-Fi cameras or microphones) while filtering out the connected router.
- **Physical Mode Control:** A single pushbutton switches between Hybrid scan mode, Pause/Mute, Wi-Fi + Sniffer Only, and BLE Tracker Only, with audio confirmation via buzzer.
- **Zero-Code Wi-Fi Setup:** Uses a captive portal (`Privacy_Scanner_Setup`) so Wi-Fi credentials never need to be hardcoded into the firmware.

### Web Monitoring Dashboard
- **Real-Time Alert Feed:** Streams new hardware detections live without requiring manual page refreshes.
- **Plain-Language Risk Analysis:** Estimates physical distance from signal strength (RSSI), flags DIY microcontroller hardware (such as Espressif or Raspberry Pi boards), distinguishes standard home routers and randomized mobile MACs, and provides actionable inspection tips.
- **Trusted Device Whitelisting:** Allows users to label personal devices (phones, laptops, earbuds, home Wi-Fi) so recurring detections are marked as safe.
- **Organized Filtering and History:** Separates alerts into Priority, Cameras and Trackers, Wi-Fi, Bluetooth, All Detections, Safe Devices, and Date-Grouped History.

---

## Repository Structure

```text
ASW-AntiSpyWare/
├── firmware/
│   └── scanner.ino             # ESP32 multi-vector scanner firmware
├── screenshots/                # Hardware prototype and dashboard previews
└── src/
    ├── app/
    │   ├── api/record-scan/    # Scan ingestion & vendor/location enrichment API
    │   └── page.tsx            # Real-time privacy monitoring dashboard
    ├── components/             # Alert cards, safe-device modal, history & guides
    ├── lib/
    │   └── detection-analyzer.ts  # Risk scoring, distance estimation & heuristics
    └── utils/
        └── supabase.ts         # Supabase client configuration
```

---

## Hardware Pinout (ESP32)

| Component | ESP32 Pin | Function |
| :--- | :--- | :--- |
| IR / Optical Sensor | GPIO 4 | Detects optical / infrared reflections (active LOW) |
| Mode Pushbutton | GPIO 15 | Multi-click scan mode selector (1 click: Hybrid/Pause, 2: Wi-Fi, 3+: BLE) |
| Alert LED (Red) | GPIO 18 | Illuminates during high-priority detections |
| Status LED (Blue) | GPIO 19 | Indicates active scanning status |
| Active Buzzer | GPIO 21 | Audio alert and mode-switch confirmation |

---

## Technology Overview

- **Hardware / Firmware:** ESP32 (Arduino framework), Wi-Fi and BLE stacks, WiFiManager, ArduinoJson
- **Web Application:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend and Realtime Data:** Supabase (PostgreSQL and Realtime subscriptions)

---

## Local Setup

### Web Dashboard

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env.local` file in the root directory with your own Supabase project credentials:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

3. Run the development server:

   ```bash
   npm run dev
   ```

### ESP32 Firmware

1. Open `firmware/scanner.ino` in the Arduino IDE with the ESP32 board package installed.
2. Install required libraries: `WiFiManager` and `ArduinoJson`.
3. Update the API endpoint URL in `firmware/scanner.ino` to point to your own web deployment, then flash to the ESP32.
4. On first boot, connect to the `Privacy_Scanner_Setup` Wi-Fi access point to configure your local network.

---

## Project Status

Completed hardware and web dashboard prototype. The hosted Vercel dashboard and Supabase backend are currently paused and no longer publicly active; the repository remains available for reference and self-hosted setup.
