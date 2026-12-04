import { GhostLotApp } from "@/components/GhostLotApp";
import { coveredPlaces } from "@/lib/places";

export default function Home() {
  const places = coveredPlaces();
  const list = places.map((p) => `${p.name} (${p.years.join(", ")})`).join("; ");
  const coverage = `Coverage today: ${list}. Maps from the Library of Congress, georeferenced by OldInsuranceMaps.net volunteers.`;
  return <GhostLotApp coverage={coverage} />;
}
