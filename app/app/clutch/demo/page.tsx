import type { Metadata } from "next";
import { DemoBattle } from "@/components/holo/SimultaneousArena";
import "../clutch.css";

export const metadata: Metadata = {
  title: "Clutch Live Demo",
  description: "Play five rounds of Clutch against the House Bot without connecting a wallet.",
};

export default function ClutchDemoPage() {
  return <DemoBattle />;
}
