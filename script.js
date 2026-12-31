// 공통 도구와 저장 데이터 (saved: 코인·성공 횟수·장비 단계)
const $ = (i) => document.getElementById(i),
  rand = (a, b) => a + Math.random() * (b - a),
  pick = (a) => a[(Math.random() * a.length) | 0],
  KEY = "gochu-v1";
const saved = {
  coins: 0,
  wins: 0,
  streak: 0,
  best: 0,
  up: [0, 0, 0, 0],
  snd: true,
};
// 특별 손님 기록: next=초대장이 오는 성공 횟수, turn=다음 손님 번호, rich·dentist=성공 횟수
saved.special = { next: 3, turn: 0, rich: 0, dentist: 0 };

// 장비 설정: 이름, 최대 단계(max), 가격(cost), 효과(e)
const TOOLS = ["투명 손가락", "이쑤시개", "칫솔", "전동 칫솔", "구강 세정기"];
const UPS = [
  {
    n: (l) => TOOLS[l],
    max: 4,
    cost: (l) => [120, 300, 700, 1500][l],
    e: (l) => `제거 힘 ${Math.round(power(l) * 100)}%`,
  },
  {
    n: () => "넓은 손길",
    max: 5,
    cost: (l) => Math.round(10 * 1.8 ** l) * 10,
    e: (l) => `닦는 범위 ${Math.round((radius(l) / radius(0)) * 100)}%`,
  },
  {
    n: () => "느긋한 걸음",
    max: 5,
    cost: (l) => Math.round(8 * 1.8 ** l) * 10,
    e: (l) => `제한 시간 ${limit(l)}초`,
  },
  {
    n: () => "매력 향수",
    max: 5,
    cost: (l) => Math.round(10 * 1.9 ** l) * 10,
    e: (l) => `코인 +${l * 15}%`,
  },
];

// 장비 단계(l)별 수치: 제거 힘, 닦는 범위, 제한 시간(초)
function power(l) {
  return (1 + l * 0.55) * (saved.special.dentist ? 1.15 : 1); // 황금 칫솔 보너스 15%
}
function radius(l) {
  return 24 + l * 6;
}
function limit(l) {
  return 14 + l * 1.5;
}

// 특별 손님: hp=단단함 배수, extra=추가 고춧가루, size=크기, coin=코인 배수, strict=하나라도 남으면 보상 없음
const GUESTS = [
  {
    id: "rich",
    name: "재벌 2세",
    rule: "고춧가루가 2배 단단해요.",
    hp: 2,
    extra: 0,
    size: 1,
    coin: 5,
    strict: false,
    top: "#2b1a3a",
    wall: "#7b2d4a",
    floor: "#4d1830",
    says: ["이렇게 완벽한 미소는 처음이에요.", "다음엔 제 별장에서 만나요."],
  },
  {
    id: "dentist",
    name: "치과 의사",
    rule: "작은 고춧가루가 6개 더 있고, 하나만 남아도 보상이 없어요.",
    hp: 1.25,
    extra: 6,
    size: 0.62,
    coin: 4,
    strict: true,
    top: "#f4fbfa",
    wall: "#7fcdbb",
    floor: "#3f8f7d",
    says: [
      "치아 관리가 정말 훌륭하시네요!",
      "제 환자분들께 보여 드리고 싶어요.",
    ],
  },
];
const INVITE_EVERY = 3; // 성공 몇 번마다 초대장이 오는지
const INVITE_RETRY = 2; // 실패하거나 미루면 성공 몇 번 뒤에 다시 오는지

// 인물 생성에 쓰는 색
const SKIN = ["#ffd3ae", "#f6c096", "#e9ac7e"],
  HAIR = ["#2b1a17", "#4a2a1c", "#6b3b22"],
  TOP = ["#2f5d8a", "#7a3b69", "#2f7a68", "#e08a1e"];
const human = (g) => ({
  g,
  skin: pick(SKIN),
  hair: pick(HAIR),
  top: pick(TOP),
});
let hero = human(pick("mf")),
  mate,
  invitee, // 초대장을 보낸 특별 손님
  game = null,
  ac;

// 저장과 불러오기
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {}
  if (typeof cloudSave === "function") cloudSave(); // cloud.js가 있으면 DB에도 저장
};
const toInt = (v, max) =>
  Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));
const load = (d) => {
  if (!d || !Array.isArray(d.up)) return;
  for (const k of ["coins", "wins", "streak", "best"])
    saved[k] = toInt(d[k], 1e8);
  saved.up = UPS.map((u, i) => toInt(d.up[i], u.max));
  if (typeof d.snd === "boolean") saved.snd = d.snd;
  if (d.special) {
    saved.special = {
      next: toInt(d.special.next, 1e8),
      turn: toInt(d.special.turn, GUESTS.length - 1),
      rich: toInt(d.special.rich, 1e8),
      dentist: toInt(d.special.dentist, 1e8),
    };
  }
};

// 효과음
function beep(f, t = 0.08, type = "sine", to = f) {
  if (!saved.snd) return;
  try {
    ac ??= new (window.AudioContext || webkitAudioContext)();
    ac.resume();
    const o = ac.createOscillator(),
      g = ac.createGain(),
      n = ac.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f, n);
    o.frequency.exponentialRampToValueAtTime(to, n + t);
    g.gain.setValueAtTime(0.1, n);
    g.gain.exponentialRampToValueAtTime(0.001, n + t);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(n + t);
  } catch {}
}

// 상단 바 갱신
function hud() {
  $("coins").textContent = saved.coins.toLocaleString("ko-KR");
  $("info").innerHTML =
    `${saved.wins + 1}번째 도전 <br>연속 성공 ${saved.streak} / 최고 ${saved.best}`;
  $("snd").textContent = saved.snd ? "소리 켬" : "소리 끔";
}

// 화면 전환
function show(id) {
  for (const s of ["home", "play", "res", "shop"]) $(s).hidden = s !== id;
  hud();
}

/* 인물 */
const SPOT = [
  [82, 131],
  [113, 134],
  [97, 137],
  [124, 130],
  [74, 129],
  [104, 130],
  [90, 135],
  [119, 138],
  [79, 138],
  [109, 139],
  [99, 131],
  [87, 129],
];

