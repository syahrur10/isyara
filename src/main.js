import { HandLandmarker, FilesetResolver, DrawingUtils } from "@mediapipe/tasks-vision";

// [kata, pola jari (jempol,telunjuk,tengah,manis,kelingking; 1 = lurus), arah tangan: u=atas, s=samping, d=bawah]
const RAW = [
  ["Hai","11111","u"],["Rumah","11111","s"],["Pulang","11111","d"],
  ["Apa kabar","10001","u"],["Minum","10001","s"],["Hari ini","10001","d"],
  ["Baik","10000","u"],["Buruk","10000","d"],["Hanya","10000","s"],
  ["Terima kasih","01111","u"],["Tidur","01111","s"],["Bisa","01111","d"],
  ["Maaf","01110","u"],["Sakit","01110","d"],["Belajar","01110","s"],
  ["Tolong","00000","u"],["Makan","00000","s"],["Mau","00000","d"],
  ["Cinta","11001","u"],["Teman","11001","d"],["Kerja","11001","s"],
  ["Damai","01100","u"],["Lihat","01100","s"],["Dengar","01100","d"],
  ["Kamu","01000","u"],["Tidak","01000","s"],["Dia","01000","d"],
  ["Saya","00001","u"],["Kami","00001","s"],["Besok","00001","d"],
  ["Senang","01001","u"],["Sedih","01001","d"],["Air","01001","s"],
  ["Nama","11000","u"],["Siapa","11000","s"],["Dimana","11000","d"],
  ["Selamat","11100","u"],["Malam","11100","d"],["Bantu","11100","s"],
  ["Pagi","11110","u"],["Siang","11110","s"],["Sore","11110","d"],
  ["Dan","00011","u"],["Juga","00011","s"],["Atau","00011","d"],["Dengan","00110","u"],["Untuk","00110","s"],["Dari","00110","d"],["Ke","10100","u"],["Di","10100","s"],["Sudah","11101","u"],["Belum","11101","s"],
  ["Oke","00111","u"],["Ya","00111","s"],["Sekolah","00111","d"],
];
const FN = ["Jempol","Telunjuk","Tengah","Manis","Kelingking"];
const ORI = { u: "menghadap atas", s: "menghadap samping", d: "menghadap bawah" };
function describe(p) {
  if (p === "11111") return "Semua jari lurus";
  if (p === "00000") return "Kepalan tangan";
  return [...p].map((c, i) => (c === "1" ? FN[i] : null)).filter(Boolean).join(", ") + " lurus";
}
const WORDS = RAW.map(([word, pattern, o]) => ({ word, pattern, o, desc: `${describe(pattern)}, ${ORI[o]}` }));

const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("canvas"), ctx = canvas.getContext("2d");
const statusEl = $("status"), wordEl = $("word"), progEl = $("progress"), sentenceEl = $("sentence");

// ---- Pengaturan tersimpan ----
const DEF = { hold: 1, rate: 1, mirror: true, skeleton: true, auto: true, seen: false };
let S = { ...DEF };
try { S = { ...DEF, ...JSON.parse(localStorage.getItem("isyara") || "{}") }; } catch {}
const save = () => { try { localStorage.setItem("isyara", JSON.stringify(S)); } catch {} };
function applySettings() {
  $("hold").value = S.hold; $("holdV").textContent = (+S.hold).toFixed(1);
  $("rate").value = S.rate; $("rateV").textContent = (+S.rate).toFixed(1);
  $("mirror").checked = S.mirror; $("skeleton").checked = S.skeleton; $("autoSpeak").checked = S.auto;
  document.querySelector(".cam").classList.toggle("nomirror", !S.mirror || facing !== "user");
  $("tip").textContent = `Tahan gerakan selama ${(+S.hold).toFixed(1)} detik agar kata masuk ke kalimat.`;
}
$("hold").oninput = (e) => { S.hold = +e.target.value; applySettings(); save(); };
$("rate").oninput = (e) => { S.rate = +e.target.value; applySettings(); save(); };
$("mirror").onchange = (e) => { S.mirror = e.target.checked; applySettings(); save(); };
$("skeleton").onchange = (e) => { S.skeleton = e.target.checked; save(); };
$("autoSpeak").onchange = (e) => { S.auto = e.target.checked; save(); };

