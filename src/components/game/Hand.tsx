import { useRef, useState, useEffect, useLayoutEffect, useCallback } from "react";
import type { Combatant, GameState, PlayerId, SelectedCard } from "@/game/engine/types";
import styles from "./Hand.module.css";
import CardView from "./CardView";
import CardDetailModal from "./CardDetailModal";
import { getCardPlayability, deriveCardStats } from "@/game/engine/effects";

const BASE_CARD_W = 124;
const BASE_CARD_H = 162;
const MAX_SCALE = 1.5;     // 남는 높이가 커도 카드는 이 배율까지만 키운다
const CYCLE_DURATION = 220;
const RIPPLE_STAGGER = 35;

// 부채꼴 레이아웃
const FAN_RADIUS = 600;     // 피벗 위치 (카드 바닥 아래 px)
const ANGLE_PER_CARD = 6;   // 카드 1장당 각도 (deg)
const MAX_HALF_ANGLE = 22;  // 중앙에서 최대 각도 (deg)
const SELECTED_LIFT = 24;   // 선택 시 위로 올리는 거리 (px)
const PENNANT_OVERHANG = 6; // CardView 깃발이 카드 왼쪽 밖으로 나가는 폭 (px, scale 1 기준)

// 컨테이너 폭을 넘어서지 않도록, 가장 바깥 카드가 벗어날 수 있는 최대 각도를 계산
// (회전하면 카드 자체의 바운딩박스도 넓어지므로 중심 이동량 + 회전된 반폭을 함께 고려)
function maxHalfAngleForWidth(containerWidth: number, CARD_W: number, CARD_H: number): number {
  const maxAllowed = containerWidth / 2;
  const pivotDistance = FAN_RADIUS + CARD_H / 2;
  const fits = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const centerShift = pivotDistance * Math.sin(rad);
    const halfBox = (CARD_W * Math.cos(rad) + CARD_H * Math.sin(rad)) / 2;
    return centerShift + halfBox <= maxAllowed;
  };
  if (fits(MAX_HALF_ANGLE)) return MAX_HALF_ANGLE;
  let lo = 0;
  let hi = MAX_HALF_ANGLE;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

function cardFanAngle(idx: number, n: number, maxHalfAngle: number): number {
  if (n <= 1) return 0;
  const half = Math.min(maxHalfAngle, ((n - 1) / 2) * ANGLE_PER_CARD);
  const t = (idx / (n - 1)) * 2 - 1; // -1 ~ +1
  return t * half;
}