// 특별 손님 장식
function guestLook(p) {
  if (!p.guest) return "";
  const star = (x, y, r) =>
    `<path d="M${x} ${y - r}q${r * 0.2} ${r * 0.8} ${r} ${r}q${-r * 0.8} ${r * 0.2} ${-r} ${r}q${-r * 0.2} ${-r * 0.8} ${-r} ${-r}q${r * 0.8} ${-r * 0.2} ${r} ${-r}z" fill="#ffe08a"/>`;
  const stars = star(24, 52, 13) + star(180, 84, 10) + star(168, 26, 8);
  if (p.guest === "dentist")
    return `<path d="M83 186l17 26 17-26 10 5-21 42h-12l-21-42z" fill="#a9e0d1"/>
<path d="M45 80q55-24 110 0" fill="none" stroke="#5b7f88" stroke-width="7"/>
<circle cx="100" cy="66" r="14" fill="#dfe7ea" stroke="#5b7f88" stroke-width="4"/>
<circle cx="100" cy="66" r="4" fill="#5b7f88"/>${stars}`;
  return p.g === "f"
    ? `<path d="M80 188q20 30 40 0" fill="none" stroke="#ffc93c" stroke-width="5"/>
<path d="M100 200l8 9-8 11-8-11z" fill="#5fc3ee"/>
<circle cx="45" cy="130" r="5" fill="#ffc93c"/>
<circle cx="155" cy="130" r="5" fill="#ffc93c"/>${stars}`
    : `<path d="M100 206l8 10-5 40h-6l-5-40z" fill="#ffc93c"/>
<path d="M136 214l12-7 4 11z" fill="#ffc93c"/>${stars}`;
}

// 인물 그리기: p=인물, mood=표정, dirt=이빨에 남은 고춧가루 수
function person(p, mood, dirt = 0) {
  const panic = mood === "panic"; // 들킨 주인공: 눈은 경악, 입은 웃은 채로 굳음
  const f = p.g === "f",
    h = p.hair,
    k = "#3a120d",
    ln = `fill="none" stroke="${k}" stroke-width="4" stroke-linecap="round"`;
  const eye = {
    smile: `<path d="M67 104q10-13 20 0M113 104q10-13 20 0" ${ln}/>`,
    calm: `<ellipse cx="77" cy="102" rx="5" ry="7" fill="${k}"/>
<ellipse cx="123" cy="102" rx="5" ry="7" fill="${k}"/>`,
    love: [77, 123]
      .map(
        (x) =>
          `<path d="M${x} 114c-24-14-10-28 0-17c10-11 24 3 0 17z" fill="#e3203b"/>`,
      )
      .join(""),
    peek: [77, 123]
      .map(
        (x) => `<ellipse cx="${x}" cy="102" rx="11" ry="9" fill="#fff"/>
<circle cx="${x - 6}" cy="104" r="5" fill="${k}"/>
<path d="M${x - 12} 98h24" ${ln}/>`,
      )
      .join(""),
    hold: `<path d="M67 96l16 7-16 7M133 96l-16 7 16 7" ${ln}/>
<path d="M60 108q-9 13 0 15q9-2 0-15z" fill="#5fc3ee"/>`,
    shock: [77, 123]
      .map(
        (
          x,
        ) => `<circle cx="${x}" cy="102" r="14" fill="#fff" stroke="${k}" stroke-width="3"/>
<circle cx="${x}" cy="102" r="4" fill="${k}"/>`,
      )
      .join(""),
  }[panic ? "shock" : mood];
  const brow =
    mood === "shock" || panic
      ? "M64 76q12-9 24-2M112 74q12-7 24 2"
      : mood === "peek"
        ? "M66 86l22-3M112 80l22-4"
        : mood === "hold"
          ? "M66 86l20 6M134 86l-20 6"
          : "M67 87q10-7 20-1M113 86q10-6 20 1";
  const mouth = {
    smile:
      `<path d="M66 124q34 8 68 0q-3 36-34 36t-34-36z" fill="#6d1510"/>
<path d="M67 125q33 7 66 0l-4 15q-29 7-58 0z" fill="#fff"/>
<path d="M78 128v13M89 129v14M100 129v14M111 129v14M122 128v13" stroke="#cfd6d6" stroke-width="1.5"/>` +
      SPOT.slice(0, dirt)
        .map(
          ([x, y], i) =>
            `<path d="M${x - 4} ${y - 2}l5-3 4 4-3 5-6-1z" fill="${i % 2 ? "#b31507" : "#e8321a"}"/>`,
        )
        .join(""),
    calm: `<path d="M86 134q14 9 28 0" ${ln}/>`,
    love: `<path d="M80 130q20 6 40 0q-3 24-20 24t-20-24z" fill="#8f1a12"/>
<path d="M88 146q12-7 24 0q-5 8-12 8t-12-8z" fill="#ff8b83"/>`,
    peek: `<path d="M88 138q8-5 13 0t13-1" ${ln}/>`,
    hold: `<path d="M84 136q5-6 10 0t10 0t10 0" ${ln}/>`,
    shock: `<ellipse cx="100" cy="144" rx="15" ry="19" fill="#6d1510"/>
<path d="M90 156q10-7 20 0q-10 9-20 0z" fill="#ff8b83"/>`,
  }[panic ? "smile" : mood];
  const cheek =
    mood === "hold"
      ? `<circle cx="60" cy="128" r="15" fill="#ff8a70"/>
<circle cx="140" cy="128" r="15" fill="#ff8a70"/>`
      : `<ellipse cx="61" cy="122" rx="11" ry="7" fill="#ff7b66" opacity="${mood === "love" || panic ? 0.9 : mood === "shock" ? 0 : 0.45}"/>
<ellipse cx="139" cy="122" rx="11" ry="7" fill="#ff7b66" opacity="${mood === "love" || panic ? 0.9 : mood === "shock" ? 0 : 0.45}"/>`;
  return `${f ? `<path d="M34 104C24 14 176 14 166 104q0 52 12 92-78 26-156 0 12-40 12-92z" fill="${h}"/>` : ""}
 <path d="M83 150h34v44H83z" fill="${p.skin}"/>
<path d="M83 164q17 16 34 0v8q-17 16-34 0z" fill="#0002"/>
 <path d="M10 262q4-66 72-76 18 20 36 0 68 10 72 76z" fill="${p.top}"/>
 ${
   f
     ? ""
     : `<path d="M82 186l18 20 18-20 6 6-24 34-24-34z" fill="#fff"/>
<path d="M100 206l8 10-5 40h-6l-5-40z" fill="#d93420"/>
<circle cx="43" cy="106" r="11" fill="${p.skin}"/>
<circle cx="157" cy="106" r="11" fill="${p.skin}"/>`
 }
 <path d="M44 92c0-66 112-66 112 0 2 48-22 80-56 80s-58-32-56-80z" fill="${p.skin}"/>
 <path d="M156 92c2 48-22 80-56 80 26-10 42-40 38-96z" fill="#a03a1a" opacity=".12"/>
 ${f ? `<path d="M42 100C36 26 164 22 158 100q-34-12-48-42-22 32-68 42z" fill="${h}"/>` : `<path d="M42 98C28 14 172 8 158 98l-9-22Q100 76 68 56q-8 18-18 24z" fill="${h}"/>`}
 ${cheek}<path d="${brow}" ${ln}/>${eye}<path d="M99 108q-6 10 2 11" fill="none" stroke="#a03a1a" stroke-width="3" stroke-linecap="round" opacity=".6"/>${mouth}
 ${mood === "shock" ? '<path d="M50 60v14M60 52v18M140 52v18M150 60v14" stroke="#4b6fae" stroke-width="4" stroke-linecap="round"/>' : ""}
 ${mood === "love" ? '<path d="M172 60c-20-12-8-24 0-14c8-10 20 2 0 14zM22 40c-15-9-6-18 0-11c6-7 15 2 0 11z" fill="#e3203b"/>' : ""}${panic ? '<path d="M52 66q-9 13 0 15q9-2 0-15zM150 58q-9 13 0 15q9-2 0-15z" fill="#5fc3ee"/>' : ""}${guestLook(p)}`;
}

