import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Kickoff | Football Predictions", template: "%s | Kickoff" },
  description: "Football fixtures ranked by calculated probability. Explore the most likely outcomes, match form and historical model accuracy.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Shell>{children}</Shell></body></html>;
}
