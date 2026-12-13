import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MakerWorld Radar",
  description: "Find promising MakerWorld 3D-printing ideas and manage your build queue.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
