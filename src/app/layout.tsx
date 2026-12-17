import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lead Review | Proseso Consulting",
  description: "Review new partner-referral leads and their welcome email drafts.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-canvas text-ink font-sans antialiased">{children}</body>
    </html>
  );
}
