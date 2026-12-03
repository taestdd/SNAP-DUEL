import { useState } from "react";
import { getCard } from "@/game/engine/cards";
import { effectLabel, cardArtSrcs } from "./CardView";
import styles from "./CardDetailModal.module.css";
import type { GameState, PlayerId, StatModifier } from "@/game/engine/types";
import { evaluateModifiers } from "@/game/engine/stateHelpers";
import { deriveCardStats } from "@/game/engine/effects";

const CHECK_LABEL: Record<string, string> = {
  hand_count: "Hand",
  deck_count: "Deck",
  cooldown_count: "Cooldown",
  hp: "HP",
  bench_hp: "Bench HP",
  airborne_stack: "Airborne",
  turn: "Turn",
  round: "Round",
};

const STAT_LABEL: Record<string, string> = {
  cost: "Cost",
  delay: "Delay",
  ground_attack: "⬇ Atk",
  anti_air_attack: "⬆ Atk",
  advantage: "Advantage",
};

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

function modifierText(mod: StatModifier): string {
  const statLabel = STAT_LABEL[mod.stat] ?? mod.stat;

  if (mod.mode === "scaling") {
    const who = mod.source.target === "enemy" ? "Enemy " : "";
    const check = CHECK_LABEL[mod.source.check] ?? mod.source.check;
    // "per 2 Hand" 처럼 몇 단위당인지 드러낸다 (divisor 1이면 생략)
    const per = mod.divisor && mod.divisor > 1 ? `per ${mod.divisor} ${who}${check}` : `per ${who}${check}`;
    const over = mod.baseline ? ` over ${mod.baseline}` : "";
    const cap = mod.max !== undefined ? ` (max ${signed(mod.max)})` : "";
    return `${per}${over} → ${statLabel} ${signed(mod.perUnit)}${cap}`;
  }

  const { condition } = mod;
  const who = condition.target === "enemy" ? "Enemy " : "";
  const check = CHECK_LABEL[condition.check] ?? condition.check;
  return `${who}${check} ${condition.op} ${condition.value} → ${statLabel} ${signed(mod.delta)}`;
}

/** 실효 값 + 원래 값과의 차이. 좋아진 쪽/나빠진 쪽을 다른 스타일로 */
function StatItem({ label, value, base, lowerIsBetter = false }: {
  label: string;
  value: number;
  base: number;
  lowerIsBetter?: boolean;
}) {
  const delta = value - base;
  const better = lowerIsBetter ? delta < 0 : delta > 0;
  return (
    <div className={styles.metaItem}>
      <span className={styles.metaLabel}>{label}</span>
      <span className={styles.metaValue}>
        {value}
        {delta !== 0 && (
          <span className={better ? styles.modActive : styles.modMalus}>({signed(delta)})</span>
        )}
      </span>
    </div>
  );
}

export default function CardDetailModal({
  cardId,
  onClose,
  gameState,
  playerId,
}: {
  cardId: string;
  onClose: () => void;
  gameState?: GameState;
  playerId?: PlayerId;
}) {
  // 0 = PNG, 1 = SVG 폴백, 2 = 둘 다 없음(숨김)
  const [artIdx, setArtIdx] = useState(0);
  const card = getCard(cardId);
  if (!card) return null;

  // 게임 상태가 있으면 핸드와 같은 실효 스탯, 없으면(덱 목록 등) 원래 스탯
  const stats = gameState && playerId
    ? deriveCardStats(gameState, playerId, card.id)
    : {
        cost: card.cost,
        delay: card.delay,
        groundAttack: card.groundAttack ?? 0,
        antiAirAttack: card.antiAirAttack ?? 0,
        advantage: card.advantage ?? 0,
      };
  // statModifier 목록에서 "지금 발동 중인 조건"을 강조하는 용도로만 쓴다 (수치 계산은 위 stats)
  const activeMods = gameState && playerId && card.statModifiers
    ? evaluateModifiers(gameState, playerId, card.statModifiers)
    : null;

  return (
    <div className={styles.overlay} onPointerDown={onClose}>
      <div
        className={styles.panel}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* 헤더: 이름 + 닫기 */}
        <div className={styles.header}>
          <span className={styles.headerName}>{card.name}</span>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* 일러스트 — 카드 ID 기반 경로. PNG → SVG 순으로 시도, 둘 다 없으면 숨김 */}
        {artIdx < 2 && (
          <div className={styles.artWrap}>
            <img
              src={cardArtSrcs(card.id)[artIdx]}
              alt=""
              className={styles.artImg}
              onError={() => setArtIdx((i) => i + 1)}
            />
          </div>
        )}

        {/* 메타 행: 코스트 · 딜레이 · 공격 스탯 — 핸드와 같은 deriveCardStats 값.
            괄호 안은 카드 원래 값과의 차이 (버프·어드밴티지·statModifiers 전부 반영) */}
        <div className={styles.metaRow}>
          <StatItem label="Cost" value={stats.cost} base={card.cost} lowerIsBetter />
          <div className={styles.metaDivider} />
          <StatItem label="Delay" value={stats.delay} base={card.delay} lowerIsBetter />
          {card.cardType === "attack" ? (
            <>
              <div className={styles.metaDivider} />
              <StatItem label="⬇ Atk" value={stats.groundAttack} base={card.groundAttack ?? 0} />
              <div className={styles.metaDivider} />
              <StatItem label="⬆ Atk" value={stats.antiAirAttack} base={card.antiAirAttack ?? 0} />
              <div className={styles.metaDivider} />
              <StatItem label="Advantage" value={stats.advantage} base={card.advantage ?? 0} />
            </>
          ) : null}
        </div>

        {/* 카드 텍스트 */}
        <p className={styles.text}>{card.text}</p>

        {/* 효과 목록 */}
        <div className={styles.effectList}>
          {card.effects.map((eff, i) => (
            <div key={i} className={styles.effectRow}>
              <span className={styles.effBadge}>
                {effectLabel(eff.type, eff.damageType)}
              </span>
              {eff.value !== undefined && (
                <span className={styles.effValue}>{eff.value}</span>
              )}
              {eff.target && (
                <span className={styles.effTarget}>{eff.target}</span>
              )}
            </div>
          ))}
        </div>

        {/* StatModifier 목록 */}
        {card.statModifiers && card.statModifiers.length > 0 && (
          <div className={styles.modifierList}>
            {card.statModifiers.map((mod, i) => {
              const active = activeMods !== null;
              const stat = mod.stat as keyof typeof activeMods;
              const isActive = active && activeMods && (activeMods[stat] ?? 0) !== 0;
              return (
                <div
                  key={i}
                  className={[
                    styles.modifierRow,
                    isActive ? styles.modifierActive : styles.modifierInactive,
                  ].join(" ")}
                >
                  {modifierText(mod)}
                </div>
              );
            })}
          </div>
        )}

        {/* 태그 */}
        {card.tags && card.tags.length > 0 && (
          <div className={styles.tagRow}>
            {card.tags.map((t) => (
              <span key={t} className={styles.tagBadge}>{t}</span>
            ))}
          </div>
        )}

        {/* 사용 조건 */}
        {card.useCondition && (
          <div className={styles.condition}>
            {card.useCondition === "ground"
              ? "⬇ Ground only (not airborne)"
              : "⬆ Airborne only"}
          </div>
        )}
      </div>
    </div>
  );
}
