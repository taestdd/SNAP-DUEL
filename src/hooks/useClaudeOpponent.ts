"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Action, GameState } from "@/game/engine/types";
import { selectCard, shouldTag, selectDraftCards, selectDiscards } from "@/game/engine/ai";
import { getCard } from "@/game/engine/cards";

/** 기보 다운로드용 — Claude가 내린 결정 하나의 요약 + 판단 근거 */
export type ClaudeDecisionEntry = {
  round: number;
  turn: number;
  kind: "setup" | "selection" | "draft" | "discard";
  /** 사람이 읽을 수 있는 결정 요약 (카드 이름 기준) */
  summary: string;
  /** Claude가 tool 응답에 남긴 이유. API 실패 등으로 로컬 규칙 폴백된 경우 null */
  reasoning: string | null;
};

function cardName(id: string): string {
  return getCard(id)?.name ?? id;
}

type DecisionKind = ClaudeDecisionEntry["kind"];
const DRAFT_COUNT = 3;

/**
 * 지금 AI가 내려야 할 결정의 식별 키 (해당 결정 지점이 아니면 null).
 * 같은 키로는 요청을 한 번만 보내고, 응답이 왔을 때 키가 그대로일 때만 디스패치한다 —
 * 그 사이 게임이 다른 지점으로 넘어갔다면 늦게 온 응답은 버린다.
 */
function decisionKey(state: GameState, kind: DecisionKind): string | null {
  switch (kind) {
    case "setup": {
      const aiTurn =
        (state.phase === "SETUP_INIT" && state.initiative === "AI") ||
        (state.phase === "SETUP_OTHER" && state.initiative === "P1");
      return aiTurn ? `${state.round}:${state.turn}:${state.phase}` : null;
    }
    case "selection": {
      const ps = state.phase === "WAITING_SELECTION" ? state.pendingSelection : null;
      if (!ps || ps.selectingPlayer !== "AI") return null;
      // round:turn까지 넣는다 — 다음 턴에 같은 카드가 같은 후보로 다시 물으면 새 결정이다
      return `${state.round}:${state.turn}:${ps.sourceCardId}:${ps.candidates.join(",")}:${ps.count}`;
    }
    case "draft":
      return state.phase === "ROUND_DRAFT" && state.draftSelections.AI === null ? `${state.round}` : null;
    case "discard": {
      const pd = state.phase === "WAITING_DISCARD" ? state.pendingDiscard : null;
      if (!pd || pd.player !== "AI") return null;
      return `${state.round}:${state.turn}:${pd.candidates.join(",")}:${pd.count}`;
    }
  }
}

/**
 * "Claude 상대" 모드 — 4개 AI 결정 지점(SETUP/선택효과/드래프트/버리기)을
 * /api/ai/move에 위임한다. 로컬 규칙 AI(ai.ts 직접 호출) 대신 쓰이는 훅으로,
 * page.tsx의 로컬 효과들과 정확히 같은 트리거 조건 위에서 동작한다.
 *
 * 서버는 Claude 응답을 검증하고 실패 시 자체적으로 로컬 규칙 폴백을 반환하지만,
 * fetch 자체가 실패(네트워크 단절 등)하면 서버에 닿지도 못하므로 그 경우엔
 * 여기서도 같은 로컬 규칙으로 즉시 폴백한다 — API가 완전히 죽어도 게임이
 * 멈추지 않아야 한다.
 *
 * decisionLog는 GameState가 아니라 이 훅 안에서만 쌓인다 — 게임 결과에
 * 영향을 주지 않는 분석용 부가 데이터라 리듀서/온라인 동기화에 태울 이유가
 * 없다(Claude 상대는 싱글플레이 전용이라 flipState 미러링 대상도 아니다).
 */
