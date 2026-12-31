// 클라우드 저장: 이어하기 코드로 Supabase에 기록을 저장하고 불러온다.
// script.js 다음에 불러와야 한다.

const CODE_KEY = "gochu-code"; // 이 브라우저의 이어하기 코드
const SYNC_KEY = "gochu-synced"; // 마지막으로 서버와 맞춘 기록
const CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // 헷갈리는 0, O, 1, I 제외
const cloudOn = Boolean(SUPABASE_URL && SUPABASE_KEY);
let sending = false;

// 브라우저 저장소 (막혀 있어도 게임은 계속된다)
function readLocal(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeLocal(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

let playerCode = readLocal(CODE_KEY);
let synced = readLocal(SYNC_KEY);

// 서버에 저장할 기록만 고른다 (소리 설정은 기기별로 둔다)
function progress() {
  const { coins, wins, streak, best, up, special } = saved;
  return { coins, wins, streak, best, up: [...up], special: { ...special } };
}
function setCode(code) {
  playerCode = code;
  writeLocal(CODE_KEY, code);
}
function setSynced(text) {
  synced = text;
  writeLocal(SYNC_KEY, text);
}

// 이어하기 코드: 추측할 수 없는 무작위 12자리
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => CODE_CHARS[b % 32]).join("");
}
function prettyCode(code) {
  return code.match(/.{4}/g).join("-");
}

// Supabase 함수 호출
async function callServer(name, body) {
  const res = await fetch(
    `${SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/rpc/${name}`,
    {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    },
  );
  if (!res.ok)
    throw Object.assign(new Error(`서버 응답 ${res.status}`), {
      status: res.status,
    });
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// 저장: script.js의 save()가 부른다. 실패하면 다음 저장이나 접속 때 다시 보낸다.
async function cloudSave() {
  if (!cloudOn || sending) return;
  sending = true;
  try {
    while (JSON.stringify(progress()) !== synced) {
      if (!playerCode) setCode(newCode());
      const code = playerCode;
      const data = progress();
      const body = {
        p_code: code,
        p_coins: data.coins,
        p_wins: data.wins,
        p_streak: data.streak,
        p_best: data.best,
        p_up: data.up,
      };
      const { next, turn, rich, dentist } = data.special;
      try {
        await callServer("save_progress", {
          ...body,
          p_special: [next, turn, rich, dentist],
        });
      } catch (error) {
        // supabase.sql을 새 버전으로 다시 실행하기 전이면 특별 손님 기록만 빼고 저장한다
        if (error.status !== 404) throw error;
        console.warn(
          "supabase.sql을 다시 실행해야 특별 손님 기록이 DB에 저장됩니다.",
        );
        await callServer("save_progress", body);
      }
      if (code === playerCode) setSynced(JSON.stringify(data));
    }
    return true;
  } catch (error) {
    console.warn("클라우드 저장 실패:", error.message);
    return false;
  } finally {
    sending = false;
  }
}

// 불러온 기록을 게임에 적용
function applyProgress(data) {
  load(data);
  setSynced(JSON.stringify(progress()));
  save();
  hud();
}

// 첫 접속: 보내지 못한 기록이 있으면 올리고, 아니면 최신 기록을 받는다.
async function cloudStart() {
  if (!cloudOn) return;
  $("resume").hidden = false;
  const played = saved.wins || saved.coins;
  if (!playerCode) {
    if (played) cloudSave();
    return;
  }
  if (JSON.stringify(progress()) !== synced) {
    cloudSave();
    return;
  }
  $("start").disabled = true;
  $("start").textContent = "불러오는 중";
  try {
    const data = await callServer("load_progress", { p_code: playerCode });
    if (data) applyProgress(data);
  } catch (error) {
    console.warn("클라우드 불러오기 실패:", error.message);
  }
  $("start").disabled = false;
  $("start").textContent = "선 보러 가기";
}

// 이어하기 창
$("resume").onclick = async () => {
  $("resumeMsg").textContent = "";
  $("codeInput").value = "";
  $("myCode").textContent = "만드는 중";
  $("copyCode").disabled = true;
  $("resumeBox").showModal();
  if (!playerCode) synced = null; // 기록이 없어도 코드를 서버에 등록한다
  const ok = await cloudSave();
  $("myCode").textContent = playerCode ? prettyCode(playerCode) : "-";
  $("copyCode").disabled = !playerCode;
  if (ok === false)
    $("resumeMsg").textContent =
      "서버에 연결하지 못했어요. 잠시 뒤 다시 열어 주세요.";
};
$("copyCode").onclick = async () => {
  try {
    await navigator.clipboard.writeText(prettyCode(playerCode));
    $("resumeMsg").textContent = "코드를 복사했어요.";
  } catch {
    $("resumeMsg").textContent = "복사하지 못했어요. 코드를 직접 적어 주세요.";
  }
};
$("resumeForm").onsubmit = async (event) => {
  event.preventDefault();
  const code = $("codeInput")
    .value.toUpperCase()
    .replace(/[^0-9A-Z]/g, "");
  if (!/^[2-9A-HJ-NP-Z]{12}$/.test(code)) {
    $("resumeMsg").textContent = "코드는 12자리예요. 다시 확인해 주세요.";
    return;
  }
  $("loadCode").disabled = true;
  $("resumeMsg").textContent = "불러오는 중이에요.";
  try {
    const data = await callServer("load_progress", { p_code: code });
    if (data) {
      setCode(code);
      applyProgress(data);
      $("myCode").textContent = prettyCode(code);
      $("resumeMsg").textContent =
        `${saved.coins.toLocaleString("ko-KR")} 코인을 불러왔어요.`;
    } else {
      $("resumeMsg").textContent = "이 코드의 기록을 찾지 못했어요.";
    }
  } catch {
    $("resumeMsg").textContent =
      "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  }
  $("loadCode").disabled = false;
};
$("closeResume").onclick = () => $("resumeBox").close();

cloudStart();
