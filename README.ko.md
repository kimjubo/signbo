# SignBo
건물 사진에 실제 치수의 3D 간판을 얹고, 업체용 제작 파일(PDF·DXF·SVG·GLB·CSV)을 만든다. 안드로이드 앱과 웹이 같은 화면 코드를 쓴다. 기본은 영어, 설정에서 한국어.

- `app/src/main/assets/js/geom.js` 사진 → 벽 평면·치수·간판 자리 추천
- `art.js` 글자·SVG·이미지 → 윤곽선, `symbols.js` 그림 37종, `sign.js` 3D 간판, `scene.js` 화면, `fab.js` 제작 파일, `i18n.js` 번역·단위, `app.js` UI와 가격
- `app/src/main/java/...` 카메라(중력·초점거리 기록), 파일 선택, 공유
- `web/build.mjs` 웹 배포본 만들기

## 만들기
- 앱: JDK 17, Android SDK 35, Gradle 8.11.1 → `gradle assembleRelease` (`local.properties`에 `sdk.dir` 필요). 지금 APK는 디버그 키 서명이라 Play 스토어에는 못 올린다.
- 웹: `node web/build.mjs https://내주소` → `web/dist` 폴더를 정적 호스팅에 그대로 올린다. https여야 오프라인 저장이 된다.
- 시험: `node test/geom.test.mjs` / 미리보기: `node test/serve.mjs` → http://127.0.0.1:5178

## 간판 용어와 근거
검색 요약으로만 본 값은 (요약)으로 적었다. 제작 전에 업체 규격으로 확인할 것.

| 앱의 값 | 근거 |
|---|---|
| 채널 측판 3in·5in, 전면 아크릴 3/16in, 트림캡 3/4~2in (요약) | [채널 글자 자료](https://files.constantcontact.com/9f5b76ae001/bd679ae7-b116-430b-a843-a0cce30e5d9a.pdf), [전면 발광 지침](https://coda.io/@adam-doll/design-toolkit/front-lit-channel-letter-guidelines-49) |
| 후광 글자와 벽 간격 약 1.5in | [Wikipedia](https://en.wikipedia.org/wiki/Channel_letter) |
| 레이스웨이 높이 8in·12in, 뒤판 깊이 3 5/8in (요약) | 제작사 자료. 레이스웨이 뜻은 [Sign Media](https://www.signmedia.ca/the-differences-between-raceways-and-wireways/) |
| 트림리스 깊이 1.5~4in, 높이 8~42in | [Gemini](https://hub.geminimade.com/knowledge/trimless-channel-metal-face-lit-product-specifications) |
| 벽 간판 돌출 18in 미만 | [Signs of the Times](https://signsofthetimes.com/types-signs/) (2006년 글) |
| 블레이드 아래 8ft 이상, 돌출 3ft 이하 (요약) | [Lisle, IL](https://codelibrary.amlegal.com/codes/lisleil/latest/lisle_il/0-0-0-28579) 한 도시 예시. 지역마다 다르다 |
| 용어 뜻 | [Energy Code Ace](https://energycodeace.com/site/custom/public/reference-ace-2019/Documents/gloss_sign.htm), [Sign Media](https://www.signmedia.ca/?p=51015), [ISA](https://www.signs.org/resources/glossary) |
| 전구 간격 | 근거를 못 찾아 직접 정한 값 |

글꼴은 OFL 또는 Apache 2.0, 그림은 Phosphor Icons(MIT). 원문은 assets 안에 있다.
샘플 사진은 Unsplash의 [Maria Lupan](https://unsplash.com/photos/x2SdB_gN6wo). 스톡 사진 원본은 재배포가 막히니 저장소에 넣지 않는다. 대표 그림은 `test/hero.dev.js`로 다시 만든다.

## 제작 한계

`js/limits.js`가 글자의 가장 가는 곳과 글자 높이를 재서 아래 값보다 작으면 만들 수 있는 가장 작은 크기로 올린다. 벽에 안 들어가면 제작 파일을 막고 이유와 되는 종류를 보여준다. 업계 공통 규격은 없어서 제작사가 공개한 값 가운데 고른 것이다. 업체마다 다르니 최종 확인은 업체가 한다.

| 종류 | 가장 가는 획 | 글자 높이 | 근거 |
|---|---|---|---|
| 채널 글자 | 1.25in (32mm) | 8in (203mm) | [전면 발광 지침](https://coda.io/@adam-doll/design-toolkit/front-lit-channel-letter-guidelines-49) (1.5in 권장), [Sign Media](https://www.signmedia.ca/channel-letters-common-signage-configurations/3/) (8in, 1.5in). [Gemini](https://hub.geminimade.com/knowledge/design-guide-fabricated-aluminum-face-lit)는 2in, 12in로 더 엄격하다 |
| 오픈 채널 네온, 전구 글자 | 1.25in | 8in | 공개된 값을 못 찾아 채널 글자 값을 썼다 (추정) |
| 트림리스 | 0.625in (16mm) | 8in | [Gemini](https://hub.geminimade.com/knowledge/design-guide-trimless-channel-aluminum-face-lit). 세리프는 0.75in |
| 후광 채널 | 1.25in | 6in (152mm) | [후광 지침](https://coda.io/@adam-doll/design-toolkit/halo-lit-channel-letter-guidelines-51) (2in 권장, 1.25in 절대 최소), 높이는 [Gemini](https://hub.geminimade.com/knowledge/design-guide-fabricated-aluminum-halo-lit) |
| 후광 채널, 조명 없음 | 0.7in (18mm) | 3in (76mm) | 위 Gemini의 3~5in 글자 값 |
| 평판 글자, 판 간판 | 0.25in (6mm), 1/4in 이하 판은 0.125in | 2in (51mm), 1/2in 이하 판은 0.75in | [Gemini 아크릴](https://hub.geminimade.com/knowledge/design-guide-flat-cut-acrylic), [금속](https://hub.geminimade.com/knowledge/design-guide-flat-cut-metal) |
| 푸시스루 | 0.375in (10mm) | 2in | [Gemini](https://hub.geminimade.com/knowledge/design-guide-fabricated-metal-push-thru) |
| LED 네온 | 테두리형만 25mm | 4in (102mm) | [Neon Beach](https://sites.google.com/go2impact.com/neon-beach-customer-support-pr/product-overview/minimum-size). 25mm는 같은 글의 굽힘 간격에서 옮긴 추정 |
| 라이트박스, 돌출, 어닝 (시트지) | 1/16in (2mm) | 3/8in (10mm) | [Signs101](https://www.signs101.com/threads/cut-vinyl-question.110529) 업자 글 |

글꼴은 채널 글자의 획 32mm를 지키면서 높이 610mm(24in) 안에서 만들 수 있는 것만 넣는다. 영문 6개·한글 4개 문구를 모두 통과해야 한다(`test/fontfit.dev.js`). 610mm는 우리가 정한 선이다.

그림 기호의 가는 부분은 LED가 안 들어가므로 1/4in 이상이면 통판으로 깎는 것으로 보고 사양에 적는다.
