import type { Metadata, Viewport } from "next";
import { Source_Sans_3 } from "next/font/google";
import "./globals.css";

const font = Source_Sans_3({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Lost and Found",
  description: "Report, track and return lost and found belongings.",
};

// Colors the mobile browser bar to match the charcoal header
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3D424A" },
    { media: "(prefers-color-scheme: dark)", color: "#24272D" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body
        className={`${font.className} min-h-full flex flex-col bg-[#EDEEF0] text-[#24272C] dark:bg-[#17191D] dark:text-zinc-100`}
      >
        {children}
      </body>
    </html>
  );
}