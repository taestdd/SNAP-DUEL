import styles from "./TurnTimer.module.css";

/** 남은 시간이 이 미만이면 경고 스타일 (ms) */
const URGENT_MS = 5_000;

/**
 * 턴 시간제약 카운트다운 표시 (표시 전용 — 만료 강제는 useTurnTimer가 담당).
 * 내 차례면 강조, 상대 차례면 흐리게.
 */
export default function TurnTimer({
  remainingMs,
  isMyTimer,
  variant = "pill",
}: {
  remainingMs: number;
  isMyTimer: boolean;
  /** "hud": 상단 HUD 중앙에 쓰는 큰 숫자 (격투 게임 라운드 타이머 느낌) */
  variant?: "pill" | "hud";
}) {
  const seconds = Math.ceil(remainingMs / 1000);
  const urgent = isMyTimer && remainingMs < URGENT_MS;

  return (
    <div
      className={[
        variant === "hud" ? styles.hudTimer : styles.pill,
        isMyTimer ? styles.mine : styles.theirs,
        urgent ? styles.urgent : "",
      ].join(" ")}
    >
      {variant === "pill" && <span className={styles.icon}>⏱</span>}
      <span className={styles.seconds}>{seconds}</span>
    </div>
  );
}
