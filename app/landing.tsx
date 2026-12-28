"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CirclePlay, X } from "lucide-react";
import { preview, time, type Trip } from "../lib/schedule";
import { demoMinutes } from "../lib/demo-minutes";
import { Logo } from "./ui";
import styles from "./landing.module.css";

function ClockSnail() {
  return (
    <svg className={styles.snail} viewBox="0 0 144 86" fill="none" aria-hidden="true">
      <ellipse cx="71" cy="76" rx="51" ry="3" fill="#e6f0e9" />
      <g stroke="#174f40" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M94 40 90 28m17 10 7-14" />
        <circle cx="89" cy="26" r="3" fill="#174f40" />
        <circle cx="115" cy="22" r="3" fill="#174f40" />
        <path d="M24 69q9-2 16-10l39 1q5-1 7-11c2-9 8-14 17-14 11 0 18 8 17 18-1 13-12 20-28 20H29q-12-1-5-4Z" fill="#d3f2cd" />
        <circle cx="103" cy="47" r="2.1" fill="#143e33" stroke="none" />
        <circle cx="114" cy="47" r="2.1" fill="#143e33" stroke="none" />
        <path d="M106 53q3 3 6 0" strokeWidth="2" />
        <ellipse cx="99" cy="53" rx="4" ry="2.7" fill="#f5b383" stroke="none" />
        <path d="M33 61c-6-21 5-42 25-42 23 0 34 22 26 42-13 3-37 4-51 0Z" fill="#46aa79" />
        <circle cx="58.5" cy="43" r="17" fill="#fffdf3" />
        <path d="M58 32v11l8 4" />
        <path d="M20 58h-7m9-9h-4" stroke="#78ae96" strokeWidth="2.2" />
      </g>
      <path d="M80 2q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10Zm46 22q1 5 6 6-5 1-6 6-1-5-6-6 5-1 6-6Z" fill="#e6ad39" />
    </svg>
  );
}

function Example({ trip }: { trip: Trip }) {
  const [extra, setExtra] = useState<number>(demoMinutes[1]);
  const result = preview(trip, extra);
  return (
    <>
      <p className={styles.context}>예시 일정 · 지금 {time(trip.now)} · 터미널 도착 목표 {time(result.target)}</p>
      <p className={styles.answer}>계획대로라면 <strong>{result.spare}분</strong> 더 운동할 수 있어요.</p>
      <p>카페에서 보내는 시간을 {trip.minimum}분까지 줄이면 최대 {result.limit}분 더 운동할 수 있어요.</p>
      <fieldset className={styles.choices}>
        <legend>얼마나 더 운동할까요?</legend>
        {demoMinutes.map(n => (
          <button key={n} aria-pressed={n === extra} onClick={() => setExtra(n)}>{n}분</button>
        ))}
      </fieldset>
      <div className={styles.result} aria-live="polite" aria-atomic="true">
        <strong>{time(result.start)} 출발 → {time(result.arrival)} 도착 예상</strong>
        <p>{result.late
          ? `카페에 ${result.stay}분만 있어도 목표보다 ${result.late}분 늦어요.`
          : result.cut
            ? `카페를 ${result.cut}분 줄여 ${result.stay}분만 머물면 돼요.`
            : `카페에서 ${result.stay}분을 모두 보낼 수 있어요.`}</p>
      </div>
      <Link className={styles.primary} href={`/plan?extra=${extra}`}>이 예시로 계속하기 <ArrowRight /></Link>
    </>
  );
}

export default function Landing({ trip }: { trip: Trip }) {
  const panel = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<"guide" | "example" | null>(null);

  function open(next: "guide" | "example") {
    setView(next);
    panel.current?.showModal();
  }

  return (
    <main className={styles.home}>
      <header className={styles.bar}>
        <Logo />
        <button onClick={() => open("guide")} aria-haspopup="dialog"><BookOpen /> 사용법</button>
      </header>
      <div className={styles.intro}>
        <ClockSnail />
        <h1>오늘은 어떤 시간을{" "}<span>보내시나요?</span></h1>
        <p>약속에 맞춰 지금 몇 분 더 머물 수 있는지 알려드려요.</p>
        <div className={styles.actions}>
          <Link className={styles.primary} href="/plan">슬슬 시작하기 <ArrowRight /></Link>
          <button onClick={() => open("example")} aria-haspopup="dialog"><CirclePlay /> 예시 미리보기</button>
        </div>
      </div>
      <dialog className={styles.panel} ref={panel} aria-labelledby="panel-title"
        onClose={() => setView(null)}
        onClick={event => { if (event.target === event.currentTarget) panel.current?.close(); }}>
        <div className={styles.content}>
          <div className={styles.title}>
            <h2 id="panel-title">{view === "guide" ? "슬슬 사용법" : "운동을 조금 더 해도 될까?"}</h2>
            <button aria-label="닫기" onClick={() => panel.current?.close()}><X /></button>
          </div>
          {view === "guide" && <>
            <p>슬슬은 이동 시간과 들를 곳에서 보내는 시간을 함께 계산해 언제 나가면 좋을지 알려드려요.</p>
            <ol className={styles.steps}>
              <li><strong>일정을 확인해요</strong>예시 일정에서 장소나 시간을 눌러 바꿔 보세요. 그대로 시작해도 돼요.</li>
              <li><strong>더 머물 시간을 골라요</strong>휠을 돌리거나 숫자를 입력하면 도착 예상과 줄여야 할 시간이 보여요.</li>
              <li><strong>비교하고 직접 결정해요</strong>시간과 비용을 확인하고 ‘계획 적용’을 누르세요. 적용 후에도 되돌릴 수 있어요.</li>
            </ol>
            <p className={styles.note}>시연용 이동 시간과 요금을 사용해요. 새로고침하면 입력한 내용은 사라져요.</p>
            <button className={styles.primary} onClick={() => setView("example")}>예시 미리보기 <ArrowRight /></button>
          </>}
          {view === "example" && <Example trip={trip} />}
        </div>
      </dialog>
    </main>
  );
}
