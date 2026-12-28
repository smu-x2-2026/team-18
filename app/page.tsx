import {loadItinerary} from "../lib/provider";
import Planner from "./planner";
export const dynamic="force-dynamic";
export default async function Home(){
  return <Planner itinerary={await loadItinerary()}/>;
}
