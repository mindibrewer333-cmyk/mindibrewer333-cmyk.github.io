import * as THREE from "./vendor/three.module.js";

const MAX_SIZE = 2 ** 80;
const WORLD = 520;
const names = ["botplaysA","botplaysB","botplaysC","botplaysD","botplaysE","botplaysF","botplaysG","botplaysH","botplaysI","botplaysJ","botplaysK","botplaysL","botplaysM","botplaysN","botplaysO","botplaysP","botplaysQ","botplaysR","botplaysS","botplaysT","botplaysU","botplaysV","botplaysW","botplaysX","botplaysY","botplaysZ"];
const palette = ["#ff5367","#ff9351","#ffd166","#69d36d","#43d9c2","#53b7ff","#7373ff","#ad70ff","#e66fcf","#d8e0e8"];

const game = document.getElementById("game");
const effects = document.getElementById("effects");
const fx = effects.getContext("2d");

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x91cef7, 220, 620);

const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 1200);
camera.position.set(0, 86, 138);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
game.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdaf3ff, 0x72906f, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.position.set(-180, 220, 120);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -300;
sun.shadow.camera.right = 300;
sun.shadow.camera.top = 300;
sun.shadow.camera.bottom = -300;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(WORLD, WORLD, 26, 26),
  new THREE.MeshStandardMaterial({ color: 0x72a95f, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(WORLD, 26, 0xb9d1a7, 0x9bc58b);
grid.position.y = 0.05;
grid.material.transparent = true;
grid.material.opacity = 0.28;
scene.add(grid);

function formatNumber(value) {
  if (value < 1000) return String(Math.floor(value));
  const suffixes = [
    ["K", 1e3], ["M", 1e6], ["B", 1e9], ["T", 1e12],
    ["Qa", 1e15], ["Qi", 1e18], ["Sx", 1e21], ["Sp", 1e24],
    ["Oc", 1e27]
  ];
  let selected = ["", 1];
  for (const entry of suffixes) if (value >= entry[1]) selected = entry;
  const scaled = value / selected[1];
  return scaled.toFixed(scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2) + selected[0];
}

function formatClock(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [h, m, s].map(n => String(n).padStart(2, "0")).join(":");
}

function speedForSize(size) {
  const points = [
    [10, 216], [1e6, 204.12], [1e9, 179.63], [1e12, 162.32],
    [1e18, 139.38], [1e21, 125.45], [1e24, 112.12], [MAX_SIZE, 112]
  ];
  if (size <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (size <= points[i][0]) {
      const [aSize, aSpeed] = points[i - 1];
      const [bSize, bSpeed] = points[i];
      const t = (Math.log10(size) - Math.log10(aSize)) / (Math.log10(bSize) - Math.log10(aSize));
      return aSpeed + (bSpeed - aSpeed) * Math.max(0, Math.min(1, t));
    }
  }
  return 112;
}

function randomPosition(margin = 24) {
  return new THREE.Vector3(
    (Math.random() - 0.5) * (WORLD - margin * 2),
    0,
    (Math.random() - 0.5) * (WORLD - margin * 2)
  );
}

function cubeVisualSize(size, bot = false) {
  const scaled = Math.log10(Math.max(10, size)) / 8;
  if (size >= 1e6) return bot ? 19 : 17;
  return 4 + Math.min(13, scaled * 8);
}

function createCube(size, position, rainbow = false) {
  const s = cubeVisualSize(size);
  const geometry = new THREE.BoxGeometry(s, s, s);
  const color = rainbow ? new THREE.Color().setHSL(Math.random(), 0.82, 0.62) : new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: rainbow ? 0.12 : 0 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  mesh.position.y = s / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, size, rainbow, visualSize: s, phase: Math.random() * 6.28 };
}

let playerSize = 10;
let coins = 0;
let revives = 0;
let rank = 11;
let blueSky = true;
let targetHeading = new THREE.Vector3();

const playerGroup = new THREE.Group();
const playerMesh = new THREE.Mesh(
  new THREE.BoxGeometry(5, 5, 5),
  new THREE.MeshStandardMaterial({ color: 0x64d4ff, roughness: 0.28, metalness: 0.12 })
);
playerMesh.castShadow = true;
playerMesh.position.y = 2.5;
playerGroup.add(playerMesh);

function addLabel(text) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext("2d");
  context.font = "bold 30px Arial";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.shadowColor = "rgba(0,0,0,.8)";
  context.shadowBlur = 5;
  context.fillStyle = "#fff";
  context.fillText(text, 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(28, 10.5, 1);
  sprite.position.y = 15;
  return sprite;
}
const playerLabel = addLabel("botplays");
const playerName = addLabel("YOU");
playerName.position.y = 23;
playerGroup.add(playerLabel, playerName);
playerGroup.position.set(0, 0, 18);
scene.add(playerGroup);

const bots = names.map((name, i) => {
  const size = 10 * (1.15 + i * 0.28) + (i % 4) * 90;
  const s = cubeVisualSize(size, true);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(s, s, s),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(palette[i % palette.length]), roughness: 0.48 })
  );
  const position = randomPosition();
  position.y = s / 2;
  mesh.position.copy(position);
  mesh.castShadow = true;
  const label = addLabel(name);
  label.position.y = s + 6;
  mesh.add(label);
  scene.add(mesh);
  return { name, size, mesh, label, heading: Math.random() * Math.PI * 2, target: randomPosition() };
});

