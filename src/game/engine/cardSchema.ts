import { z } from "zod";
import { ACTION_TAG_TO_POSE, CARD_TAGS } from "./types";

const ACTION_TAG_KEYS = Object.keys(ACTION_TAG_TO_POSE) as [
  keyof typeof ACTION_TAG_TO_POSE,
  ...(keyof typeof ACTION_TAG_TO_POSE)[]
];
export const ActionTagSchema = z.enum(ACTION_TAG_KEYS);

export const HitPoseSchema = z.enum(["hit_weak", "hit_strong", "hit_aerial"]);

/** 태그 목록의 단일 진실원은 types.ts의 CARD_TAGS — 새 태그는 그쪽에만 추가한다 */
export const CardTagSchema = z.enum(CARD_TAGS);

export const EffectTypeSchema = z.enum([
  "damage", "block", "draw", "draw_tagged",
  "heal", "buff_attack", "tag", "airborne", "move_cards", "shuffle", "generate", "buff", "poison",
]);

export const DamageTypeSchema = z.enum(["ground", "anti-air"]);

export const TargetSchema = z.enum(["self", "enemy"]);

/** heal 대상 캐릭터 — 미지정 시 활성 캐릭터 */
export const HealCharacterSchema = z.enum(["active", "bench"]);

export const CardZoneSchema = z.enum(["hand", "deck", "trash", "cooldown", "queue"]);

export const DeckInsertPositionSchema = z.enum(["top", "bottom", "random"]);

export const UseConditionSchema = z.enum(["ground", "airborne"]);

export const CardTypeSchema = z.enum(["attack", "skill"]);

export const ConditionCheckSchema = z.enum([
  "hand_count", "deck_count", "cooldown_count",
  "hp", "bench_hp", "airborne_stack",
  "turn", "round",
]);

export const CompareOpSchema = z.enum(["<", ">", "="]);

export const StatTargetSchema = z.enum([
  "cost", "delay", "ground_attack", "anti_air_attack", "advantage", "attack",
]);

export const BuffScopeSchema = z.enum(["player", "character"]);

/** 지속 방식 — turns: 턴 시작마다 감소 / uses: 필터에 맞는 카드를 쓸 때만 감소 */
export const BuffDurationInputSchema = z.object({
  type: z.enum(["turns", "uses"]),
  value: z.number().int().min(1),
});

/**
 * 영향받을 카드 한정. 지정 조건을 모두 만족해야 하고(AND), tags는 하나만 맞아도 통과(OR).
 * statRange는 **base 스탯**으로 판정한다 (버프가 스스로 조건을 무너뜨리지 않도록).
 */
export const BuffFilterSchema = z.object({
  cardType: CardTypeSchema.optional(),
  tags: z.array(CardTagSchema).optional(),
  statRange: z.object({
    stat: StatTargetSchema,
    min: z.number().int().optional(),
    max: z.number().int().optional(),
  }).optional(),
});

export const StatSourceSchema = z.object({
  check: ConditionCheckSchema,
  target: TargetSchema,
});

export const ModifierConditionSchema = StatSourceSchema.extend({
  op: CompareOpSchema,
  value: z.number().int(),
});

/** 임계값 보정 — mode 생략 시 이 형태로 해석 (기존 Firestore 카드 호환) */
export const ThresholdModifierSchema = z.object({
  mode: z.literal("threshold").optional(),
  condition: ModifierConditionSchema,
  stat: StatTargetSchema,
  delta: z.number().int(),
});

/** 비례 보정 — delta = clamp(trunc((source - baseline) * perUnit / divisor), min, max) */
export const ScalingModifierSchema = z.object({
  mode: z.literal("scaling"),
  source: StatSourceSchema,
  stat: StatTargetSchema,
  perUnit: z.number().int(),
  baseline: z.number().int().optional(),
  divisor: z.number().int().min(1).optional(),
  min: z.number().int().optional(),
  max: z.number().int().optional(),
});

/** scaling을 먼저 시도 — mode 리터럴로 갈리므로 구 카드는 threshold로 안전하게 떨어진다 */
export const StatModifierSchema = z.union([ScalingModifierSchema, ThresholdModifierSchema]);