export function useClaudeOpponent(
  state: GameState,
  dispatch: React.Dispatch<Action>,
  opts: {
    enabled: boolean;
    isTagAnimating: boolean;
    /** 이 판에서 AI가 쓰는 덱의 전략 지침 (DeckDef.aiStrategyHint) — 있으면 매 요청에 함께 실린다 */
    deckHint?: string;
  },
): { thinking: boolean; decisionLog: ClaudeDecisionEntry[] } {
  const { enabled, isTagAnimating, deckHint } = opts;
  const [inFlight, setInFlight] = useState(0);
  const [decisionLog, setDecisionLog] = useState<ClaudeDecisionEntry[]>([]);
  /** 결정 지점별로 마지막으로 요청을 보낸 키 — 같은 결정을 두 번 묻지 않는다 */
  const requestedRef = useRef<Partial<Record<DecisionKind, string>>>({});

  /** 응답 도착 시점에 그 결정이 아직 유효한지 — 최신 state로 판단한다 */
  const isStillPending = useEffectEvent((kind: DecisionKind, key: string) =>
    enabled && decisionKey(state, kind) === key,
  );

  /**
   * 결정 하나를 요청하고, 응답(또는 fetch 실패 시 로컬 규칙 폴백)이 아직 유효하면 반영한다.
   * effect의 정리 함수로 취소하지 않는다 — 취소 후 같은 키로 재실행되면 중복 방지에 걸려
   * 결정이 영영 디스패치되지 않는다(StrictMode의 마운트 재실행이 그 예). 대신 도착 시점에
   * 키를 다시 확인해 늦은 응답만 버린다.
   */
  const request = useEffectEvent(<T,>(
    kind: DecisionKind,
    key: string,
    body: object,
    fallback: () => T,
    apply: (decision: T) => ClaudeDecisionEntry["summary"],
    reasoningOf: (decision: T) => string | null,
  ) => {
    if (requestedRef.current[kind] === key) return;
    requestedRef.current[kind] = key;

    const { round, turn } = state;
    setInFlight((n) => n + 1);
    fetch("/api/ai/move", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(deckHint ? { ...body, deckHint } : body),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`ai/move ${res.status}`);
        return res.json() as Promise<T>;
      })
      .catch(fallback)
      .then((decision) => {
        if (!isStillPending(kind, key)) return;
        const summary = apply(decision);
        setDecisionLog((prev) => [...prev, { round, turn, kind, summary, reasoning: reasoningOf(decision) }]);
      })
      .finally(() => setInFlight((n) => n - 1));
  });

  // ── SETUP: 카드 선택 + 태그 ──────────────────────────────────────────────
  const setupKey = enabled && !isTagAnimating ? decisionKey(state, "setup") : null;
  const requestSetup = useEffectEvent((key: string) => {
    type D = { tag: boolean; play: { id: string; idx: number } | null; reasoning: string | null };
    request<D>(
      "setup", key, { kind: "setup", state },
      () => ({ tag: shouldTag(state, "AI"), play: selectCard(state, "AI"), reasoning: null }),
      (d) => {
        dispatch({ type: "AI/SETUP_DECIDE", tag: d.tag, play: d.play });
        const cardPart = d.play ? `${cardName(d.play.id)} 사용` : "패스";
        return d.tag ? `${cardPart} + 태그` : cardPart;
      },
      (d) => d.reasoning,
    );
  });
  useEffect(() => { if (setupKey) requestSetup(setupKey); }, [setupKey]);

  // ── WAITING_SELECTION: 카드 선택 효과 ────────────────────────────────────
  const selectionKey = enabled ? decisionKey(state, "selection") : null;
  const requestSelection = useEffectEvent((key: string) => {
    const ps = state.pendingSelection!;
    type D = { selectedCards: string[]; reasoning: string | null };
    request<D>(
      "selection", key, { kind: "selection", state },
      () => ({ selectedCards: ps.candidates.slice(0, ps.count), reasoning: null }),
      ({ selectedCards }) => {
        if (selectedCards.length > 0) dispatch({ type: "SELECTION/CONFIRM", selectedCards });
        else dispatch({ type: "SELECTION/SKIP" });
        return selectedCards.length > 0 ? `선택: ${selectedCards.map(cardName).join(", ")}` : "선택 안 함";
      },
      (d) => d.reasoning,
    );
  });
  useEffect(() => { if (selectionKey) requestSelection(selectionKey); }, [selectionKey]);

  // ── ROUND_DRAFT ──────────────────────────────────────────────────────────
  const draftKey = enabled ? decisionKey(state, "draft") : null;
  const requestDraft = useEffectEvent((key: string) => {
    type D = { cardIds: string[]; reasoning: string | null };
    request<D>(
      "draft", key, { kind: "draft", state, count: DRAFT_COUNT },
      () => ({ cardIds: selectDraftCards(state, "AI", DRAFT_COUNT), reasoning: null }),
      ({ cardIds }) => {
        dispatch({ type: "SUBMIT_DRAFT", player: "AI", cardIds });
        return `드래프트: ${cardIds.map(cardName).join(", ")}`;
      },
      (d) => d.reasoning,
    );
  });
  useEffect(() => { if (draftKey) requestDraft(draftKey); }, [draftKey]);

  // ── WAITING_DISCARD: AI 자기 초과분 ──────────────────────────────────────
  const discardKey = enabled ? decisionKey(state, "discard") : null;
  const requestDiscard = useEffectEvent((key: string) => {
    const pd = state.pendingDiscard!;
    type D = { discardCards: string[]; reasoning: string | null };
    request<D>(
      "discard", key, { kind: "discard", state },
      () => ({ discardCards: selectDiscards(state, "AI", pd.count), reasoning: null }),
      ({ discardCards }) => {
        dispatch({ type: "DISCARD/CONFIRM", discardCards });
        return `버림: ${discardCards.map((k) => cardName(k.split("::")[0])).join(", ")}`;
      },
      (d) => d.reasoning,
    );
  });
  useEffect(() => { if (discardKey) requestDiscard(discardKey); }, [discardKey]);

  return { thinking: inFlight > 0, decisionLog };
}
