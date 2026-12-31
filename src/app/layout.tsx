import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";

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
      <body className="min-h-screen flex flex-col bg-chalk text-foreground">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t bg-pitch-950 py-6 text-xs text-chalk/75">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="font-medium text-chalk">
              Touchline Prototype — Association Football Trials & Player Network
            </p>
            <p>
              Safeguarding notice: Never pay anyone to attend a football trial listed on Touchline.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