let cubes = [];
function seedCubes() {
  for (let i = 0; i < 90; i++) spawnCube();
}
function spawnCube() {
  const rainbow = Math.random() < 0.12;
  const size = rainbow ? 100 + Math.random() * 158 : 28 + Math.random() * 34;
  cubes.push(createCube(size, randomPosition(), rainbow));
}
seedCubes();

function respawnBot(bot) {
  bot.size = 20 + Math.random() * 900;
  bot.mesh.position.copy(randomPosition());
  const s = cubeVisualSize(bot.size, true);
  bot.mesh.scale.setScalar(s / 5);
  bot.mesh.position.y = s / 2;
  bot.heading = Math.random() * Math.PI * 2;
}

function syncPlayerSize() {
  const s = cubeVisualSize(playerSize);
  playerMesh.scale.setScalar(s / 5);
  playerMesh.position.y = s / 2;
  playerLabel.position.y = s + 7;
  playerName.position.y = s + 14;
  document.getElementById("sizeValue").textContent = formatNumber(playerSize);
  const speed = speedForSize(playerSize);
  document.getElementById("speedValue").textContent = speed.toFixed(2).replace(/\.0+$/, "");
  document.getElementById("playerSpeed").textContent = `${speed.toFixed(2)} SPEED`;
}

const keys = {};
addEventListener("keydown", event => keys[event.code] = true);
addEventListener("keyup", event => keys[event.code] = false);

let pointerDown = false;
addEventListener("pointerdown", () => pointerDown = true);
addEventListener("pointerup", () => pointerDown = false);
addEventListener("pointermove", event => {
  if (!pointerDown) return;
  targetHeading.set(event.clientX - innerWidth / 2, 0, event.clientY - innerHeight / 2).normalize();
});

function updateLeaderboard() {
  const entries = bots.map(bot => ({ name: bot.name, size: bot.size })).concat({ name: "botplays", size: playerSize, you: true });
  entries.sort((a, b) => b.size - a.size);
  rank = entries.findIndex(entry => entry.you) + 1;
  rank = Math.max(1, rank);
  const visible = entries.slice(0, 10);
  if (!visible.some(entry => entry.you)) visible.push(entries.find(entry => entry.you));
  document.getElementById("leaderRows").innerHTML = visible.slice(0, 11).map(entry => {
    const actualRank = entries.findIndex(item => item === entry) + 1;
    return `<div class="leader-row ${entry.you ? "you" : ""}"><span class="rank">${actualRank}</span><strong>${entry.name}</strong><b>${formatNumber(entry.size)}</b></div>`;
  }).join("");
}

const sparks = [];
function spawnSpark(position, color) {
  for (let i = 0; i < 14; i++) {
    sparks.push({ p: position.clone(), v: new THREE.Vector3((Math.random()-0.5)*18, Math.random()*12, (Math.random()-0.5)*18), life: 1, color });
  }
}

