import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Employee Time Clock",
  description: "QR-based employee time in/out and attendance reporting"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
