import type { Combatant } from "@/game/engine/types";
import StatusBadges from "./StatusBadges";
import styles from "./FighterGauge.module.css";

/**
 * 전투 화면 하단 게이지 (길티기어의 텐션 게이지 자리).
 * 덱 잔량 게이지 + 손패/쿨다운/버림 메달 + 상태 배지.
 * side="left" 는 나, "right" 는 AI (좌우 대칭).
 */
export default function FighterGauge({
  combatant,
  side,
  combo = 0,
  isInitiative = false,
}: {
  combatant: Combatant;
  side: "left" | "right";
  combo?: number;
  isInitiative?: boolean;
}) {
  const isRight = side === "right";
  const deckTotal =
    combatant.deck.length + combatant.hand.length + combatant.cooldown.length + combatant.trash.length;
  const deckPct = deckTotal > 0 ? (combatant.deck.length / deckTotal) * 100 : 0;

  const medals = [
    { key: "hand", label: "손", title: "손패", value: combatant.hand.length },
    { key: "cd", label: "쿨", title: "쿨다운", value: combatant.cooldown.length },
    { key: "trash", label: "버", title: "버림", value: combatant.trash.length },
  ];

  return (
    <div className={[styles.gauge, isRight ? styles.gaugeRight : ""].join(" ")}>
      <div className={styles.badgeSlot}>
        <StatusBadges combatant={combatant} alignRight={isRight} combo={combo} isInitiative={isInitiative} />
      </div>

      <div className={styles.row}>
        <div className={styles.medals}>
          {medals.map((m) => (
            <div key={m.key} className={styles.medal} title={m.title}>
              <span className={styles.medalValue}>{m.value}</span>
              <span className={styles.medalLabel}>{m.label}</span>
            </div>
          ))}
        </div>

        <div className={styles.bar}>
          <div
            className={[styles.fill, isRight ? styles.fillRight : ""].join(" ")}
            style={{ width: `${deckPct}%` }}
          />
          <span className={styles.barLabel}>DECK <b>{combatant.deck.length}</b></span>
        </div>
      </div>
    </div>
  );
}
