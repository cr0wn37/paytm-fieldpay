import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Paytm FieldPay | Fleet Expense Management",
    template: "%s | Paytm FieldPay",
  },
  description:
    "AI-controlled driver expense wallets for merchant delivery fleets. Let drivers pay. Let AI verify. Let owners stay in control.",
  applicationName: "Paytm FieldPay",
  keywords: [
    "Paytm FieldPay",
    "Fleet Expense Management",
    "Driver Wallet",
    "AI Expense Verification",
    "Merchant Payments",
    "Paytm for Business",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFFFFF",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-IN"
      className={inter.variable}
    >
      <body
        className={`${inter.className} min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased`}
      >
        {children}
      </body>
    </html>
  );
}