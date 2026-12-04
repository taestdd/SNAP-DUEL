"use client";

import { useReducer, useState, use } from "react";
import { useRouter } from "next/navigation";
import { gameReducer } from "@/game/engine/reducer";
import { createTutorialState } from "@/game/tutorial/tutorialState";
import { TUTORIAL_STAGES } from "@/game/tutorial/tutorialStages";
import { useTagAnimating } from "@/hooks/useTagAnimating";
import { useFlowDriver } from "@/hooks/useFlowDriver";
import { useLocalAiOpponent } from "@/hooks/useLocalAiOpponent";
import GameScreen from "@/components/game/GameScreen";
import TutorialOverlay from "@/components/tutorial/TutorialOverlay";

// 튜토리얼 상단 목표 바(.topBar) 높이만큼 게임 화면을 아래로 밀어 헤더 가림 방지
const TUTORIAL_TOPBAR_HEIGHT = 32;

function TutorialGame({
  stageId,
  onRetry,
  onExit,
}: {
  stageId: string;
  onRetry: () => void;
  onExit: () => void;
}) {
  const router = useRouter();
  const stage = TUTORIAL_STAGES.find((s) => s.id === stageId)!;
  const stageIndex = TUTORIAL_STAGES.indexOf(stage);
  const nextStage = TUTORIAL_STAGES[stageIndex + 1] ?? null;

  const [state, dispatch] = useReducer(
    gameReducer,
    undefined,
    () => createTutorialState(stage),
  );
  const isTagAnimating = useTagAnimating(state);

  // 페이즈 자동 전환 — 싱글플레이와 같은 훅 (튜토리얼은 빈 손패로 시작하는 스테이지가 있어 핸드 확인 생략)
  useFlowDriver(state, dispatch, { paused: isTagAnimating, skipHandCheck: true });
  // AI 결정 — 싱글플레이와 같은 훅 (스테이지에 aiScript가 있으면 리듀서가 스크립트를 따른다)
  const { thinking: isAiThinking } = useLocalAiOpponent(state, dispatch, {
    enabled: true,
    isTagAnimating,
  });

  function handleNextStage() {
    if (nextStage) router.push(`/tutorial/${nextStage.id}`);
  }

  return (
    <div style={{ position: "relative" }}>
      <GameScreen
        state={state}
        dispatch={dispatch}
        isAiThinking={isAiThinking}
        isTagAnimating={isTagAnimating}
        onExit={onExit}
        onRetry={onRetry}
        topInset={TUTORIAL_TOPBAR_HEIGHT}
      />
      <TutorialOverlay
        stage={stage}
        state={state}
        onRetry={onRetry}
        onNextStage={nextStage ? handleNextStage : null}
        onExit={onExit}
      />
    </div>
  );
}

export default function TutorialStagePage({ params }: { params: Promise<{ stageId: string }> }) {
  const { stageId } = use(params);
  const router = useRouter();
  const [retryKey, setRetryKey] = useState(0);

  const stage = TUTORIAL_STAGES.find((s) => s.id === stageId);
  if (!stage) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", color: "#f66" }}>
        스테이지를 찾을 수 없습니다.
      </div>
    );
  }

  return (
    <TutorialGame
      key={retryKey}
      stageId={stageId}
      onRetry={() => setRetryKey((k) => k + 1)}
      onExit={() => router.push("/tutorial")}
    />
  );
}
