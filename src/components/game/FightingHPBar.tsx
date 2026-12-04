"use client";

import { useEffect, useState } from "react";
import type { Combatant } from "@/game/engine/types";
import { CHARACTERS, getCharacter } from "@/game/engine/characters";
import { getBenchChar } from "@/game/engine/stateHelpers";
import styles from "./FightingHPBar.module.css";

const GHOST_DELAY_MS = 500;

export default function FightingHPBar({
  combatant,
  side,
  label,
  isThinking,
  overrideCharacterHp,
  isInitiative = false,
}: {
  combatant: Combatant;
  side: "left" | "right";
  label: string;
  isThinking?: boolean;
  /** ANIMATING 중 표시용 HP 오버라이드. 설정 시 combatant.characterHp 대신 사용 */
  overrideCharacterHp?: Record<string, number>;
  isInitiative?: boolean;
}) {
  const effectiveCharHp = overrideCharacterHp ?? combatant.characterHp;
  const charIds = Object.keys(combatant.characterHp);

  const [ghostHp, setGhostHp] = useState<Record<string, number>>(() => ({ ...effectiveCharHp }));
  const [brokenPortraits, setBrokenPortraits] = useState<Record<string, boolean>>({});

  // 고스트 바: 데미지면 GHOST_DELAY_MS 뒤에 따라 내려오고, 회복·리셋이면 바로 맞춘다.
  // HP 변화 감지는 렌더 중 조정으로 하고, 지연만 effect 타이머가 맡는다.
  const [lastHp, setLastHp] = useState(effectiveCharHp);
  const [pendingGhost, setPendingGhost] = useState<Record<string, number> | null>(null);
  const hpChanged = charIds.some((id) => (effectiveCharHp[id] ?? 0) !== (lastHp[id] ?? 0));
  if (hpChanged) {
    const damaged = charIds.some((id) => (effectiveCharHp[id] ?? 0) < (lastHp[id] ?? 0));
    setLastHp(effectiveCharHp);
    if (damaged) {
      setPendingGhost({ ...effectiveCharHp });
    } else {
      setPendingGhost(null);
      setGhostHp({ ...effectiveCharHp });
    }
  }
  useEffect(() => {
    if (!pendingGhost) return;
    const timer = setTimeout(() => setGhostHp(pendingGhost), GHOST_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pendingGhost]);

  const { activeCharacter } = combatant;
  const isRight = side === "right";
  const benchChar = getBenchChar(combatant);

  function renderPortraits() {
    return (
      <div className={[styles.portraits, isRight ? styles.portraitsRight : ""].join(" ")}>
        {charIds.map((charId) => {
          const isActive = charId === activeCharacter;
          const dead = combatant.characterHp[charId] <= 0;
          return (
            <div
              key={charId}
              className={[
                styles.portrait,
                isActive ? styles.portraitActive : styles.portraitBench,
                isRight ? styles.portraitRight : "",
                dead ? styles.portraitDead : "",
              ].join(" ")}
            >
              {brokenPortraits[charId] ? (
                <div className={styles.portraitFallback}>{(getCharacter(charId)?.name ?? charId).slice(0, 1)}</div>
              ) : (
                <img
                  src={`/sprites/charactor_profile/profile_char_${getCharacter(charId)?.spriteId ?? charId}.png`}
                  alt={getCharacter(charId)?.name ?? charId}
                  className={styles.portraitImg}
                  onError={() => setBrokenPortraits((b) => ({ ...b, [charId]: true }))}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  }

  function renderBar(charId: string, isActive: boolean) {
    const maxHp = CHARACTERS[charId].maxHp;
    const currentHp = Math.max(0, effectiveCharHp[charId]);
    const ghost = Math.max(0, ghostHp[charId] ?? maxHp);
    const mainPct = (currentHp / maxHp) * 100;
    const ghostPct = (ghost / maxHp) * 100;
    const hpColor = mainPct > 50 ? styles.barGreen : mainPct > 25 ? styles.barYellow : styles.barRed;
    const dead = currentHp <= 0;

    return (
      <div
        key={charId}
        className={[
          styles.stackBar,
          isActive ? styles.stackBarActive : styles.stackBarBench,
          isRight ? styles.stackBarRight : "",
        ].join(" ")}
      >
        <div className={styles.barTrack}>
          {!dead && ghostPct > mainPct && (
            <div className={[styles.barFill, styles.barGhost, isRight ? styles.barRight : ""].join(" ")}
              style={{ width: `${ghostPct}%` }} />
          )}
          {!dead && (
            <div className={[styles.barFill, hpColor, isRight ? styles.barRight : ""].join(" ")}
              style={{ width: `${mainPct}%` }} />
          )}
          {dead && <div className={styles.barDead} />}
          <div className={[styles.hpNum, isRight ? styles.hpNumLeft : "", dead ? styles.hpNumDead : "", !dead && mainPct <= 25 ? styles.hpNumLow : ""].join(" ")}>
            {dead ? "KO" : <><b>{currentHp}</b>/{maxHp}</>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={[styles.wrap, isRight ? styles.wrapRight : ""].join(" ")}>
      {/* 초상화 — 플레이어측: 왼쪽, AI측: 오른쪽 */}
      {!isRight && renderPortraits()}

      <div className={styles.content}>
        <div className={[styles.nameRow, isRight ? styles.nameRowRight : ""].join(" ")}>
          <span className={[styles.name, isInitiative ? styles.nameInitiative : ""].join(" ")}>{label}</span>
          {isThinking && <span className={styles.thinking}>Thinking…</span>}
        </div>

        {/* HP 바 2개를 겹쳐 쌓는다: 현재 캐릭터가 앞, 대기 캐릭터가 뒤에서 비껴 나온다.
            벤치가 활성과 다를 때만 두 번째 바를 렌더 (튜토리얼은 캐릭터 1명 → 중복 바·key 충돌 방지) */}
        {(() => {
          const hasBench = benchChar !== activeCharacter;
          return (
            <div className={[styles.barStack, hasBench ? styles.barStackTwo : ""].join(" ")}>
              {hasBench && renderBar(benchChar, false)}
              {renderBar(activeCharacter, true)}
            </div>
          );
        })()}
      </div>

      {/* AI측 초상화는 오른쪽 */}
      {isRight && renderPortraits()}
    </div>
  );
}
