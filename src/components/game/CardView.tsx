import { useRef } from "react";
import styles from "./CardView.module.css";
import { getCard } from "@/game/engine/cards";
import type { CardStats } from "@/game/engine/types";
import { effectLabel } from "./cardLabels";

export { effectLabel };

/**
 * 카드 일러스트 경로 — 카드 ID 기반 컨벤션으로 고정.
 * PNG(그린 일러스트)가 우선이고, 없으면 SVG(임시 아이콘 일러스트)로 떨어진다.
 */
export function cardArtSrcs(cardId: string): [png: string, svg: string] {
  return [`/sprites/cards/${cardId}.png`, `/sprites/cards/${cardId}.svg`];
}

/** 딜레이 레일 칸 수 — 0..RAIL_CELLS-1을 칸으로, 그 이상은 레일 끝(화살촉)으로 표시 */
const RAIL_CELLS = 5;
const LONG_PRESS_MS = 480;

/** 공격 카드 아이콘 (폭발) */
function BurstIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 20 20" aria-hidden>
      <path d="M10 0 12 6 18 3 14 8 20 10 14 12 18 17 12 14 10 20 8 14 2 17 6 12 0 10 6 8 2 3 8 6Z" />
    </svg>
  );
}

/** 스킬 카드 아이콘 (마름모) */
function GemIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 12 14" aria-hidden>
      <path d="M6 0 12 7 6 14 0 7Z" />
    </svg>
  );
}

/**
 * 딜레이 레일 — 위(0, 먼저 발동)에서 출발해 아래로 흐른다.
 * 출발점부터 현재 칸까지 흐린 꼬리, 현재 칸이 빛난다.
 * 원래 값(base)과 다르면 원래 자리를 점선 칸으로 남긴다 — 점선이 머리보다 아래면 빨라진 것.
 */
function DelayRail({ delay, base }: { delay: number; base: number }) {
  const over = delay >= RAIL_CELLS;
  const head = Math.min(delay, RAIL_CELLS - 1);
  const was = Math.min(base, RAIL_CELLS - 1);
  const showWas = was !== head;
  return (
    <div className={[styles.rail, over ? styles.railOver : ""].join(" ")} aria-label={`딜레이 ${delay}`}>
      {Array.from({ length: RAIL_CELLS }, (_, i) => (
        <i
          key={i}
          className={[
            i === head && !over ? styles.cellOn : i < head || over ? styles.cellTrail : "",
            showWas && i === was ? styles.cellWas : "",
          ].join(" ")}
        />
      ))}
    </div>
  );
}

/**
 * 카드 한 장 (핸드·드래프트 공용).
 * 카드 면은 일러스트 + 이름 띠뿐이고, 판단에 필요한 코스트·딜레이는
 * 좌상단 모서리에 걸친 깃발(타입 아이콘 + 코스트 + 딜레이 레일)로 보여 준다.
 * 공격력·효과는 길게 눌러 여는 상세(CardDetailModal)에서 본다.
 */
export default function CardView({
  cardId,
  disabled,
  conditionBlocked = false,
  selected,
  stats,
  onClick,
  onLongPress,
}: {
  cardId: string;
  disabled: boolean;
  conditionBlocked?: boolean;
  selected: boolean;
  /** 실효 스탯 (deriveCardStats). 없으면 base 스탯으로 표시 */
  stats?: CardStats;
  onClick: () => void;
  onLongPress?: () => void;
}) {
  const card = getCard(cardId);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longFiredRef = useRef(false);

  if (!card) return null;

  const isAttack = card.cardType === "attack";
  const cost = stats ? stats.cost : card.cost;
  const delay = stats ? stats.delay : card.delay;
  const costDelta = cost - card.cost;

  function startPress() {
    longFiredRef.current = false;
    timerRef.current = setTimeout(() => {
      longFiredRef.current = true;
      onLongPress?.();
    }, LONG_PRESS_MS);
  }

  function cancelPress() {
    if (timerRef.current) clearTimeout(timerRef.current);
  }

  function handleClick() {
    if (longFiredRef.current) return; // 롱프레스가 발동한 경우 클릭 무시
    onClick();
  }

  return (
    <button
      type="button"
      className={[
        styles.card,
        isAttack ? styles.attack : styles.skill,
        disabled ? styles.disabled : "",
        conditionBlocked ? styles.conditionBlocked : "",
        selected ? styles.selected : "",
      ].join(" ")}
      onClick={handleClick}
      onPointerDown={startPress}
      onPointerUp={cancelPress}
      onPointerLeave={cancelPress}
      onPointerCancel={cancelPress}
      disabled={disabled}
      aria-label={`${card.name}, 코스트 ${cost}, 딜레이 ${delay}`}
    >
      <div className={styles.face}>
        <div className={styles.art} style={{ backgroundImage: cardArtSrcs(card.id).map((src) => `url(${src})`).join(", ") }} />
        <div className={styles.nameBand}>
          <span className={styles.name}>{card.name}</span>
        </div>
      </div>

      <div className={styles.pennant}>
        <div className={styles.head}>
          {isAttack ? <BurstIcon /> : <GemIcon />}
          <span
            className={[
              styles.cost,
              costDelta < 0 ? styles.costDown : costDelta > 0 ? styles.costUp : "",
            ].join(" ")}
          >
            {cost}
          </span>
          {card.altCost && (
            <span className={styles.altCost} title={card.altCost.type === "hp" ? "HP로 지불 가능" : "대체 코스트"}>
              {card.altCost.type === "hp" ? "♥" : "•"}
            </span>
          )}
        </div>
        <DelayRail delay={delay} base={card.delay} />
      </div>
    </button>
  );
}
