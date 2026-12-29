import "@repo/ui/styles.css";
import "./space.css";

import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";

import { authEnabled } from "@/lib/auth";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
  variable: "--font-archivo"
});

export const metadata: Metadata = {
  title: { default: "Astrolabe — space debris around Earth", template: "%s — Astrolabe" },
  description:
    "A live 3D globe of catalogued space debris, positioned from current orbital elements."
};

export const viewport: Viewport = { themeColor: "#04060f", viewportFit: "cover" };

const clerkAppearance = {
  variables: {
    colorBackground: "#0a1530",
    colorForeground: "#eef4ff",
    colorMutedForeground: "#9fb4dc",
    colorPrimary: "#eef4ff",
    colorPrimaryForeground: "#061029",
    colorInput: "#101f45",
    colorInputForeground: "#eef4ff",
    colorNeutral: "#dce8ff",
    fontFamily: "var(--font-archivo)"
  }
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`dark ${archivo.variable}`}>
      <body>
        {authEnabled ? (
          <ClerkProvider appearance={clerkAppearance}>{children}</ClerkProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
