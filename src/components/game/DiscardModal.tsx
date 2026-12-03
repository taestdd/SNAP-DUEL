"use client";

import { useState } from "react";
import CardPickList from "./CardPickList";
import CardDetailModal from "./CardDetailModal";
import type { GameState, PlayerId } from "@/game/engine/types";
import modalStyles from "./CardSelectionModal.module.css";

export default function DiscardModal({
  count,
  candidates,
  onConfirm,
  gameState,
  playerId = "P1",
}: {
  count: number;
  candidates: string[];
  onConfirm: (keys: string[]) => void;
  /** 카드 길게 누르기 상세 보기용 (선택) */
  gameState?: GameState;
  playerId?: PlayerId;
}) {
  const [detailCardId, setDetailCardId] = useState<string | null>(null);

  return (
    <div className={`${modalStyles.overlay} ${modalStyles.sheetOverlay}`}>
      <div className={`${modalStyles.modal} ${modalStyles.sheet}`}>
        <div className={modalStyles.grabber} />
        <div className={modalStyles.header}>
          <h2 className={modalStyles.title}>
            핸드 사이즈 초과 — {count}장을 버리세요
          </h2>
          <div className={modalStyles.subtitle}>
            현재 핸드 {candidates.length}장 → {candidates.length - count}장으로 줄여야 합니다. 버릴 카드 {count}장을 선택하세요. 선택한 카드는 trash로 이동합니다.
          </div>
        </div>

        <CardPickList
          candidates={candidates}
          count={count}
          confirmLabel="버리기"
          requireExact
          layout="grid"
          onInspect={gameState ? setDetailCardId : undefined}
          onConfirm={(_ids, keys) => onConfirm(keys)}
        />

        {detailCardId && gameState && (
          <CardDetailModal
            cardId={detailCardId}
            onClose={() => setDetailCardId(null)}
            gameState={gameState}
            playerId={playerId}
          />
        )}
      </div>
    </div>
  );
}
