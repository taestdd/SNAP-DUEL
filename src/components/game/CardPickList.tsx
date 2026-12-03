"use client";

import { useState } from "react";
import { getCard } from "@/game/engine/cards";
import CardListItem from "./CardListItem";
import CardView from "./CardView";
import styles from "./CardPickList.module.css";

interface Props {
  candidates: string[];
  count: number;
  confirmLabel?: string;
  onConfirm: (cardIds: string[], keys: string[]) => void;
  onSkip?: () => void;
  /** true 면 정확히 count 장을 골라야 확정할 수 있다 (기본: 1장 이상) */
  requireExact?: boolean;
  renderExtra?: (cardId: string) => React.ReactNode;
  /** "grid" 면 카드를 바둑판 배열로 보여준다 (기본은 목록) */
  layout?: "list" | "grid";
  /** grid 레이아웃에서 카드 길게 누르면 상세 보기 */
  onInspect?: (cardId: string) => void;
}

export default function CardPickList({
  candidates,
  count,
  confirmLabel = "Confirm",
  onConfirm,
  onSkip,
  requireExact = false,
  renderExtra,
  layout = "list",
  onInspect,
}: Props) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggleCard(cardId: string, listIndex: number) {
    const key = `${cardId}::${listIndex}`;
    setSelected((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= count) return prev;
      return [...prev, key];
    });
  }

  function handleConfirm() {
    onConfirm(selected.map((key) => key.split("::")[0]), selected);
  }

  const selectedCount = selected.length;
  const sorted = [...candidates.map((cardId, idx) => ({ cardId, idx }))]
    .sort((a, b) => {
      const ca = getCard(a.cardId);
      const cb = getCard(b.cardId);
      return (ca?.cost ?? 0) - (cb?.cost ?? 0)
        || (ca?.delay ?? 0) - (cb?.delay ?? 0)
        || (ca?.name ?? a.cardId).localeCompare(cb?.name ?? b.cardId);
    });

  return (
    <>
      <div className={layout === "grid" ? styles.cardGrid : styles.cardList}>
        {candidates.length === 0 ? (
          <div className={styles.empty}>선택 가능한 카드가 없습니다.</div>
        ) : (
          sorted.map(({ cardId, idx }) => {
            const key = `${cardId}::${idx}`;
            const isSelected = selected.includes(key);
            const isDisabled = !isSelected && selectedCount >= count;
            if (layout === "grid") {
              return (
                <div key={key} className={styles.gridCell}>
                  <CardView
                    cardId={cardId}
                    handMode
                    selected={isSelected}
                    disabled={isDisabled}
                    onClick={() => toggleCard(cardId, idx)}
                    onLongPress={onInspect ? () => onInspect(cardId) : undefined}
                  />
                  {isSelected && (
                    <span className={styles.pickOrder}>{selected.indexOf(key) + 1}</span>
                  )}
                </div>
              );
            }
            return (
              <CardListItem
                key={key}
                cardId={cardId}
                selected={isSelected}
                disabled={isDisabled}
                onToggle={() => toggleCard(cardId, idx)}
                renderExtra={renderExtra}
              />
            );
          })
        )}
      </div>

      <div className={layout === "grid" ? styles.actionsSticky : styles.actions}>
        <button
          type="button"
          className={styles.confirmBtn}
          disabled={requireExact ? selectedCount !== count : selectedCount === 0}
          onClick={handleConfirm}
        >
          {confirmLabel} ({selectedCount}/{count})
        </button>
        {onSkip && (
          <button type="button" className={styles.skipBtn} onClick={onSkip}>
            Skip
          </button>
        )}
      </div>
    </>
  );
}