// ---- Toast & dialog ----
let tt;
function toast(m) { const t = $("toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 1800); }
$("openGuide").onclick = () => $("guideDlg").showModal();
$("openSet").onclick = () => $("setDlg").showModal();
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => b.closest("dialog").close());
$("guideDlg").addEventListener("close", () => { S.seen = true; save(); });

// ---- Daftar gerakan ----
const FING = [[19,8],[26,5],[33,8],[40,12]];
const glyph = (p, o) => {
  const f = [...p].map(c => c === "1");
  const fs = FING.map(([x, top], i) => f[i + 1]
    ? `<rect x="${x}" y="${top}" width="6" height="${34 - top}" rx="3"/>`
    : `<rect x="${x}" y="27" width="6" height="9" rx="3" class="fold"/>`).join("");
  const th = f[0] ? `<rect x="3" y="31" width="7" height="19" rx="3.5" transform="rotate(-38 12 42)"/>`
    : `<rect x="15" y="40" width="16" height="6" rx="3" class="fold"/>`;
  const rot = { u: 0, s: 90, d: 180 }[o];
  return `<svg class="hand" viewBox="0 0 60 60" aria-hidden="true"><g transform="rotate(${rot} 30 30)">${fs}<rect x="16" y="30" width="30" height="24" rx="9"/>${th}</g></svg>`;
};
const PREVIEW = 6; // 3 kolom x 2 baris
let guideOpen = false;
function renderGuide() {
  const k = $("search").value.trim().toLowerCase();
  const list = WORDS.filter(w => !k || w.word.toLowerCase().includes(k) || w.desc.toLowerCase().includes(k));
  const shown = guideOpen ? list : list.slice(0, PREVIEW);
  $("guide").innerHTML = shown.map(w =>
    `<li data-w="${w.word}">${glyph(w.pattern, w.o)}<b>${w.word}</b><span>${w.desc}</span></li>`).join("")
    || `<li class="none">Tidak ditemukan.</li>`;
  $("guide").classList.toggle("open", guideOpen);
  $("count").textContent = `${WORDS.length} kata`;
  const more = $("guideMore");
  more.hidden = list.length <= PREVIEW;
  more.classList.toggle("open", guideOpen);
  more.setAttribute("aria-expanded", guideOpen);
  $("guideMoreTxt").textContent = guideOpen ? "Tampilkan lebih sedikit" : `Lihat semua (${list.length} kata)`;
}
$("search").oninput = () => renderGuide();
$("guideMore").onclick = () => {
  guideOpen = !guideOpen; renderGuide();
  if (!guideOpen) $("guide").scrollTop = 0;
};

// ---- Kalimat ----
let sentence = [];
const text = () => {
  if (!sentence.length) return "";
  const t = sentence.join(" ");
  return t[0].toUpperCase() + t.slice(1);
};
const cap = (w) => w[0].toUpperCase() + w.slice(1);
function render() {
  const n = sentence.length;
  sentenceEl.innerHTML = n
    ? sentence.map((w, i) => `<span class="w${i === n - 1 ? " last" : ""}">${i === 0 ? cap(w) : w}</span>`).join("")
    : `<span class="ph">Belum ada kata.<br>Tahan sebuah gerakan di depan kamera.</span>`;
  sentenceEl.classList.toggle("empty", !n);
  sentenceEl.scrollTop = sentenceEl.scrollHeight;
  $("wordCount").textContent = `${n} kata`;
  ["speak", "copy", "undo", "clear"].forEach(id => $(id).disabled = !n);
}
function speak(t) {
  if (!t || !("speechSynthesis" in window)) return toast("Suara tidak didukung browser ini");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = "id-ID"; u.rate = S.rate;
  const b = $("speak");
  u.onstart = () => b.classList.add("speaking");
  u.onend = u.onerror = () => b.classList.remove("speaking");
  speechSynthesis.speak(u);
}
$("speak").onclick = () => text() ? speak(text()) : toast("Belum ada kalimat");
$("copy").onclick = async () => {
  if (!text()) return toast("Belum ada kalimat");
  try { await navigator.clipboard.writeText(text()); toast("Kalimat disalin"); } catch { toast("Gagal menyalin"); }
};
$("undo").onclick = () => { sentence.pop(); render(); };
$("clear").onclick = () => { sentence = []; render(); };
addEventListener("keydown", (e) => {
  if (e.target.matches("input") || document.querySelector("dialog[open]")) return;
  if (e.code === "Space") { e.preventDefault(); $("speak").click(); }
  if (e.key === "Backspace") $("undo").click();
});

// ---- Deteksi ----
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function fingerPattern(lm) {
  const wrist = lm[0];
  const thumb = d(lm[4], lm[17]) > d(lm[3], lm[17]) * 1.05 && d(lm[4], lm[5]) > d(lm[3], lm[5]) ? 1 : 0;
  const tips = [8, 12, 16, 20], pips = [6, 10, 14, 18];
  const others = tips.map((t, i) => (d(lm[t], wrist) > d(lm[pips[i]], wrist) * 1.08 ? 1 : 0));
  return [thumb, ...others].join("");
}
function orientation(lm) {
  const dx = lm[9].x - lm[0].x, dy = lm[9].y - lm[0].y;
  const ang = Math.abs(Math.atan2(dx, -dy) * 180 / Math.PI);
  return ang < 45 ? "u" : ang > 135 ? "d" : "s";
}

let facing = "user", landmarker, running = false, current = null, since = 0, locked = false, buf = [];
const startBtn = $("startBtn"), startMsg = $("startMsg");

async function loadModel() {
  const fileset = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task", delegate },
    runningMode: "VIDEO", numHands: 1,
  });
  try { landmarker = await HandLandmarker.createFromOptions(fileset, opts("GPU")); }
  catch { landmarker = await HandLandmarker.createFromOptions(fileset, opts("CPU")); }
  statusEl.textContent = "Model siap";
  startMsg.textContent = "Tekan tombol lalu izinkan akses kamera.";
  startBtn.disabled = false;
}
const camEl = document.querySelector(".cam");
let loopId = 0, starting = false;
function stopStream() {
  video.srcObject?.getTracks().forEach(t => t.stop());
  video.srcObject = null;
}
function showStart(msg, btnText) {
  camEl.classList.remove("live");
  $("start").classList.remove("hide");
  startMsg.textContent = msg; startBtn.textContent = btnText; startBtn.disabled = false;
}
async function startCamera() {
  if (starting) return;
  starting = true; startBtn.disabled = true; startMsg.textContent = "Membuka kamera…";
  stopStream();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: facing } });
    video.srcObject = stream; await video.play();
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    $("start").classList.add("hide"); camEl.classList.add("live");
    statusEl.textContent = "Kamera aktif";
    applySettings();
    running = true; loop(++loopId);
  } catch (e) {
    showStart(e.name === "NotAllowedError" ? "Akses kamera ditolak. Izinkan lewat ikon gembok di browser, lalu coba lagi."
      : e.name === "NotFoundError" ? "Kamera tidak ditemukan." : "Kamera gagal dibuka: " + e.message, "Coba lagi");
    statusEl.textContent = "Kamera belum aktif";
  } finally { starting = false; }
}
function stopCamera() {
  running = false; loopId++;
  stopStream();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  buf = []; current = null; locked = false;
  wordEl.textContent = "–"; progEl.style.width = "0";
  document.querySelectorAll("#guide li.active").forEach(li => li.classList.remove("active"));
  showStart("Kamera dimatikan. Tekan tombol untuk menyalakan lagi.", "Nyalakan kamera");
  statusEl.textContent = "Kamera mati";
}
startBtn.onclick = startCamera;
$("camToggle").onclick = () => (running ? stopCamera() : startCamera());
$("flip").onclick = () => {
  if (!running || starting) return;
  $("flip").classList.add("spin"); setTimeout(() => $("flip").classList.remove("spin"), 600);
  facing = facing === "user" ? "environment" : "user";
  running = false; loopId++;
  startCamera();
};