// 시작 화면 그림 (FLAKES: 배경 고춧가루의 x, y, 크기)
const FLAKES = [
  [40, 70, 2],
  [352, 60, 2.6],
  [70, 200, 1.6],
  [330, 190, 1.8],
  [-60, 150, 3],
  [460, 140, 3],
  [-190, 90, 2.4],
  [590, 80, 2.6],
];
function poster() {
  $("poster").innerHTML =
    `<path d="M-2000 300V190H-600Q200 90 1000 190H2400V300z" fill="#b92414"/>
<circle cx="200" cy="170" r="142" fill="#f0573d"/>
<g transform="translate(75 24) scale(1.25)">${person(hero, "smile", 7)}</g>${FLAKES.map(
      ([x, y, s]) =>
        `<path transform="translate(${x} ${y}) scale(${s})" d="M-5-2l6-5 6 5-3 7-7 1z" fill="#a8200f"/>`,
    ).join("")}`;
}

/* 플레이 */

// 입 모양 계산: o는 입이 벌어진 정도 (0~1)
const tc = (x) => {
    const t = (x - 40) / 320;
    return t * (1 - t);
  },
  topY = (x) => 190 - 90 * tc(x),
  botY = (x, o) => 190 + 640 * tc(x) * o;
const jaw = (o) => `M40 190Q200 145 360 190Q200 ${190 + 320 * o} 40 190z`;

// 주인공 대사
const TALK = [
  "오늘 느낌이 좋은데?",
  "첫인상이 제일 중요하지.",
  "거울은 안 봐도 완벽해.",
  "점심에 먹은 김치찌개 맛있었어.",
  "활짝 웃어야지!",
  "안녕하세요, 처음 뵙겠습니다.",
  "왜 이렇게 입이 간지럽지?",
];

// 도구 그림
const ART = [
  `<path d="M-13 14C-14-8 14-8 13 14L20 150H-20z" fill="#fff" opacity=".72" stroke="#3a120d" stroke-width="3"/>
<path d="M-7 6Q0-4 7 6v8H-7z" fill="#ffb9a6"/>`,
  `<path d="M0 0l5 14 4 150H-9l4-150z" fill="#d9a35c" stroke="#7a4b17" stroke-width="2"/>`,
  `<path d="M-8 20h16l5 150h-26z" fill="#2f9c86"/>
<rect x="-20" y="-6" width="40" height="28" rx="7" fill="#2f9c86"/>
<path d="M-16-14h32v14h-32z" fill="#fff" stroke="#9cc" stroke-width="2"/>`,
  `<path d="M-6 16h12v40H-6z" fill="#dfe7ea"/>
<rect x="-18" y="52" width="36" height="120" rx="14" fill="#2f5d8a"/>
<circle cy="80" r="7" fill="#ffc93c"/>
<circle r="20" fill="#dfe7ea"/>
<circle r="15" fill="#fff" stroke="#5fc3ee" stroke-width="5" stroke-dasharray="5 4"/>`,
  `<circle r="22" fill="#9fdcf7" opacity=".7"/>
<circle r="11" fill="#fff" opacity=".9"/>
<path d="M-4 14h8l4 44H-8z" fill="#dfe7ea"/>
<rect x="-20" y="56" width="40" height="120" rx="12" fill="#7a3b69"/>`,
];

