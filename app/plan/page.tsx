import { loadItinerary } from "../../lib/provider";
import { demoMinutes } from "../../lib/demo-minutes";
import Planner from "../planner";

export const metadata = { title: "오늘의 이동 계획 · 슬슬" };

export default async function Plan({
  searchParams,
}: {
  searchParams: Promise<{ extra?: string | string[] }>;
}) {
  const { extra } = await searchParams;
  const initialExtra = demoMinutes.find(minutes => String(minutes) === extra);
  return <Planner itinerary={await loadItinerary()} initialExtra={initialExtra} />;
}
