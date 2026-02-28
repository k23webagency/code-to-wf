import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Webflow Code Converter",
  description: "Конвертируй HTML/CSS/JS для вставки в Webflow",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