// 한 판 시작: 난이도 결정, 이빨과 고춧가루 배치
function begin(guestIndex) {
  const guest = GUESTS[guestIndex] ?? null;
  // 특별 손님은 초대장에 나온 그 사람이 상대로 나온다
  hero = human(guest && invitee ? (invitee.g === "m" ? "f" : "m") : pick("mf"));
  mate = guest && invitee ? invitee : human(hero.g === "m" ? "f" : "m");
  const lv = Math.min(saved.wins, 25),
    n = Math.min(24, 7 + lv) + (guest ? guest.extra : 0),
    up = [],
    lo = [],
    fl = [];
  for (let i = 0; i < 8; i++) {
    const x = 52 + i * 37,
      c = x + 18.5,
      H = botY(c, 1) - topY(c),
      a = 12 + 0.46 * H,
      b = 0.34 * H;
    up.push(`<rect x="${x}" y="${topY(c) - 12}" width="36" height="${a + 12}" rx="9" fill="#fffdf6"/>
<rect x="${x + 27}" y="${topY(c)}" width="7" height="${a - 9}" rx="3" fill="#dfe3da"/>`);
    lo.push(`<rect x="${x}" y="${botY(c, 1) - b}" width="36" height="${b + 30}" rx="9" fill="#f7f4e8"/>
<rect x="${x + 27}" y="${botY(c, 1) - b + 8}" width="7" height="${b}" rx="3" fill="#d9ddd2"/>`);
  }
  for (let t = 0; fl.length < n && t < 4000; t++) {
    const x = rand(82, 318),
      low = Math.random() < 0.36,
      H = botY(x, 1) - topY(x),
      y = low
        ? rand(botY(x, 1) - 0.31 * H, botY(x, 1) - 17)
        : rand(topY(x) + 17, topY(x) + 0.44 * H);
    if (fl.some((q) => Math.hypot(q.x - x, q.y - y) < (t > 2500 ? 9 : 19)))
      continue;
    fl.push({
      x,
      y,
      low,
      s: rand(0.8, 1.35) * (guest ? guest.size : 1),
      r: rand(0, 360),
      hp: 1,
    });
  }
  const chip = (q, i) => `<g id="q${i}" transform="translate(${q.x} ${q.y})">
<g>
<path transform="rotate(${q.r}) scale(${q.s})" d="M-8-3l7-6 9 4 1 7-8 6-8-3z" fill="${i % 3 ? "#dd2a12" : "#a81304"}"/>
<path transform="rotate(${q.r}) scale(${q.s})" d="M-4-3l5-3 4 3z" fill="#ff7a55"/>
</g>
</g>`;
  const lip = hero.g === "f" ? "#d2304a" : "#cf7a63",
    sk = hero.skin;
  $("mouth").style.background = sk;
  $("mouth").innerHTML = `<defs>
<clipPath id="cp">
<path id="cpp" d="${jaw(1)}"/>
</clipPath>
</defs>
 <g id="head">
<path d="M168 78q-22 28 4 34q28 12 56 0q26-6 4-34" fill="none" stroke="#a03a1a" stroke-width="7" stroke-linecap="round" opacity=".45"/>
<ellipse cx="184" cy="104" rx="8" ry="5" fill="#8a3216" opacity=".6"/>
<ellipse cx="216" cy="104" rx="8" ry="5" fill="#8a3216" opacity=".6"/>
 <circle cx="0" cy="160" r="52" fill="#ff7b66" opacity=".35"/>
<circle cx="400" cy="160" r="52" fill="#ff7b66" opacity=".35"/>
 <path d="M130 396q70 34 140 0" stroke="#a03a1a" stroke-width="7" fill="none" stroke-linecap="round" opacity=".3"/>
 <g clip-path="url(#cp)">
<path d="M0 100h400v300H0z" fill="#5d0f0c"/>
<g id="low">
<ellipse cx="200" cy="318" rx="90" ry="52" fill="#ef6f68"/>${lo.join("")}${fl.map((q, i) => (q.low ? chip(q, i) : "")).join("")}</g>${up.join("")}${fl.map((q, i) => (q.low ? "" : chip(q, i))).join("")}</g>
 <path id="lips" d="${jaw(1)}" fill="none" stroke="${lip}" stroke-width="24" stroke-linejoin="round"/>
</g>
 <g id="fx">
</g>
<g id="tool" transform="translate(300 350)" pointer-events="none">
<circle r="${radius(saved.up[1])}" fill="${saved.special.dentist ? "#ffc93c" : "#fff"}" opacity=".25"/>
<g>${ART[saved.up[0]]}</g>
</g>`;
  const T = limit(saved.up[2]);
  game = {
    guest,
    fl,
    n,
    lv,
    T,
    t: T,
    o: 1,
    mode: "open",
    mt: rand(1.8, 3),
    x: 300,
    y: 350,
    sx: 0,
    sy: 0,
    hp: 480 * (1 + 0.09 * lv) * (guest ? guest.hp : 1),
    clock: 0,
    last: 0,
    on: true,
  };
  $("say").textContent = guest
    ? `${guest.name} 만나러 가는 중! 꼼꼼히 닦아 주세요.`
    : saved.wins
      ? pick(TALK)
      : "빨간 고춧가루를 문질러 주세요!";
  show("play");
  count();
  $("mouth").focus({ preventScroll: true });
  requestAnimationFrame(tick);
}

// 남은 고춧가루 수
const alive = () => game.fl.filter((q) => q.hp > 0).length;
function count() {
  $("left").textContent = `남은 고춧가루 ${alive()}개`;
}
const calmMotion = matchMedia("(prefers-reduced-motion:reduce)").matches;

// 매 프레임 실행: 시간 감소, 입 움직임
function tick(now) {
  const g = game;
  if (!g || !g.on) return;
  const dt = g.last ? Math.min(0.05, (now - g.last) / 1000) : 0;
  g.last = now;
  g.clock += dt;
  g.t -= dt;
  g.mt -= dt;
  if (g.mt <= 0) {
    if (g.mode === "open") {
      g.mode = pick(["talk", "talk", "shut"]);
      g.mt = g.mode === "talk" ? 1.3 : 0.9;
      $("say").textContent = g.mode === "talk" ? pick(TALK) : "음, 흠흠.";
    } else {
      g.mode = "open";
      g.mt = rand(2, 3.6) - g.lv * 0.03;
    }
  }
  const want =
    g.mode === "open"
      ? 1
      : g.mode === "shut"
        ? 0.06
        : 0.5 + 0.42 * Math.sin(g.clock * 13);
  g.o += (want - g.o) * Math.min(1, dt * 14);
  if (!calmMotion) {
    g.sx = Math.sin(g.clock * 1.7) * (5 + g.lv * 0.4);
    g.sy = Math.sin(g.clock * 2.9) * 4;
  }
  $("head").setAttribute("transform", `translate(${g.sx} ${g.sy})`);
  const d = jaw(g.o);
  $("cpp").setAttribute("d", d);
  $("lips").setAttribute("d", d);
  g.ly = -(1 - g.o) * 150;
  $("low").setAttribute("transform", `translate(0 ${g.ly})`);
  $("walker").style.left = `calc((100% - 56px)*${1 - Math.max(0, g.t) / g.T})`;
  $("sec").textContent = Math.max(0, g.t).toFixed(1) + "초";
  $("sec").className = g.t < 4 ? "hot" : "";
  if (g.t <= 0) return finish();
  requestAnimationFrame(tick);
}

