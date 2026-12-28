export type Trip = {
  origin:string; mealPlace:string; cafePlace:string; destination:string;
  now:number; departure:number; prep:number; meal:number; cafe:number; minimum:number;
  legs: [number,number,number];
}
export function preview(trip:Trip, extra:number) {
  const [first, second, last] = trip.legs;
  const target = trip.departure - trip.prep;
  const spare = target - trip.now - first - second - last - trip.meal - trip.cafe;
  const limit = spare + trip.cafe - trip.minimum;
  const cut = Math.min(trip.cafe-trip.minimum, Math.max(0, extra-spare));
  const stay = trip.cafe-cut;
  const start = trip.now+extra;
  const lunch = start + first;
  const coffee = lunch+trip.meal+second;
  const arrival = coffee+stay+last;
  const late = Math.max(0, arrival-target);
  return {spare,limit,target,cut,stay,start,lunch,coffee,arrival,late,
    status: late ? "탑승 주의" : cut ? "조정 필요" : "계획 유지"};
}
export function time(min:number) {
  const day = Math.floor(min/1440);
  const clock = [Math.floor(min/60)%24,min%60].map(x=>String(x).padStart(2,"0")).join(":");
  return day > 0 ? "+"+day+"일 "+clock : clock;
}
