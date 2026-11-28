import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CODE SLV — Invite-Only Coding Arena",
  description:
    "Master daily algorithmic problem solving inside an invite-only competitive coding cohort with deterministic sub-millisecond telemetry.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-[#07090E] font-sans text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}

