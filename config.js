/**
 * 오늘의 밥집 — 설정 파일
 * ------------------------------------------------------------------
 * 아래 세 값만 바꾸면 index.html / app.js / style.css 는 건드리지 않아도 됩니다.
 */
window.APP_CONFIG = {
  /**
   * 카카오 JavaScript 키
   * 발급: https://developers.kakao.com → 내 애플리케이션 → 앱 키 → JavaScript 키
   * (플랫폼 → Web 에 사이트 도메인을 꼭 등록해야 동작해요)
   *
   * 비워 두면 "체험 모드"(내장 체험용 샘플 데이터)로 모든 기능이 바로 동작합니다.
   */
  KAKAO_JS_KEY: "90688e7f65d570da0af561014f0e7c73",

  /**
   * 4번째 뽑기 안내 모달의 [구독·팔로우하고 계속하기] 버튼이 열 주소
   * 예: "https://www.threads.net/@계정" / "https://www.youtube.com/@채널"
   * 비워 두면 "아직 구독 링크가 설정되지 않았어요" 안내만 보여 주고 계속 뽑기는 됩니다.
   */
  SUBSCRIBE_URL: "https://www.youtube.com/@todayitemnote",

  /**
   * 하루 무료 뽑기 횟수.
   * 이 횟수를 다 쓰고 다음(4번째) 뽑기를 누를 때 구독·팔로우 안내 모달이 떠요.
   * 0으로 두면 안내 모달을 끕니다.
   */
  FREE_ROLLS_BEFORE_PROMPT: 3
};
