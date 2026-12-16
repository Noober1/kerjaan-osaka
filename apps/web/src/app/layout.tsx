import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Osaka control panel" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
