import "server-only";
import demo from "../data/demo.json";
import type { Trip } from "./schedule";

export type Source = "mock" | "estimate" | "live";
export type Itinerary = { source: Source; trip: Trip };
// Each provider returns travel minutes including walking, in the order of the stops.
export interface Provider { load(): Promise<Itinerary> }
const mock:Provider = {
  async load() {
    const [a,b,c] = demo.legs;
    return { source:"mock", trip:{ ...demo, legs:[a,b,c] } };
  }
};
export async function loadItinerary(): Promise<Itinerary> {
  const mode = process.env.DATA_MODE || "mock";
  if (mode !== "mock") throw new Error("현재는 예시 데이터만 지원합니다.");
  return mock.load();
}