export default function Hand({
  me,
  selected,
  disabled,
  onSelectCard,
  onCycleHand,
  endTurnButton,
  tagButton,
  centerButtons,
  gameState,
  playerId,
}: {
  me: Combatant;
  selected: SelectedCard | null;
  disabled: boolean;
  onSelectCard: (cardId: string, handIndex: number) => void;
  onCycleHand: () => void;
  endTurnButton?: React.ReactNode;
  tagButton?: React.ReactNode;
  /** Tag·순환 버튼과 턴 종료 버튼 사이에 놓을 보조 버튼들 */
  centerButtons?: React.ReactNode;
  gameState: GameState;
  playerId: PlayerId;
}) {
  const [detailCard, setDetailCard] = useState<{ cardId: string; handIndex: number } | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(400);
  const [containerHeight, setContainerHeight] = useState(BASE_CARD_H);
  const [cyclingIdx, setCyclingIdx] = useState<number | null>(null);
  const [isRippling, setIsRippling] = useState(false);
  const cycleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rippleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    if (rowRef.current) {
      const r = rowRef.current.getBoundingClientRect();
      setContainerWidth(r.width);
      setContainerHeight(r.height);
    }
  }, []);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setContainerWidth(entry.contentRect.width);
      setContainerHeight(entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => {
    if (cycleTimerRef.current) clearTimeout(cycleTimerRef.current);
    if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current);
  }, []);

  const n = me.hand.length;
  // 남는 세로 공간에 맞춰 카드를 키운다 (최소 1배, 최대 MAX_SCALE배)
  const scale = Math.min(MAX_SCALE, Math.max(1, (containerHeight * 0.9) / BASE_CARD_H));
  const CARD_W = BASE_CARD_W * scale;
  const CARD_H = BASE_CARD_H * scale;
  const cardTop = Math.max(0, (containerHeight - CARD_H) / 2);
  const cardLeft = Math.max(0, containerWidth / 2 - CARD_W / 2);
  // 맨 왼쪽 카드의 깃발이 잘리지 않도록 양옆으로 깃발 폭만큼 덜 쓴다
  const maxHalfAngle = Math.min(
    MAX_HALF_ANGLE,
    maxHalfAngleForWidth(containerWidth - 2 * PENNANT_OVERHANG * scale, CARD_W, CARD_H),
  );

  const handleCycle = useCallback(() => {
    if (n < 2 || cyclingIdx !== null) return;
    setCyclingIdx(n - 1);
    setIsRippling(true);
    cycleTimerRef.current = setTimeout(() => {
      setCyclingIdx(null);
      onCycleHand();
    }, CYCLE_DURATION);
    const rippleClearDelay = CYCLE_DURATION + (n - 2) * RIPPLE_STAGGER + 200;
    rippleTimerRef.current = setTimeout(() => setIsRippling(false), rippleClearDelay);
  }, [n, cyclingIdx, onCycleHand]);

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <div className={styles.titleRow}>
          <div className={styles.headerButtons}>
            {tagButton}
            <button
              type="button"
              className={styles.cycleBtn}
              onClick={handleCycle}
              disabled={n < 2}
              title="핸드 순환"
            >
              ↺
            </button>
          </div>
          {centerButtons && <div className={styles.headerButtons}>{centerButtons}</div>}
          <div className={styles.headerButtons}>
            {endTurnButton}
          </div>
        </div>
      </div>

      <div className={styles.rowWrap}>
      <div className={styles.row} ref={rowRef}>
        {me.hand.map((cardId, idx) => {
          // 사용 가능 판정·실효 스탯 모두 엔진의 단일 진실원에 위임
          const play = getCardPlayability(gameState, playerId, cardId);
          const stats = deriveCardStats(gameState, playerId, cardId);
          const canSelect = !disabled && play.playable;
          // 코스트·altCost는 충족하나 조건/어피니티로 막힌 경우만 "차단" 스타일
          const conditionBlocked =
            !disabled && play.costOk && play.altCostOk && (!play.conditionMet || !play.affinityMet);
          const isSelected = selected?.cardId === cardId && selected?.handIndex === idx;
          const isCycling = cyclingIdx === idx;
          const angle = cardFanAngle(idx, n, maxHalfAngle);
          const rippleDelay = (n - 2 - idx) * RIPPLE_STAGGER;
          const showRipple = isRippling && !isCycling && !isSelected;

          return (
            // 바깥 div: 부채꼴 회전 담당 (피벗 = 카드 바닥 아래 FAN_RADIUS px)
            <div
              key={`${cardId}-${idx}`}
              style={{
                position: "absolute",
                left: cardLeft,
                top: cardTop,
                width: CARD_W,
                height: CARD_H,
                transformOrigin: `50% calc(100% + ${FAN_RADIUS}px)`,
                transform: `rotate(${angle}deg)`,
                zIndex: isCycling ? 0 : isSelected ? n + 10 : idx + 1,
                transition: "transform 150ms ease",
              }}
            >
              {/* 안쪽 div: 선택 lift / 사이클 fade / 리플 담당 */}
              <div
                className={showRipple ? styles.ripple : undefined}
                style={{
                  width: "100%",
                  height: "100%",
                  transform: isSelected
                    ? `translateY(-${SELECTED_LIFT}px)`
                    : "translateY(0)",
                  opacity: isCycling ? 0 : 1,
                  transition: isCycling
                    ? `opacity ${CYCLE_DURATION}ms ease, transform ${CYCLE_DURATION}ms ease`
                    : "transform 150ms ease",
                  animationDelay: showRipple ? `${rippleDelay}ms` : undefined,
                }}
              >
                <div style={{ width: BASE_CARD_W, height: BASE_CARD_H, transform: `scale(${scale})`, transformOrigin: "top left" }}>
                  <CardView
                    cardId={cardId}
                    disabled={!canSelect}
                    conditionBlocked={conditionBlocked}
                    selected={isSelected}
                    stats={stats}
                    onClick={() => onSelectCard(cardId, idx)}
                    onLongPress={() => setDetailCard({ cardId, handIndex: idx })}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      </div>

      {detailCard && (
        <CardDetailModal
          cardId={detailCard.cardId}
          onClose={() => setDetailCard(null)}
          gameState={gameState}
          playerId={playerId}
        />
      )}
    </div>
  );
}
