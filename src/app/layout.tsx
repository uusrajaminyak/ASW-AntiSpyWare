import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pemantau Privasi Ruangan",
  description:
    "Pemantauan keamanan ruangan untuk mendeteksi indikasi kamera tersembunyi, pelacak lokasi, serta sinyal Wi-Fi dan Bluetooth.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#090B0F] text-zinc-100 font-sans">
        {children}
      </body>
    </html>
  );
}
