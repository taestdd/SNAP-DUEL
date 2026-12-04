import { useEffect, useEffectEvent } from "react";
import type { CombatAnimationEvent } from "@/game/engine/types";

/**
 * 이벤트 큐를 순서대로 소비하는 훅.
 *
 * - events 배열의 각 이벤트를 delay(절대 ms) 시점에 onEvent로 콜백한다.
 * - running=false면 모든 타이머를 중단한다.
 * - events 또는 running 변경 시 기존 타이머를 취소하고 재시작한다.
 */
export function useAnimQueue(
  events: CombatAnimationEvent[],
  onEvent: (event: CombatAnimationEvent) => void,
  running: boolean,
): void {
  // 타이머는 events/running이 바뀔 때만 다시 건다 — onEvent는 매 렌더 새 함수여도 최신 것을 부른다
  const fire = useEffectEvent((ev: CombatAnimationEvent) => onEvent(ev));
  useEffect(() => {
    if (!running || events.length === 0) return;

    const timers = events.map((ev) =>
      setTimeout(() => fire(ev), ev.delay),
    );

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [events, running]);
}
