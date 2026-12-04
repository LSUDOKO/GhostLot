import type { Metadata } from "next";
import { TimeMachine } from "@/components/TimeMachine";
import { coveredPlaces } from "@/lib/places";

export const metadata: Metadata = {
  title: "Walk the old city in VR · GhostLot",
  description:
    "Type a city or address and walk the block as the old Sanborn fire-insurance maps drew it, on screen or in a Meta Quest headset.",
};

export default function VrPage() {
  const places = coveredPlaces();
  // The first pick is what loads on arrival: downtown Columbus at High & Broad,
  // as coordinates so the first view needs no geocoder.
  const picks = [
    { label: "High & Broad", query: "39.962161, -83.000705" },
    ...["Chicago", "New Orleans", "San Francisco", "Detroit"]
      .filter((c) => places.some((p) => p.name.startsWith(`${c},`)))
      .map((c) => ({ label: c, query: c })),
  ];
  return <TimeMachine places={places} picks={picks} />;
}