export const CardEffectSchema = z.object({
  type: EffectTypeSchema,
  value: z.number().optional(),
  target: TargetSchema.optional(),
  toTarget: TargetSchema.optional(),
  damageType: DamageTypeSchema.optional(),
  fromZone: CardZoneSchema.optional(),
  toZone: CardZoneSchema.optional(),
  toPosition: DeckInsertPositionSchema.optional(),
  count: z.number().int().min(1).optional(),
  userSelects: z.boolean().optional(),
  tag: CardTagSchema.optional(),
  zone: CardZoneSchema.optional(),
  cardId: z.string().optional(),
  character: HealCharacterSchema.optional(),
  stat: StatTargetSchema.optional(),
  buffScope: BuffScopeSchema.optional(),
  buffDuration: BuffDurationInputSchema.optional(),
  buffFilter: BuffFilterSchema.optional(),
  label: z.string().optional(),
  poisonTurns: z.number().int().min(1).optional(),
});

/**
 * 엄격 작성(write)용 효과 스키마 — 효과 타입별 필수 필드를 강제하는 판별 유니온.
 * 어드민 저장·CSV 임포트 등 "새로 쓰는" 경로에서만 사용한다.
 * 읽기(CardEffectSchema)는 기존 Firestore 데이터 호환을 위해 관대하게 유지한다.
 *
 * 미지정 시 무동작(no-op)이 되는 필드만 필수로 지정:
 *   - value가 없으면 0 → 무의미해지는 효과(damage/block/draw/heal/buff_attack)
 *   - airborne.value는 0(착지)도 유효하므로 min(0)
 *   - generate.cardId / draw_tagged.tag는 없으면 완전 무동작 → 필수
 * (알 수 없는 키는 discriminatedUnion 기본 동작대로 제거됨 — 폼 잔여 필드 허용)
 */
const CardEffectStrictSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("damage"), value: z.number().int().min(1), damageType: DamageTypeSchema.optional(), target: TargetSchema.optional() }),
  z.object({ type: z.literal("block"), value: z.number().int().min(1), target: TargetSchema.optional() }),
  z.object({ type: z.literal("draw"), value: z.number().int().min(1), target: TargetSchema.optional() }),
  z.object({ type: z.literal("heal"), value: z.number().int().min(1), target: TargetSchema.optional(), character: HealCharacterSchema.optional() }),
  z.object({ type: z.literal("buff_attack"), value: z.number().int().min(1), target: TargetSchema.optional() }),
  z.object({ type: z.literal("tag"), target: TargetSchema.optional() }),
  z.object({ type: z.literal("airborne"), value: z.number().int().min(0), target: TargetSchema.optional() }),
  z.object({ type: z.literal("shuffle"), zone: CardZoneSchema.optional(), target: TargetSchema.optional() }),
  z.object({
    type: z.literal("generate"),
    cardId: z.string().min(1),
    count: z.number().int().min(1).optional(),
    toZone: CardZoneSchema.optional(),
    toPosition: DeckInsertPositionSchema.optional(),
    target: TargetSchema.optional(),
  }),
  z.object({
    type: z.literal("draw_tagged"),
    tag: CardTagSchema,
    value: z.number().int().min(1).optional(),
    zone: CardZoneSchema.optional(),
    target: TargetSchema.optional(),
  }),
  z.object({
    type: z.literal("buff"),
    stat: StatTargetSchema,
    // 증감량 — 음수(디버프) 허용, 0은 무동작이라 거부
    value: z.number().int().refine((n) => n !== 0, "증감량은 0이 될 수 없습니다"),
    target: TargetSchema.optional(),
    buffScope: BuffScopeSchema.optional(),
    buffDuration: BuffDurationInputSchema.optional(),
    buffFilter: BuffFilterSchema.optional(),
    label: z.string().optional(),
  }),
  z.object({
    type: z.literal("poison"),
    // 틱당 데미지 — 0 이하는 무동작이라 거부
    value: z.number().int().min(1),
    poisonTurns: z.number().int().min(1).optional(),
    target: TargetSchema.optional(),
    buffScope: BuffScopeSchema.optional(),
    label: z.string().optional(),
  }),
  z.object({
    type: z.literal("move_cards"),
    fromZone: CardZoneSchema.optional(),
    toZone: CardZoneSchema.optional(),
    toPosition: DeckInsertPositionSchema.optional(),
    count: z.number().int().min(1).optional(),
    tag: CardTagSchema.optional(),
    userSelects: z.boolean().optional(),
    target: TargetSchema.optional(),
    toTarget: TargetSchema.optional(),
  }),
]);