function eatCube(cube) {
  if (playerSize < cube.size) return false;
  const gain = cube.rainbow ? 100 + Math.floor(Math.random()*159) : 28 + Math.floor(Math.random()*35);
  playerSize = Math.min(MAX_SIZE, playerSize + gain);
  coins += cube.rainbow ? gain * 10 : gain;
  spawnSpark(cube.mesh.position, cube.rainbow ? "#ffffff" : "#" + new THREE.Color(palette[Math.floor(Math.random()*palette.length)]).getHexString());
  scene.remove(cube.mesh);
  cubes = cubes.filter(item => item !== cube);
  spawnCube();
  syncPlayerSize();
  document.getElementById("coinsValue").textContent = formatNumber(coins);
  return true;
}

function eatBots() {
  for (const bot of bots) {
    if (playerSize > bot.size * 1.08) {
      playerSize = Math.min(MAX_SIZE, playerSize + bot.size);
      spawnSpark(bot.mesh.position, "#ff6b82");
      respawnBot(bot);
      syncPlayerSize();
    } else if (bot.size > playerSize * 1.08 && bot.mesh.position.distanceTo(playerGroup.position) < 12) {
      if (revives > 0) revives--;
      playerSize = 10;
      playerGroup.position.set(0, 0, 18);
      syncPlayerSize();
    }
  }
}

function updateBots(dt) {
  for (const bot of bots) {
    if (bot.mesh.position.distanceTo(bot.target) < 12) bot.target.copy(randomPosition());
    const dir = bot.target.clone().sub(bot.mesh.position);
    dir.y = 0;
    if (dir.lengthSq() > 0) {
      dir.normalize();
      bot.heading = Math.atan2(dir.x, dir.z);
      bot.mesh.position.addScaledVector(dir, dt * (speedForSize(bot.size) * 0.18));
      bot.mesh.rotation.y = bot.heading;
    }
  }
}

function updatePlayer(dt) {
  const speed = speedForSize(playerSize);
  let move = new THREE.Vector3();
  if (keys.KeyW || keys.ArrowUp) move.z -= 1;
  if (keys.KeyS || keys.ArrowDown) move.z += 1;
  if (keys.KeyA || keys.ArrowLeft) move.x -= 1;
  if (keys.KeyD || keys.ArrowRight) move.x += 1;
  if (pointerDown && targetHeading.lengthSq() > 0) move.copy(targetHeading);
  if (move.lengthSq() === 0) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const cube of cubes) {
      if (cube.size > playerSize) continue;
      const d = cube.mesh.position.distanceTo(playerGroup.position);
      if (d < nearestDistance) { nearest = cube; nearestDistance = d; }
    }
    if (nearest) move.copy(nearest.mesh.position).sub(playerGroup.position);
  }
  if (move.lengthSq() > 0) {
    move.y = 0;
    move.normalize();
    playerGroup.position.addScaledVector(move, dt * speed * 0.34);
    playerGroup.rotation.y = Math.atan2(move.x, move.z);
  }
  const limit = WORLD / 2 - 12;
  playerGroup.position.x = THREE.MathUtils.clamp(playerGroup.position.x, -limit, limit);
  playerGroup.position.z = THREE.MathUtils.clamp(playerGroup.position.z, -limit, limit);

  for (const cube of [...cubes]) {
    if (cube.mesh.position.distanceTo(playerGroup.position) < cubeVisualSize(playerSize) * 0.55 + cubeVisualSize(cube.size) * 0.55) eatCube(cube);
  }
  eatBots();
}

function updateCamera() {
  const desired = playerGroup.position.clone().add(new THREE.Vector3(0, 86, 138));
  camera.position.lerp(desired, 0.08);
  camera.lookAt(playerGroup.position.x, 4, playerGroup.position.z);
}

function drawSparks(dt) {
  for (const spark of sparks) {
    spark.life -= dt * 1.8;
    spark.v.y -= dt * 24;
    spark.p.addScaledVector(spark.v, dt);
  }
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
}

