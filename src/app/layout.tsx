import type { Metadata, Viewport } from "next";
import { Lora, Roboto } from "next/font/google";
import { ConfirmHost } from "@/components/ConfirmModal";
import { Toaster } from "@/components/Toaster";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-roboto" });
// Page titles only, as the public site uses it for pass names.
const lora = Lora({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-lora" });

export const metadata: Metadata = {
  title: { default: "Organizer · Wabi-Sabi", template: "%s · Wabi-Sabi Organizer" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1E1C1A" }; // the charcoal top bar

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${roboto.variable} ${lora.variable}`}>
      <body>
        {children}
        <ConfirmHost />
        <Toaster />
      </body>
    </html>
  );
}
