import { useEffect } from "react";
import type { Action, GameState } from "@/game/engine/types";
import { selectDiscards, selectDraftCards } from "@/game/engine/ai";

/** SETUP 카드 선택 전 "생각 중" 연출 시간 (ms) */
const SETUP_THINK_MS = 800;
/** ROUND_DRAFT 제출 전 "생각 중" 연출 시간 (ms) */
const DRAFT_THINK_MS = 800;
const DRAFT_COUNT = 3;

/**
 * 로컬 규칙 AI(ai.ts)가 AI 쪽 결정 4개 지점을 처리하는 훅.
 * 싱글플레이(`/game`)와 튜토리얼이 같은 로직을 쓰도록 한 곳에 모았다.
 * Claude 상대(useClaudeOpponent)와는 `enabled`로 상호 배타적으로 쓴다.
 *
 * - SETUP 카드+태그: `AI/SETUP_AUTO` — 리듀서가 selectCard/shouldTag
 *   (튜토리얼 스크립트가 있으면 스크립트)로 결정
 * - ROUND_DRAFT: selectDraftCards
 * - WAITING_SELECTION(AI 차례): 후보 앞에서부터 count장
 * - WAITING_DISCARD(AI 차례): selectDiscards
 *
 * @returns thinking — SETUP 연출 중 여부 (HP 바 "생각 중" 표시용)
 */
export function useLocalAiOpponent(
  state: GameState,
  dispatch: React.Dispatch<Action>,
  options: { enabled: boolean; isTagAnimating: boolean },
): { thinking: boolean } {
  const { enabled, isTagAnimating } = options;

  // SETUP: 카드+태그 선택. "생각 중"은 별도 state 없이 이 조건 자체다 —
  // 타이머가 AI/SETUP_AUTO를 디스패치하면 페이즈가 넘어가 자연히 false가 된다.
  const setupTurn =
    (state.phase === "SETUP_INIT" && state.initiative === "AI") ||
    (state.phase === "SETUP_OTHER" && state.initiative === "P1");
  const thinking = enabled && setupTurn && !isTagAnimating;
  useEffect(() => {
    if (!thinking) return;
    const t = setTimeout(() => dispatch({ type: "AI/SETUP_AUTO" }), SETUP_THINK_MS);
    return () => clearTimeout(t);
  }, [thinking, state.phase, dispatch]);

  // ROUND_DRAFT: 드래프트 제출
  const draftPending = enabled && state.phase === "ROUND_DRAFT" && state.draftSelections.AI === null;
  useEffect(() => {
    if (!draftPending) return;
    const cardIds = selectDraftCards(state, "AI", DRAFT_COUNT);
    const t = setTimeout(
      () => dispatch({ type: "SUBMIT_DRAFT", player: "AI", cardIds }),
      DRAFT_THINK_MS,
    );
    return () => clearTimeout(t);
    // 드래프트 진입 시점의 덱으로 한 번만 결정한다 (P1 제출로 state가 바뀌어도 재계산 불필요)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftPending, state.round, dispatch]);

  // WAITING_SELECTION: AI 차례면 후보 앞에서부터 선택
  const selection = state.phase === "WAITING_SELECTION" ? state.pendingSelection : null;
  useEffect(() => {
    if (!enabled || !selection || selection.selectingPlayer !== "AI") return;
    const picked = selection.candidates.slice(0, selection.count);
    if (picked.length > 0) dispatch({ type: "SELECTION/CONFIRM", selectedCards: picked });
    else dispatch({ type: "SELECTION/SKIP" });
  }, [enabled, selection, dispatch]);

  // WAITING_DISCARD: AI 자기 초과분 버리기 (P1 것은 DiscardModal 대기)
  const discard = state.phase === "WAITING_DISCARD" ? state.pendingDiscard : null;
  useEffect(() => {
    if (!enabled || !discard || discard.player !== "AI") return;
    dispatch({ type: "DISCARD/CONFIRM", discardCards: selectDiscards(state, "AI", discard.count) });
    // selectDiscards는 진입 시점의 손패로 한 번만 결정한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, discard, dispatch]);

  return { thinking };
}