// 문지르기: 범위 안의 고춧가루를 깎는다
function rub(x, y) {
  const g = game;
  if (!g || !g.on) return;
  const dist = Math.min(90, Math.hypot(x - g.x, y - g.y));
  g.x = x;
  g.y = y;
  $("tool").setAttribute("transform", `translate(${x} ${y})`);
  if (g.o < 0.35) return;
  const r = radius(saved.up[1]) + 6;
  let hit = false;
  g.fl.forEach((q, i) => {
    if (
      q.hp <= 0 ||
      Math.hypot(q.x + g.sx - x, q.y + g.sy + (q.low ? g.ly : 0) - y) > r
    )
      return;
    q.hp -= (dist * power(saved.up[0])) / g.hp;
    const el = $("q" + i);
    if (q.hp <= 0) {
      el.remove();
      hit = true;
      const c = document.createElementNS("http://www.w3.org/2000/svg", "g");
      c.innerHTML = `<path d="M-8-3l7-6 9 4 1 7-8 6-8-3z" fill="#dd2a12"/>
<path d="M0-22v-9M20-8l8-4M-20-8l-8-4" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;
      $("fx").append(c);
      const X = q.x + g.sx,
        Y = q.y + g.sy,
        k = rand(-50, 50);
      c.setAttribute("transform", `translate(${X} ${Y})`);
      c.animate(
        [
          { transform: `translate(${X}px,${Y}px)`, opacity: 1 },
          {
            transform: `translate(${X + k}px,${Y + 130}px) rotate(200deg)`,
            opacity: 0,
          },
        ],
        { duration: 520, easing: "ease-in" },
      ).onfinish = () => c.remove();
    } else
      el.firstElementChild.setAttribute(
        "transform",
        `scale(${0.45 + 0.55 * q.hp})`,
      );
  });
  if (hit) {
    beep(500 + (g.n - alive()) * 35, 0.09, "triangle");
    count();
    if (!alive()) finish();
  }
}

// 화면 좌표를 그림 좌표로 변환. 터치는 손가락에 가려지지 않게 닦는 위치를 위로 올린다
const TOUCH_LIFT = 44; // 픽셀
function pt(e, type) {
  const m = $("mouth").getScreenCTM();
  const lift = type !== "touch" ? 0 : flat.matches ? 28 : TOUCH_LIFT;
  return [(e.clientX - m.e) / m.a, (e.clientY - lift - m.f) / m.d];
}
$("mouth").addEventListener("pointerdown", (e) => {
  if (!game || !e.isPrimary) return;
  [game.x, game.y] = pt(e, e.pointerType);
  rub(game.x, game.y);
  try {
    $("mouth").setPointerCapture(e.pointerId);
  } catch {}
});
$("mouth").addEventListener("pointermove", (e) => {
  if (!e.isPrimary) return;
  const list = e.getCoalescedEvents?.() ?? [];
  for (const v of list.length ? list : [e]) rub(...pt(v, e.pointerType));
});

// 가로로 눕힌 휴대폰에서는 입 부분만 크게 보여 준다
const flat = matchMedia("(orientation:landscape) and (max-height:500px)");
function fitMouth() {
  $("mouth").setAttribute(
    "viewBox",
    flat.matches ? "0 132 400 240" : "0 0 400 420",
  );
}
flat.addEventListener("change", fitMouth);
fitMouth();
addEventListener("keydown", (e) => {
  const k = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[e.key];
  if (!k || !game?.on) return;
  e.preventDefault();
  rub(
    Math.max(40, Math.min(360, game.x + k[0] * 20)),
    Math.max(140, Math.min(380, game.y + k[1] * 20)),
  );
});

/* 결과: 만족도가 높을수록 코인이 많다 */

// 만족도와 코인 계산
function judge(left, n, t, T, lv, perf, guest) {
  const sat = left
    ? Math.max(0, Math.round(70 * (1 - left / n)))
    : Math.round(80 + (20 * t) / T);
  const tier = !left ? 0 : left < 3 ? 1 : left < 6 ? 2 : 3,
    rate =
      guest && !left ? guest.coin : guest?.strict ? 0 : [1, 0.4, 0.15, 0][tier],
    base = Math.round(sat * (1 + lv * 0.08) * rate),
    bonus = Math.round(base * perf * 0.15);
  return { sat, tier, base, bonus, sum: base + bonus };
}

// 결과별 표정, 제목, 상대 대사
const END = [
  [
    "love",
    "첫눈에 반했어요!",
    ["웃는 모습이 정말 멋지세요.", "우리 다음엔 언제 만날까요?"],
  ],
  [
    "peek",
    "자꾸 이빨을 힐끔거려요",
    ["저기… 점심 맛있게 드셨나 봐요.", "아, 아무것도 아니에요."],
  ],
  [
    "hold",
    "웃음을 꾹 참고 있어요",
    ["푸흡… 죄, 죄송해요.", "잠깐만 창밖 좀 볼게요."],
  ],
  ["shock", "경악했어요!", ["저, 급한 일이 생겨서요!", "그, 그 빨간 건 대체…"]],
];

// 한 판 종료와 결과 표시
function finish() {
  const g = game;
  g.on = false;
  const left = alive(),
    r = judge(left, g.n, Math.max(0, g.t), g.T, g.lv, saved.up[3], g.guest),
    [mood, title, says] = END[r.tier];
  saved.coins += r.sum;
  const sp = saved.special,
    golden = g.guest?.id === "dentist" && !left && !sp.dentist;
  if (left) {
    if (g.guest)
      sp.next = saved.wins + INVITE_RETRY; // 특별 손님은 실패해도 연속 성공이 유지된다
    else saved.streak = 0;
  } else {
    saved.wins++;
    saved.streak++;
    saved.best = Math.max(saved.best, saved.streak);
    if (g.guest) {
      sp[g.guest.id]++;
      sp.turn = (sp.turn + 1) % GUESTS.length;
      sp.next = saved.wins + INVITE_EVERY;
    }
  }
  save();
  $("res").style.background = (g.guest ?? CAFE).wall;
  $("next").disabled = true;
  $("rt").textContent = "두근두근, 첫 대면";
  $("rs").textContent =
    hero.g === "m"
      ? "그가 자신 있게 활짝 웃었습니다."
      : "그녀가 자신 있게 활짝 웃었습니다.";
  $("fill").style.width = 0;
  $("pay").textContent = "";

  // 실패하면 가끔 컷신이 나온다
  const story = left ? pickStory() : null;
  const cast = { dirt: Math.min(12, left), guest: g.guest };
  setTimeout(
    async () => {
      $("card").hidden = Boolean(story);
      show("res");
      $("coins").textContent = (saved.coins - r.sum).toLocaleString("ko-KR");
      drawScene(cast, "smile", "calm", { talk: "hero" });
      setCamera("wide", true);
      if (story) {
        await playStory(story, cast);
        $("card").hidden = false;
        setCamera("wide", true);
      } else {
        speak("hero", pick(HELLO));
        await sleep(1700);
      }
      reveal();
    },
    left ? 0 : 350,
  );

  function reveal() {
    const face = story ? story.end.mood : mood;
    const line = story
      ? story.end.text
      : pick(g.guest && !left ? g.guest.says : says);
    drawScene(cast, story ? "panic" : "smile", face, {
      talk: "mate",
      pop: true,
    });
    $("rt").textContent = story ? story.end.title : title;
    $("rs").textContent = inviteHint(g.guest && left);
    speak("mate", line);
    $("fill").style.width = r.sat + "%";
    $("pay").innerHTML =
      `<span>만족도 ${r.sat}%</span><span>${left ? `남은 고춧가루 ${left}개` : "고춧가루 전부 제거"}</span>` +
      (r.bonus ? `<span>향수 보너스 ${r.bonus}</span>` : "") +
      (g.guest && !left ? `<span>특별 보상 ${g.guest.coin}배</span>` : "") +
      (golden ? "<span>황금 칫솔 획득! 제거 힘 +15%</span>" : "") +
      `<b>+${r.sum} 코인</b>`;
    $("next").textContent = inviteReady()
      ? "초대장 열어보기"
      : left && !g.guest
        ? "다시 도전하기"
        : "다음 선 보러 가기";
    $("next").disabled = false;
    hud();
    if (r.sum) {
      $("purse").classList.remove("up");
      void $("purse").offsetWidth;
      $("purse").classList.add("up");
    }
    if (left) beep(300, 0.45, "sawtooth", 90);
    else
      [523, 659, 784, 1047].forEach((f, i) =>
        setTimeout(() => beep(f, 0.16, "triangle"), i * 90),
      );
  }
}

/* ===== 데이트 장면: 그림, 카메라, 말풍선, 컷신 ===== */
const CAFE = { wall: "#f3b06a", floor: "#c9713a" };
const HELLO = [
  "안녕하세요! 반갑습니다.",
  "많이 기다리셨어요?",
  "오늘 정말 설렜어요!",
];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// 장면 그리기. opt: talk=말하는 사람, pop=튀어나오는 효과, bang=집중선, prop=소품
function drawScene({ dirt, guest }, heroMood, mateMood, opt = {}) {
  const { wall, floor } = guest ?? CAFE;
  const lines = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * 6.283,
      w = 0.05 + (i % 3) * 0.02,
      at = (r, t) => `${336 + r * Math.cos(t)} ${126 + r * Math.sin(t)}`;
    return `<path d="M${at(96 + (i % 4) * 9, a)}L${at(1200, a - w)}L${at(1200, a + w)}z" fill="#fff"/>`;
  }).join("");
  const cups = [150, 290]
    .map(
      (x) => `<path d="M${x - 16} 252h32l-5 24h-22z" fill="#d93420"/>
<ellipse cx="${x}" cy="252" rx="16" ry="5" fill="#4a2a1c"/>`,
    )
    .join("");
  const props = {
    mirror: `<g transform="translate(262 214) rotate(-14)"><path d="M-5 26h10v34h-10z" fill="#2f7a68"/>
<ellipse rx="24" ry="28" fill="#2f7a68"/>
<ellipse rx="18" ry="22" fill="#d5f1fb"/>
<path d="M-8 6l12-18M0 10l9-14" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>`,
    inMirror: `<path d="M96 196h16v120h-16z" fill="#2f7a68"/>
<ellipse cx="104" cy="162" rx="50" ry="35" fill="none" stroke="#2f7a68" stroke-width="8"/>
<path d="M66 156l12-14M72 164l18-22" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`,
    photo: `<path d="M44 118h120v98H44zM52 126v72h104v-72z" fill="#fff" fill-rule="evenodd"/>
<text x="104" y="211" text-anchor="middle" font-size="9" fill="#3a120d" font-family="Jua,sans-serif">우리의 첫 만남</text>`,
  };
  const act = (who) => (opt.talk === who ? "talking" : "");
  $("date").innerHTML = `<path d="M-2000 -2000H2400V900H-2000z" fill="${wall}"/>
<path d="M-2000 214H2400V900H-2000z" fill="${floor}"/>
<rect x="152" y="18" width="136" height="120" rx="68" fill="#fff4e2"/>
<path d="M160 138V86a60 60 0 01120 0v52z" fill="#8fd3e8"/>
<path d="M160 138q30-40 62-14 30-24 58 14z" fill="#4fa384"/>
<path d="M220 26v112" stroke="#fff4e2" stroke-width="7"/>
${opt.bang ? lines : ""}
<g transform="translate(4 24)"><g class="${act("hero")}">${person(hero, heroMood, dirt)}</g></g>
<g transform="translate(236 24)"><g class="${opt.pop ? "pop" : ""}"><g class="${act("mate")}">${person(mate, mateMood)}</g></g></g>
<path d="M-14 280H454V900H-14z" fill="#e8d3b5"/>
<ellipse cx="220" cy="282" rx="234" ry="28" fill="#fff4e2"/>${cups}${props[opt.prop] ?? ""}`;
}

// 카메라: 보여 줄 영역 [x, y, 너비, 높이]
const CAMERA = {
  wide: [0, 0, 440, 290],
  hero: [8, 26, 192, 172],
  mate: [240, 26, 192, 172],
  teeth: [42, 116, 124, 92],
};
let camera = CAMERA.wide,
  cameraMove = 0;
function setCamera(name, instant) {
  const from = camera,
    to = CAMERA[name],
    id = ++cameraMove,
    start = performance.now();
  camera = to;
  // 컷신은 화면 가운데, 결과 카드가 있을 때는 아래쪽에 맞춘다
  $("date").setAttribute(
    "preserveAspectRatio",
    $("card").hidden ? "xMidYMid meet" : "xMidYMax meet",
  );
  const frame = (now) => {
    if (id !== cameraMove) return;
    const t =
        instant || calmMotion ? 1 : Math.min(1, Math.max(0, now - start) / 380),
      k = 1 - (1 - t) ** 3;
    $("date").setAttribute(
      "viewBox",
      from.map((v, i) => v + (to[i] - v) * k).join(" "),
    );
    if (t < 1) requestAnimationFrame(frame);
  };
  frame(start);
}

// 말풍선: 말하는 사람 머리 위에서 한 글자씩 나온다. 끝까지 나오면 true
let speech = 0;
async function speak(who, text) {
  const id = ++speech,
    box = $("bubble"),
    shown = document.createElement("span"),
    rest = document.createElement("span");
  rest.style.opacity = 0;
  shown.textContent = "";
  rest.textContent = text;
  box.replaceChildren(shown, rest);
  box.className = who;
  box.hidden = false;
  $("live").textContent = text;

  // 머리 위치를 화면 좌표로 바꿔 말풍선을 놓는다
  const [vx, vy, vw, vh] = camera,
    W = $("stage").clientWidth,
    H = $("stage").clientHeight,
    k = Math.min(W / vw, H / vh),
    offsetY = (H - vh * k) * ($("card").hidden ? 0.5 : 1),
    close = camera === CAMERA.teeth,
    headX = close
      ? W / 2
      : (W - vw * k) / 2 + ((who === "mate" ? 336 : 104) - vx) * k,
    headY = offsetY + ((close ? vy : 48) - vy) * k;
  const half = box.offsetWidth / 2,
    left = Math.max(half + 10, Math.min(W - half - 10, headX));
  box.style.left = left + "px";
  box.style.top = Math.max(10, headY - box.offsetHeight - 16) + "px";
  box.style.setProperty(
    "--tail",
    Math.max(24, Math.min(half * 2 - 24, headX - left + half)) + "px",
  );

  for (let i = 1; i <= text.length; i++) {
    if (id !== speech) return false;
    const n = calmMotion ? text.length : i;
    shown.textContent = text.slice(0, n);
    rest.textContent = text.slice(n);
    if (n === text.length) break;
    if (i % 2 && text[i] !== " " && who !== "note")
      beep(who === "hero" ? 330 : 440, 0.03, "triangle");
    await sleep(42);
  }
  return id === speech;
}

// 컷신 대본. cam=카메라, who=말하는 사람, hero·mate=표정, fx=효과(bang 경악, flash 번쩍)
const STORIES = [
  {
    steps: [
      {
        cam: "wide",
        who: "hero",
        text: "안녕하세요! 제 첫인상 어떠세요?",
        hero: "smile",
        mate: "calm",
      },
      {
        cam: "mate",
        who: "mate",
        text: "어… 저, 혹시…",
        hero: "smile",
        mate: "peek",
      },
      {
        cam: "teeth",
        who: "mate",
        text: "이빨에 그거… 뭐예요?",
        hero: "smile",
        mate: "peek",
      },
      {
        cam: "mate",
        who: "mate",
        text: "으악! 고, 고춧가루?!",
        hero: "smile",
        mate: "shock",
        fx: "bang",
      },
      {
        cam: "hero",
        who: "hero",
        text: "네?! 제 이빨에요?!",
        hero: "panic",
        mate: "shock",
      },
    ],
    end: {
      mood: "shock",
      title: "들켜 버렸어요!",
      text: "저, 급한 일이 생겨서요!",
    },
  },
  {
    steps: [
      {
        cam: "wide",
        who: "hero",
        text: "저 웃는 게 예쁘다는 말 자주 들어요.",
        hero: "smile",
        mate: "calm",
      },
      {
        cam: "mate",
        who: "mate",
        text: "풉… 아, 네. 그러시겠어요.",
        hero: "smile",
        mate: "hold",
      },
      {
        cam: "wide",
        who: "mate",
        text: "이거… 한번 보실래요?",
        hero: "smile",
        mate: "peek",
        prop: "mirror",
      },
      {
        cam: "teeth",
        who: "note",
        text: "거울 속에는…",
        hero: "smile",
        mate: "peek",
        prop: "inMirror",
      },
      {
        cam: "hero",
        who: "hero",
        text: "이게 언제부터 있었죠?!",
        hero: "panic",
        mate: "hold",
        fx: "shake",
      },
    ],
    end: {
      mood: "hold",
      title: "웃음이 터졌어요!",
      text: "푸하하! 죄송해요, 못 참겠어요.",
    },
  },
  {
    steps: [
      {
        cam: "wide",
        who: "mate",
        text: "기념으로 사진 한 장 찍을까요?",
        hero: "smile",
        mate: "calm",
      },
      {
        cam: "hero",
        who: "hero",
        text: "좋죠! 하나, 둘, 김치!",
        hero: "smile",
        mate: "calm",
      },
      {
        cam: "teeth",
        who: "note",
        text: "찰칵!",
        hero: "smile",
        mate: "calm",
        prop: "photo",
        fx: "flash",
      },
      {
        cam: "mate",
        who: "mate",
        text: "확대하니까… 이게 뭐예요?!",
        hero: "smile",
        mate: "shock",
        fx: "bang",
      },
      {
        cam: "hero",
        who: "hero",
        text: "지워 주세요, 제발요!",
        hero: "panic",
        mate: "shock",
      },
    ],
    end: {
      mood: "shock",
      title: "흑역사 사진이 남았어요!",
      text: "이미 저장됐는데요…?",
    },
  },
];
const STORY_CHANCE = 0.4; // 실패했을 때 컷신이 나올 확률 (접속 후 첫 실패는 항상 나온다)
let lastStory = null;
function pickStory() {
  if (lastStory && Math.random() > STORY_CHANCE) return null;
  lastStory = pick(STORIES.filter((s) => s !== lastStory));
  return lastStory;
}

// 컷신 재생: 화면을 누르면 다음 대사, 건너뛰기를 누르면 바로 결과
async function playStory(story, cast) {
  let skipped = false,
    next = () => {};
  $("skip").hidden = false;
  $("skip").onclick = (e) => {
    e.stopPropagation();
    skipped = true;
    next();
  };
  $("stage").onclick = () => next();
  for (const step of story.steps) {
    if (skipped) break;
    drawScene(cast, step.hero, step.mate, {
      talk: step.who,
      bang: step.fx === "bang",
      prop: step.prop,
    });
    setCamera(step.cam, step.fx === "flash");
    $("stage").classList.remove("bang", "shake", "flash");
    if (step.fx) {
      void $("stage").offsetWidth; // 효과를 처음부터 다시 재생
      $("stage").classList.add(step.fx);
      if (step.fx === "flash") beep(1800, 0.12, "square", 500);
      else beep(700, 0.4, "sawtooth", 120);
    }
    await new Promise((done) => {
      next = done;
      speak(step.who, step.text).then(async (finished) => {
        if (!finished) return;
        await sleep(1300);
        done();
      });
    });
  }
  speech++; // 남은 말풍선 멈추기
  $("bubble").hidden = true;
  $("stage").onclick = null;
  $("stage").classList.remove("bang", "shake", "flash");
  $("skip").hidden = true;
}

/* 상점 */

// 상점 아이콘
const ICON = [
  () =>
    `<g transform="translate(26 18) scale(.5)">${ART[Math.min(4, saved.up[0] + (saved.up[0] < 4 ? 1 : 0))]}</g>`,
  () => `<circle cx="26" cy="26" r="17" fill="#fff"/>
<path d="M14 26h24M18 20l-6 6 6 6M34 20l6 6-6 6" stroke="#d93420" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  () => `<circle cx="26" cy="26" r="17" fill="#fff" stroke="#2f7a68" stroke-width="4"/>
<path d="M26 16v11l7 5" stroke="#3a120d" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  () => `<rect x="14" y="22" width="24" height="22" rx="6" fill="#7a3b69"/>
<path d="M22 14h8v8h-8z" fill="#ffc93c"/>
<path d="M36 14l7-4M37 18h8" stroke="#7a3b69" stroke-width="3" stroke-linecap="round"/>`,
];

// 상점 화면 그리기
function shop() {
  $("list").innerHTML = UPS.map((u, i) => {
    const l = saved.up[i],
      full = l >= u.max,
      c = full ? 0 : u.cost(l),
      no = saved.coins < c;
    return `<div class="it">
<svg viewBox="0 0 52 52">${ICON[i]()}</svg>
<div>
<h3>${u.n(Math.min(u.max, i ? l : l + 1))}</h3>
<div class="pips">${Array.from(
      { length: u.max },
      (_, k) => `<i class="${k < l ? "on" : ""}"></i>`,
    ).join("")}</div>
<small>${full ? u.e(l) : u.e(l) + " → " + u.e(l + 1).replace(/^.* /, "")}</small>
</div>
<button data-i="${i}" id="buy${i}" ${full || no ? "disabled" : ""}>${full ? "최고 단계" : `${c.toLocaleString("ko-KR")} 코인${no ? `<small>${(c - saved.coins).toLocaleString("ko-KR")} 부족</small>` : ""}`}</button>
</div>`;
  }).join("");
  show("shop");
}
$("list").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const i = +b.dataset.i,
    c = UPS[i].cost(saved.up[i]);
  if (saved.up[i] >= UPS[i].max || saved.coins < c) return;
  saved.coins -= c;
  saved.up[i]++;
  save();
  beep(600, 0.2, "triangle", 1200);
  shop();
  $("buy" + i).focus();
};
document.querySelectorAll(".shopb").forEach((b) => (b.onclick = shop));
// 게임 방법: 처음 한 번은 자동으로 보여 주고, 시작하기를 눌러야 시간이 흐른다
const HOW_KEY = "gochu-howto";
let knowsHow = false;
try {
  knowsHow = localStorage.getItem(HOW_KEY) === "1";
} catch {}
function play() {
  if (!knowsHow) $("howBox").showModal();
  else if (inviteReady()) openInvite();
  else begin();
}

// 초대장
const inviteReady = () => saved.wins >= saved.special.next;
function inviteHint(failed) {
  if (inviteReady()) return "특별 손님의 초대장이 도착했어요!";
  const n = saved.special.next - saved.wins;
  return failed ? `성공 ${n}번 뒤에 다시 초대해요` : `초대장까지 성공 ${n}번`;
}
// 지금 범위·시간 장비에서 필요한 도구 단계를 어림한다 (사람 속도 시뮬레이션으로 맞춘 값)
function neededTool(guest) {
  const lv = Math.min(saved.wins, 25),
    work = (Math.min(24, 7 + lv) + guest.extra) * (1 + 0.09 * lv) * guest.hp,
    room =
      limit(saved.up[2]) * (1.1 + 0.042 * (radius(saved.up[1]) - radius(0)));
  return TOOLS.findIndex((_, l) => work / power(l) <= room);
}
function openInvite() {
  const guest = GUESTS[saved.special.turn],
    need = neededTool(guest),
    ready = need >= 0 && saved.up[0] >= need,
    lv = Math.min(saved.wins, 25),
    max = Math.round(
      100 * (1 + lv * 0.08) * guest.coin * (1 + saved.up[3] * 0.15),
    );
  invitee = { ...human(pick("mf")), guest: guest.id, top: guest.top };
  $("inviteArt").style.background = guest.wall;
  $("inviteArt").innerHTML = person(invitee, "calm");
  $("inviteTitle").textContent = `${guest.name}의 초대장`;
  $("inviteRule").textContent = guest.rule;
  $("inviteCoin").textContent =
    `최대 ${max.toLocaleString("ko-KR")} 코인 (${guest.coin}배)` +
    (guest.id === "dentist" && !saved.special.dentist ? " + 황금 칫솔" : "");
  $("inviteGear").textContent =
    need < 0
      ? `${TOOLS[4]} + 다른 장비 강화`
      : need === 0
        ? "지금 장비면 충분"
        : `${TOOLS[need]} 이상`;
  $("inviteTip").textContent = ready
    ? "지금 장비로 해볼 만해요!"
    : `지금은 ${TOOLS[saved.up[0]]} 단계라 버거울 수 있어요. 실패해도 잃는 건 없어요.`;
  $("inviteBox").showModal();
}
$("inviteGo").onclick = () => {
  $("inviteBox").close();
  begin(saved.special.turn);
};
$("inviteLater").onclick = () => {
  saved.special.next = saved.wins + INVITE_RETRY;
  saved.special.turn = (saved.special.turn + 1) % GUESTS.length;
  save();
  $("inviteBox").close();
  begin();
};
$("how").onclick = () => $("howBox").showModal();
$("howClose").onclick = () => $("howBox").close();
$("howGo").onclick = () => {
  knowsHow = true;
  try {
    localStorage.setItem(HOW_KEY, "1");
  } catch {}
  $("howBox").close();
  play();
};
for (const i of ["start", "next", "shopgo"]) $(i).onclick = play;
$("back").onclick = () => {
  poster();
  show("home");
};
$("snd").onclick = () => {
  saved.snd = !saved.snd;
  save();
  hud();
};

/* ===== 게임 시작 ===== */
try {
  load(JSON.parse(localStorage.getItem(KEY)));
} catch {}
poster();
show("home");
