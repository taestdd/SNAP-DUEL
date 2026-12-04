/**
 * 어드민 API 응답을 확인한다 — 실패 응답({ error })을 데이터로 착각하지 않도록
 * !ok면 서버가 준 메시지(문자열일 때)로 던진다.
 * 예전엔 에러 객체를 목록으로 렌더하다 화면이 깨졌다 (어드민 목록·덱 편집기).
 */
export async function readAdminResponse(res: Response): Promise<unknown> {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const error = body && typeof body === "object" ? (body as { error?: unknown }).error : undefined;
    throw new Error(typeof error === "string" ? error : `요청 실패 (${res.status})`);
  }
  return body;
}