export const AltCostHpSchema = z.object({
  type: z.literal("hp"),
  amount: z.number().int().min(1),
});

export const AltCostMoveCardsSchema = z.object({
  type: z.literal("move_cards").optional(),
  target: TargetSchema.optional(),
  fromZone: CardZoneSchema,
  toZone: CardZoneSchema,
  toPosition: DeckInsertPositionSchema.optional(),
  count: z.number().int().min(1),
  tag: CardTagSchema.optional(),
  userSelects: z.boolean().optional(),
});

export const AltCostSchema = z.union([AltCostHpSchema, AltCostMoveCardsSchema]);

export const AdditionalCostSchema = z.object({
  requires: z.array(z.object({
    cardId: z.string().min(1),
    zone: CardZoneSchema,
    count: z.number().int().min(1),
  })).min(1),
  consumeTo: CardZoneSchema,
});

export const HitTimingSchema = z.object({
  frame: z.number().int().min(0),
  ground: HitPoseSchema,
  airborne: HitPoseSchema,
  freeze: z.number().int().min(0).optional(),
  zoom: z.number().min(1).optional(),
});

/**
 * 읽기 호환: 구 필드명(speed/gain, statModifiers.stat "speed"/"gain")을
 * 새 이름(delay/advantage)으로 변환해 수용한다.
 * Firestore 마이그레이션(scripts/migrate-delay-advantage.ts) 전의 기존 문서도
 * 정상 파싱되도록 보장. 쓰기 경로(어드민/CSV 임포트)는 항상 새 키로 저장하므로
 * 마이그레이션 완료 후 이 preprocess는 제거해도 된다.
 */
function acceptLegacyCardKeys(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const obj = { ...(raw as Record<string, unknown>) };
  if (obj.delay === undefined && obj.speed !== undefined) obj.delay = obj.speed;
  if (obj.advantage === undefined && obj.gain !== undefined) obj.advantage = obj.gain;
  delete obj.speed;
  delete obj.gain;
  if (Array.isArray(obj.statModifiers)) {
    obj.statModifiers = obj.statModifiers.map((m) => {
      if (typeof m !== "object" || m === null) return m;
      const mod = { ...(m as Record<string, unknown>) };
      if (mod.stat === "speed") mod.stat = "delay";
      if (mod.stat === "gain") mod.stat = "advantage";
      return mod;
    });
  }
  return obj;
}

const CardObjectSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9_-]+$/, "id는 소문자, 숫자, 언더스코어, 하이픈만 허용"),
  name: z.string().min(1),
  cardType: CardTypeSchema.optional(),
  cost: z.number().int().min(0),
  delay: z.number().int().min(0),
  groundAttack: z.number().int().min(0).optional(),
  antiAirAttack: z.number().int().min(0).optional(),
  advantage: z.number().int().min(0),
  effects: z.array(CardEffectSchema).default([]),
  text: z.string(),
  useCondition: UseConditionSchema.optional(),
  tags: z.array(CardTagSchema).optional(),
  actionTag: ActionTagSchema.optional(),
  actionTagAirborne: ActionTagSchema.optional(),
  hitTimings: z.array(HitTimingSchema).optional(),
  superFlash: z.boolean().optional(),
  // 연출 전용 필드 (게임 로직 무관)
  meleeAttack: z.boolean().optional(),
  knockback: z.boolean().optional(),
  statModifiers: z.array(StatModifierSchema).optional(),
  altCost: AltCostSchema.optional(),
  additionalCost: AdditionalCostSchema.optional(),
  generateOnly: z.boolean().optional(),
});

export const CardSchema = z.preprocess(acceptLegacyCardKeys, CardObjectSchema);

export const CardsRecordSchema = z.record(z.string(), CardSchema);

export type CardSchemaType = z.infer<typeof CardSchema>;

/**
 * 엄격 작성용 카드 스키마 — effects를 타입별 필수 필드가 강제되는 판별 유니온으로 검증.
 * 읽기용 CardSchema와 필드 구성은 동일하되 effects 검증만 엄격하다.
 * 구 필드명(speed/gain) 호환 preprocess는 그대로 적용된다.
 */
const CardStrictObjectSchema = CardObjectSchema.extend({
  effects: z.array(CardEffectStrictSchema).default([]),
});

export const CardStrictSchema = z.preprocess(acceptLegacyCardKeys, CardStrictObjectSchema);