function drawEffects() {
  fx.clearRect(0, 0, innerWidth, innerHeight);
  for (const spark of sparks) {
    const projected = spark.p.clone().project(camera);
    const x = (projected.x * 0.5 + 0.5) * innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * innerHeight;
    fx.globalAlpha = spark.life;
    fx.fillStyle = spark.color;
    fx.beginPath();
    fx.arc(x, y, 3 * spark.life, 0, Math.PI * 2);
    fx.fill();
  }
  fx.globalAlpha = 1;
}

const dailyRewards = {};
for (let day = 1; day <= 427; day++) {
  let reward = "";
  if (day === 1) reward = "+50K Size";
  else if (day === 2) reward = "+250K Size";
  else if (day === 3) reward = "+1M Size";
  else if (day === 4) reward = "+3M Size";
  else if (day === 5) reward = "+1 Revives";
  else if (day === 6) reward = "+5M Size";
  else if (day === 7) reward = "+3 Revives";
  else if (day === 8) reward = "+2 Revives";
  else if (day === 9) reward = "+8,888,888 Size";
  else if (day === 10) reward = "+4 Revives";
  else if (day === 11) reward = "+4.5M Size";
  else if (day === 12) reward = "+12M Size";
  else if (day === 13) reward = "+5 Revives";
  else if (day === 14) reward = "+7.5M Size";
  else if (day === 35) reward = "+119999.99K Size";
  else if (day === 100) reward = "+1B Coins";
  else if (day >= 101 && day <= 427) {
    reward = day % 2 === 0 ? "+10999.99K Size" : "+3 Revives";
  } else if (day >= 15 && day <= 34) {
    reward = day % 2 ? "+3 Revives" : "+10999.99K Size";
  } else if (day >= 36 && day <= 99) {
    reward = day % 2 ? "+3 Revives" : "+10999.99K Size";
  }
  dailyRewards[day] = reward;
}

function buildDailyGrid() {
  const grid = document.getElementById("dailyGrid");
  grid.innerHTML = Array.from({ length: 427 }, (_, i) => {
    const day = i + 1;
    return `<div class="day-card ${day === 1 ? "next" : ""}"><span>DAY ${day}</span><strong>${dailyRewards[day]}</strong></div>`;
  }).join("");
}

const playtimeRewards = [
  ["1:00","+10K Size"],["2:00","+25K Size"],["3:00","+100K Coins"],["4:30","+120K Size"],
  ["7:30","+200K Size"],["10:00","+1 Revives"],["20:00","+1M Size"],["30:00","+2.5M Size"],
  ["1:00:00","+2 Revives"],["1:30:00","+8M Size"],["2:00:00","+4 Revives"],["3:00:00","+30M Size"],
  ["4:00:00","+7 Revives"],["5:00:00","+100M Size"],["6:00:00","+1B Size"],["7:00:00","+15 Revives"],
  ["8:00:00","+10B Size"],["10:00:00","+1T Size"]
];

function buildPlaytime() {
  document.getElementById("playtimeRows").innerHTML = playtimeRewards.map(([time, reward]) =>
    `<div class="reward-row"><b>${time}</b><span>${reward}</span><i>UNCLAIMED</i></div>`
  ).join("");
}

buildDailyGrid();
buildPlaytime();
syncPlayerSize();
updateLeaderboard();

const modals = ["dailyModal","playtimeModal","menuModal"];
function openModal(id) {
  document.getElementById(id).classList.add("open");
  document.getElementById(id).setAttribute("aria-hidden","false");
}
function closeModal(id) {
  document.getElementById(id).classList.remove("open");
  document.getElementById(id).setAttribute("aria-hidden","true");
}
for (const id of modals) {
  document.getElementById(id).addEventListener("pointerdown", event => {
    if (event.target === event.currentTarget) closeModal(id);
  });
}
document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => closeModal(button.dataset.close)));
document.getElementById("rewardsButton").addEventListener("click", () => openModal("dailyModal"));
document.getElementById("menuButton").addEventListener("click", () => openModal("menuModal"));
document.getElementById("openDaily").addEventListener("click", () => { closeModal("menuModal"); openModal("dailyModal"); });
document.getElementById("openPlaytime").addEventListener("click", () => { closeModal("menuModal"); openModal("playtimeModal"); });

