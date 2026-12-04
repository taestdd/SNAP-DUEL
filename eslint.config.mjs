import next from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  { ignores: ["node_modules/**", ".next/**", "out/**", "build/**"] },
  ...next,
  ...nextTs,
  {
    // React Compiler 계열 규칙(set-state-in-effect / refs / immutability)은 기본값(error) 그대로 쓴다.
    // 예외가 필요한 곳은 줄 단위 disable + 사유 주석으로 남긴다 (useArenaAnimation의 페이즈 재생 효과).
    rules: {
      // 스프라이트·초상화는 public/의 정적 픽셀아트 PNG이고 onError 폴백을 쓴다 —
      // next/image의 리사이즈·최적화가 필요 없고 오히려 픽셀이 뭉개질 수 있다.
      "@next/next/no-img-element": "off",
    },
  },
];

export default eslintConfig;
