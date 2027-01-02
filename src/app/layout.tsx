import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { AppFooter } from "@/components/layout/AppFooter";

export const metadata: Metadata = {
  title: "Touchline — Football Trials & Player Network",
  description:
    "Association football career network connecting verified clubs, trials, players, and guardians with built-in youth safeguarding.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh flex flex-col bg-chalk text-foreground">
        <Navbar />
        <main className="flex-1 flex flex-col min-h-0">{children}</main>
        <AppFooter />
      </body>
    </html>
  );
}
