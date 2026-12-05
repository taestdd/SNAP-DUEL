"use client";

/**
 * 카드 일러스트 하니스 — 전체 카드의 일러스트를 한 화면에서 확인한다.
 * - 원본 일러스트(PNG → SVG 폴백)와 실제 손패 카드(CardView handMode)를 나란히 표시
 * - 일러스트 출처(PNG / SVG / 없음)로 필터
 * - 첫 번째 태그 기준으로 묶어 계열별 색 통일 여부를 보기 쉽게 한다
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useGameData } from "@/hooks/useGameData";
import { getAllCards } from "@/game/engine/cards";
import CardView, { cardArtSrcs } from "@/components/game/CardView";
import styles from "./page.module.css";

type ArtSource = "png" | "svg" | "none";
type Filter = "all" | ArtSource;

function probe(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

async function detectSource(cardId: string): Promise<ArtSource> {
  const [png, svg] = cardArtSrcs(cardId);
  if (await probe(png)) return "png";
  if (await probe(svg)) return "svg";
  return "none";
}

const SOURCE_LABEL: Record<ArtSource, string> = { png: "PNG", svg: "SVG", none: "없음" };

export default function CardArtHarness() {
  const status = useGameData();
  const [sources, setSources] = useState<Record<string, ArtSource>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [showCard, setShowCard] = useState(true);

  const cards = useMemo(
    () => (status === "ready" ? Object.values(getAllCards()).sort((a, b) => a.id.localeCompare(b.id)) : []),
    [status],
  );

  useEffect(() => {
    if (cards.length === 0) return;
    let cancelled = false;
    Promise.all(cards.map(async (c) => [c.id, await detectSource(c.id)] as const)).then((entries) => {
      if (!cancelled) setSources(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [cards]);

  const counts = useMemo(() => {
    const c = { all: cards.length, png: 0, svg: 0, none: 0 };
    for (const card of cards) {
      const s = sources[card.id];
      if (s) c[s]++;
    }
    return c;
  }, [cards, sources]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = cards.filter((c) => {
      if (filter !== "all" && sources[c.id] !== filter) return false;
      if (!q) return true;
      return c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || (c.tags ?? []).some((t) => t.toLowerCase().includes(q));
    });
    const map = new Map<string, typeof visible>();
    for (const c of visible) {
      const key = c.tags?.[0] ?? "공통";
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return [...map.entries()];
  }, [cards, sources, filter, query]);

  if (status === "loading") return <div className={styles.page}>카드 데이터 불러오는 중…</div>;
  if (status === "error") return <div className={styles.page}>카드 데이터를 불러오지 못했습니다.</div>;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>카드 일러스트 하니스</h1>
          <Link href="/admin" className={styles.back}>← 어드민</Link>
        </div>
        <div className={styles.controls}>
          {(["all", "png", "svg", "none"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              className={[styles.filterBtn, filter === f ? styles.filterActive : ""].join(" ")}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "전체" : SOURCE_LABEL[f]} {counts[f]}
            </button>
          ))}
          <input
            className={styles.search}
            placeholder="ID · 이름 · 태그 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className={styles.toggle}>
            <input type="checkbox" checked={showCard} onChange={(e) => setShowCard(e.target.checked)} />
            손패 카드 같이 보기
          </label>
        </div>
      </header>

      {groups.map(([tag, list]) => (
        <section key={tag} className={styles.group}>
          <h2 className={styles.groupTitle}>
            {tag} <span className={styles.groupCount}>{list.length}</span>
          </h2>
          <div className={styles.grid}>
            {list.map((card) => {
              const src = sources[card.id];
              return (
                <div key={card.id} className={styles.tile}>
                  <div className={styles.artBox}>
                    {src && src !== "none" ? (
                      <img src={cardArtSrcs(card.id)[src === "png" ? 0 : 1]} alt={card.name} className={styles.art} />
                    ) : (
                      <div className={styles.noArt}>{src ? "일러스트 없음" : "…"}</div>
                    )}
                    {src && <span className={[styles.badge, styles[`badge_${src}`]].join(" ")}>{SOURCE_LABEL[src]}</span>}
                  </div>
                  {showCard && (
                    <div className={styles.cardSlot}>
                      <CardView cardId={card.id} disabled={false} selected={false} onClick={() => {}} />
                    </div>
                  )}
                  <div className={styles.meta}>
                    <div className={styles.name}>{card.name}</div>
                    <code className={styles.id}>{card.id}</code>
                    {card.tags && card.tags.length > 0 && <div className={styles.tags}>{card.tags.join(" · ")}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
