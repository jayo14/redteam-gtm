import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RedTeam GTM — Adversarial Customer Discovery Auditor",
  description:
    "Turn raw founder discovery notes into a grounded GTM brief. Tags every claim to a source quote, hunts disconfirming evidence, and blocks output until you resolve three strategic tensions yourself.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
