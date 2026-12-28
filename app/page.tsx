import { loadItinerary } from "../lib/provider";
import Landing from "./landing";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { trip } = await loadItinerary();
  return <Landing trip={trip} />;
}