function vote(name) {
  buf.push(name); if (buf.length > 6) buf.shift();
  const c = {}; buf.forEach(n => c[n] = (c[n] || 0) + 1);
  const [top, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return n >= 4 ? (top === "null" ? null : top) : current;
}
function loop(id) {
  if (!running || id !== loopId) return;
  const res = landmarker.detectForVideo(video, performance.now());
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let found = null;
  if (res.landmarks.length) {
    const lm = res.landmarks[0];
    if (S.skeleton) {
      const du = new DrawingUtils(ctx);
      du.drawConnectors(lm, HandLandmarker.HAND_CONNECTIONS, { color: "#00b8ff", lineWidth: 4 });
      du.drawLandmarks(lm, { color: "#7b3cff", radius: 4 });
    }
    const p = fingerPattern(lm), o = orientation(lm);
    found = WORDS.find(w => w.pattern === p && w.o === o) || null;
  } else buf = [];
  const name = vote(found ? found.word : "null");
  if (name !== current) { current = name; since = performance.now(); locked = false; }
  document.querySelectorAll("#guide li").forEach(li => li.classList.toggle("active", li.dataset.w === name));
  wordEl.textContent = name || (res.landmarks.length ? "?" : "–");
  const t = name ? Math.min((performance.now() - since) / (S.hold * 1000), 1) : 0;
  progEl.style.width = t * 100 + "%";
  if (name && t >= 1 && !locked) {
    locked = true; sentence.push(name); render();
    if (S.auto) speak(name);
    if (navigator.vibrate) navigator.vibrate(30);
  }
  requestAnimationFrame(() => loop(id));
}

applySettings(); renderGuide(); render();
if (!S.seen) $("guideDlg").showModal();
loadModel().catch(e => { statusEl.textContent = "Gagal memuat model"; startMsg.textContent = "Gagal memuat model: periksa internet lalu muat ulang."; console.error(e); });