function toggleSky() {
  blueSky = !blueSky;
  scene.background = new THREE.Color(blueSky ? 0x91cef7 : 0x080b12);
  scene.fog.color.setHex(blueSky ? 0x91cef7 : 0x080b12);
  sun.intensity = blueSky ? 2.6 : 0.15;
  ground.material.color.setHex(blueSky ? 0x72a95f : 0x1d2922);
  document.getElementById("skyName").textContent = blueSky ? "BLUE SKY" : "BLACK SKY";
  document.getElementById("skyToggle").textContent = blueSky ? "☀" : "☾";
}
scene.background = new THREE.Color(0x91cef7);
document.getElementById("skyToggle").addEventListener("click", toggleSky);
document.getElementById("openSky").addEventListener("click", toggleSky);

let audioContext = null;
let musicNodes = null;
let musicPlaying = false;
let selectedMusic = 1 + Math.floor(Math.random() * 5);
document.getElementById("musicName").textContent = `TRACK ${selectedMusic}`;

function stopMusic() {
  if (!musicNodes) return;
  for (const node of musicNodes) { try { node.stop(); } catch {} }
  musicNodes = null;
  musicPlaying = false;
  document.getElementById("musicToggle").textContent = "♫";
}

function startMusic() {
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  const master = audioContext.createGain();
  master.gain.value = 0.025;
  master.connect(audioContext.destination);
  const scale = [261.63,293.66,329.63,392,440,523.25];
  const oscillators = [];
  const interval = setInterval(() => {
    if (!musicPlaying) { clearInterval(interval); return; }
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = selectedMusic % 2 ? "triangle" : "sine";
    osc.frequency.value = scale[Math.floor(Math.random()*scale.length)];
    gain.gain.setValueAtTime(0.9, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.28);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(audioContext.currentTime + 0.3);
  }, 180 + selectedMusic * 20);
  musicNodes = { stop() { clearInterval(interval); } };
  musicPlaying = true;
  document.getElementById("musicToggle").textContent = "♪";
}

document.getElementById("musicToggle").addEventListener("click", () => musicPlaying ? stopMusic() : startMusic());
document.getElementById("openMusic").addEventListener("click", () => musicPlaying ? stopMusic() : startMusic());

let playSeconds = 0;
let lastTime = performance.now();
let leaderboardTimer = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  playSeconds += dt;
  document.getElementById("timePlayed").textContent = formatClock(playSeconds);

  if (blueSky) {
    const date = new Date();
    const clock = date.getHours() + date.getMinutes() / 60;
    const daylight = THREE.MathUtils.clamp((clock - 6) / 12, 0, 1);
    const angle = (clock - 6) / 12 * Math.PI;
    sun.position.set(Math.cos(angle) * -220, Math.max(12, Math.sin(angle) * 260), 120);
    sun.intensity = daylight > 0 && daylight < 1 ? 2.2 + Math.sin(daylight * Math.PI) * 0.8 : 0.15;
  }

  updatePlayer(dt);
  updateBots(dt);
  drawSparks(dt);

  for (const cube of cubes) {
    cube.phase += dt;
    cube.mesh.rotation.y += dt * (cube.rainbow ? 0.8 : 0.32);
    cube.mesh.position.y = cube.visualSize / 2 + Math.sin(cube.phase) * 0.25;
  }

  leaderboardTimer += dt;
  if (leaderboardTimer > 0.5) {
    leaderboardTimer = 0;
    updateLeaderboard();
  }
  updateCamera();
  drawEffects();
  renderer.render(scene, camera);
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  effects.width = innerWidth * Math.min(devicePixelRatio, 2);
  effects.height = innerHeight * Math.min(devicePixelRatio, 2);
  fx.setTransform(Math.min(devicePixelRatio, 2), 0, 0, Math.min(devicePixelRatio, 2), 0, 0);
}
addEventListener("resize", resize);
resize();
requestAnimationFrame(animate);
