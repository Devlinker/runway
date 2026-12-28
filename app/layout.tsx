import type { Metadata, Viewport } from "next";
import "./globals.css";
import { withBasePath } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Runway — Curated Looks, Styled Head to Toe",
  description:
    "Interactive streetwear lookbook featuring live MongoDB-powered outfits, freestanding runway models, and shoppable look details.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const fontUrl = withBasePath("/navigation.woff2");

  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href={fontUrl}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `@font-face {
  font-family: "InterNav";
  src: url("${fontUrl}") format("woff2");
  font-weight: 600;
  font-style: normal;
  font-display: swap;
}`,
          }}
        />
      </head>
      <body className="bg-white text-[#151413] antialiased selection:bg-[#151413] selection:text-white">
        {children}
      </body>
    </html>
  );
}

