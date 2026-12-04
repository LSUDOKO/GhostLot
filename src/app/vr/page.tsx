import type { Metadata } from "next";
import { TimeMachine } from "@/components/TimeMachine";
import { coveredPlaces } from "@/lib/places";

export const metadata: Metadata = {
  title: "Walk the old city in VR · GhostLot",
  description:
    "Type a city or address and walk the block as the 1891 or 1921 Sanborn fire-insurance maps drew it, on screen or in a Meta Quest headset.",
};

export default function VrPage() {
  const places = coveredPlaces();
  // The first pick is what loads on arrival: downtown Columbus at High & Broad,
  // as coordinates so the first view needs no geocoder.
  const picks = [
    { label: "High & Broad", query: "39.962161, -83.000705" },
    ...places.map((p) => ({ label: p.name.split(",")[0], query: p.name })),
    { label: "East Broad", query: "500 E Broad St, Columbus, OH 43215" },
    { label: "Short North", query: "750 N High St, Columbus, OH 43215" },
  ];
  return <TimeMachine places={places} picks={picks} />;
}
