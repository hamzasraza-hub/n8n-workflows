const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const waveEl = document.getElementById("wave");
const livesEl = document.getElementById("lives");
const overlay = document.getElementById("overlay");
const overlayText = document.getElementById("overlayText");
const startButton = document.getElementById("startButton");
const pauseButton = document.getElementById("pauseButton");
const fullscreenButton = document.getElementById("fullscreenButton");

const keys = new Set();
const touch = { left: false, right: false, fire: false };
const stars = [];

let width = 0;
let height = 0;
let scale = 1;
let lastTime = 0;
let gameState = "menu";
let score = 0;
let wave = 1;
let lives = 3;
let invaderDirection = 1;
let invaderDrop = 0;
let shootCooldown = 0;
let alienShotTimer = 0;
let screenShake = 0;

let player;
let bullets;
let alienBullets;
let invaders;
let bunkers;
let particles;

function resize() {
  const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
  width = window.innerWidth;
  height = window.innerHeight;
  scale = Math.min(width / 900, height / 680);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  buildStars();
  if (player) {
    player.y = height - Math.max(70, 82 * scale);
    player.x = clamp(player.x, player.w / 2, width - player.w / 2);
  }
}

function buildStars() {
  stars.length = 0;
  const count = Math.floor((width * height) / 8500);
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.6 + 0.35,
      speed: Math.random() * 22 + 10,
      alpha: Math.random() * 0.65 + 0.25
    });
  }
}

function resetGame() {
  score = 0;
  wave = 1;
  lives = 3;
  startWave();
  updateHud();
  gameState = "playing";
  overlay.classList.add("hidden");
}

function startWave() {
  const playerWidth = Math.max(42, 58 * scale);
  player = {
    x: width / 2,
    y: height - Math.max(70, 82 * scale),
    w: playerWidth,
    h: playerWidth * 0.54,
    speed: Math.max(330, 520 * scale)
  };

  bullets = [];
  alienBullets = [];
  particles = [];
  invaders = [];
  bunkers = [];
  invaderDirection = 1;
  invaderDrop = 0;
  shootCooldown = 0;
  alienShotTimer = Math.max(0.42, 1.05 - wave * 0.05);

  const cols = width < 520 ? 7 : 10;
  const rows = width < 520 ? 4 : 5;
  const cellW = Math.max(42, Math.min(68 * scale, width / (cols + 2)));
  const cellH = Math.max(34, 46 * scale);
  const gridW = (cols - 1) * cellW;
  const startX = width / 2 - gridW / 2;
  const startY = Math.max(92, height * 0.14);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      invaders.push({
        x: startX + col * cellW,
        y: startY + row * cellH,
        w: Math.max(28, 38 * scale),
        h: Math.max(18, 26 * scale),
        row,
        alive: true,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  const bunkerCount = width < 640 ? 3 : 4;
  const gap = width / (bunkerCount + 1);
  for (let i = 1; i <= bunkerCount; i += 1) {
    bunkers.push({
      x: gap * i,
      y: height - Math.max(160, 185 * scale),
      w: Math.max(54, 88 * scale),
      h: Math.max(28, 42 * scale),
      health: 6
    });
  }
}

function updateHud() {
  scoreEl.textContent = score;
  waveEl.textContent = wave;
  livesEl.textContent = lives;
}

function update(dt) {
  stars.forEach((star) => {
    star.y += star.speed * dt;
    if (star.y > height) {
      star.y = -4;
      star.x = Math.random() * width;
    }
  });

  if (gameState !== "playing") {
    updateParticles(dt);
    return;
  }

  const moveLeft = keys.has("ArrowLeft") || keys.has("KeyA") || touch.left;
  const moveRight = keys.has("ArrowRight") || keys.has("KeyD") || touch.right;
  const firing = keys.has("Space") || keys.has("KeyW") || keys.has("ArrowUp") || touch.fire;
  const axis = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

  player.x = clamp(player.x + axis * player.speed * dt, player.w / 2 + 8, width - player.w / 2 - 8);
  shootCooldown = Math.max(0, shootCooldown - dt);
  alienShotTimer -= dt;
  screenShake = Math.max(0, screenShake - dt * 18);

  if (firing && shootCooldown <= 0) {
    bullets.push({ x: player.x, y: player.y - player.h / 2, r: 4, speed: Math.max(560, 760 * scale) });
    shootCooldown = 0.22;
  }

  updateBullets(dt);
  updateInvaders(dt);
  updateParticles(dt);
  handleCollisions();

  if (alienShotTimer <= 0) {
    fireAlienBullet();
    alienShotTimer = Math.max(0.18, 0.95 - wave * 0.055) + Math.random() * 0.45;
  }

  if (invaders.every((invader) => !invader.alive)) {
    score += 500 + wave * 100;
    wave += 1;
    startWave();
    updateHud();
  }
}

function updateBullets(dt) {
  bullets.forEach((bullet) => {
    bullet.y -= bullet.speed * dt;
  });
  alienBullets.forEach((bullet) => {
    bullet.y += bullet.speed * dt;
  });
  bullets = bullets.filter((bullet) => bullet.y > -20);
  alienBullets = alienBullets.filter((bullet) => bullet.y < height + 30);
}

function updateInvaders(dt) {
  const living = invaders.filter((invader) => invader.alive);
  if (!living.length) return;

  const speed = (34 + wave * 9 + (invaders.length - living.length) * 0.8) * scale;
  let shouldDrop = false;

  living.forEach((invader) => {
    invader.x += invaderDirection * speed * dt;
    if (invader.x + invader.w / 2 > width - 18 || invader.x - invader.w / 2 < 18) {
      shouldDrop = true;
    }
  });

  if (shouldDrop && invaderDrop <= 0) {
    invaderDirection *= -1;
    invaderDrop = Math.max(18, 26 * scale);
  }

  if (invaderDrop > 0) {
    const step = Math.min(invaderDrop, Math.max(34, 58 * scale) * dt);
    living.forEach((invader) => {
      invader.y += step;
    });
    invaderDrop -= step;
  }

  if (living.some((invader) => invader.y + invader.h / 2 >= player.y - player.h)) {
    loseLife();
  }
}

function updateParticles(dt) {
  particles.forEach((particle) => {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  });
  particles = particles.filter((particle) => particle.life > 0);
}

function handleCollisions() {
  for (const bullet of bullets) {
    for (const invader of invaders) {
      if (invader.alive && circleRectHit(bullet, invader)) {
        invader.alive = false;
        bullet.dead = true;
        score += 20 + (4 - invader.row) * 10;
        burst(invader.x, invader.y, "#78e3ff", 16);
        updateHud();
        break;
      }
    }
  }

  for (const alienBullet of alienBullets) {
    if (circleRectHit(alienBullet, player)) {
      alienBullet.dead = true;
      burst(player.x, player.y, "#ff5d73", 28);
      loseLife();
    }
  }

  for (const bunker of bunkers) {
    for (const bullet of bullets) {
      if (!bullet.dead && bunker.health > 0 && circleRectHit(bullet, bunker)) {
        bullet.dead = true;
        bunker.health -= 1;
        burst(bullet.x, bullet.y, "#9bff8f", 6);
      }
    }
    for (const bullet of alienBullets) {
      if (!bullet.dead && bunker.health > 0 && circleRectHit(bullet, bunker)) {
        bullet.dead = true;
        bunker.health -= 1;
        burst(bullet.x, bullet.y, "#9bff8f", 6);
      }
    }
  }

  bullets = bullets.filter((bullet) => !bullet.dead);
  alienBullets = alienBullets.filter((bullet) => !bullet.dead);
}

function fireAlienBullet() {
  const columns = new Map();
  invaders.forEach((invader) => {
    if (!invader.alive) return;
    const key = Math.round(invader.x / 10);
    const current = columns.get(key);
    if (!current || invader.y > current.y) columns.set(key, invader);
  });

  const shooters = [...columns.values()];
  if (!shooters.length) return;
  const shooter = shooters[Math.floor(Math.random() * shooters.length)];
  alienBullets.push({
    x: shooter.x,
    y: shooter.y + shooter.h / 2,
    r: 4,
    speed: Math.max(230, (285 + wave * 18) * scale)
  });
}

function loseLife() {
  lives -= 1;
  screenShake = 1;
  updateHud();
  if (lives <= 0) {
    gameState = "over";
    overlayText.textContent = `Final score: ${score}. Press Start to launch another run.`;
    startButton.textContent = "Restart";
    overlay.classList.remove("hidden");
  } else {
    const savedScore = score;
    const savedWave = wave;
    startWave();
    score = savedScore;
    wave = savedWave;
    updateHud();
  }
}

function burst(x, y, color, amount) {
  for (let i = 0; i < amount; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 180 + 60;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: Math.random() * 3 + 1.5,
      color,
      life: Math.random() * 0.45 + 0.25
    });
  }
}

function draw() {
  ctx.clearRect(0, 0, width, height);

  if (screenShake > 0) {
    ctx.save();
    ctx.translate((Math.random() - 0.5) * screenShake * 8, (Math.random() - 0.5) * screenShake * 8);
  }

  drawBackground();
  drawBunkers();
  drawInvaders();
  drawPlayer();
  drawProjectiles();
  drawParticles();

  if (screenShake > 0) ctx.restore();
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#02030a");
  gradient.addColorStop(0.58, "#06111d");
  gradient.addColorStop(1, "#050710");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  stars.forEach((star) => {
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = "#f8fbff";
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "rgba(120, 227, 255, 0.14)";
  ctx.lineWidth = 1;
  for (let y = height - 140; y < height; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y + 20);
    ctx.stroke();
  }
}

function drawPlayer() {
  if (!player) return;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.fillStyle = "#f8fbff";
  ctx.beginPath();
  ctx.moveTo(0, -player.h / 2);
  ctx.lineTo(player.w / 2, player.h / 2);
  ctx.lineTo(player.w * 0.16, player.h * 0.28);
  ctx.lineTo(-player.w * 0.16, player.h * 0.28);
  ctx.lineTo(-player.w / 2, player.h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#78e3ff";
  ctx.fillRect(-player.w * 0.14, -player.h * 0.08, player.w * 0.28, player.h * 0.36);
  ctx.restore();
}

function drawInvaders() {
  if (!invaders) return;
  const t = performance.now() / 220;
  invaders.forEach((invader) => {
    if (!invader.alive) return;
    const wiggle = Math.sin(t + invader.phase) * 2;
    ctx.save();
    ctx.translate(invader.x, invader.y + wiggle);
    ctx.fillStyle = invader.row < 2 ? "#ff5d73" : invader.row < 4 ? "#ffd166" : "#78e3ff";
    ctx.fillRect(-invader.w / 2, -invader.h / 2, invader.w, invader.h * 0.72);
    ctx.fillRect(-invader.w * 0.36, invader.h * 0.18, invader.w * 0.18, invader.h * 0.36);
    ctx.fillRect(invader.w * 0.18, invader.h * 0.18, invader.w * 0.18, invader.h * 0.36);
    ctx.fillStyle = "#02030a";
    ctx.fillRect(-invader.w * 0.24, -invader.h * 0.18, invader.w * 0.12, invader.h * 0.16);
    ctx.fillRect(invader.w * 0.12, -invader.h * 0.18, invader.w * 0.12, invader.h * 0.16);
    ctx.restore();
  });
}

function drawBunkers() {
  if (!bunkers) return;
  bunkers.forEach((bunker) => {
    if (bunker.health <= 0) return;
    const alpha = 0.25 + bunker.health / 8;
    ctx.fillStyle = `rgba(155, 255, 143, ${alpha})`;
    ctx.fillRect(bunker.x - bunker.w / 2, bunker.y - bunker.h / 2, bunker.w, bunker.h);
    ctx.clearRect(bunker.x - bunker.w * 0.16, bunker.y + bunker.h * 0.08, bunker.w * 0.32, bunker.h * 0.45);
  });
}

function drawProjectiles() {
  ctx.fillStyle = "#f8fbff";
  bullets.forEach((bullet) => {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = "#ff5d73";
  alienBullets.forEach((bullet) => {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.r, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawParticles() {
  particles.forEach((particle) => {
    ctx.globalAlpha = Math.max(0, particle.life * 2);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
  });
  ctx.globalAlpha = 1;
}

function circleRectHit(circle, rect) {
  const nearX = clamp(circle.x, rect.x - rect.w / 2, rect.x + rect.w / 2);
  const nearY = clamp(circle.y, rect.y - rect.h / 2, rect.y + rect.h / 2);
  const dx = circle.x - nearX;
  const dy = circle.y - nearY;
  return dx * dx + dy * dy <= circle.r * circle.r;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function loop(time) {
  const dt = Math.min(0.033, (time - lastTime) / 1000 || 0);
  lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function setTouch(button, key) {
  const setValue = (value) => {
    touch[key] = value;
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    setValue(true);
  });
  button.addEventListener("pointerup", () => setValue(false));
  button.addEventListener("pointercancel", () => setValue(false));
  button.addEventListener("pointerleave", () => setValue(false));
}

window.addEventListener("resize", resize);
window.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyA", "KeyD", "KeyW"].includes(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
  if (event.code === "KeyP") togglePause();
});
window.addEventListener("keyup", (event) => keys.delete(event.code));

startButton.addEventListener("click", () => {
  if (gameState === "paused") {
    togglePause();
    return;
  }
  resetGame();
});
pauseButton.addEventListener("click", togglePause);
fullscreenButton.addEventListener("click", async () => {
  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen();
  } else {
    await document.exitFullscreen();
  }
});

function togglePause() {
  if (gameState === "playing") {
    gameState = "paused";
    pauseButton.textContent = "Resume";
    overlayText.textContent = "Paused. Catch your breath, then resume the defense.";
    startButton.textContent = "Resume";
    overlay.classList.remove("hidden");
  } else if (gameState === "paused") {
    gameState = "playing";
    pauseButton.textContent = "Pause";
    startButton.textContent = "Start Game";
    overlay.classList.add("hidden");
  }
}

setTouch(document.getElementById("leftButton"), "left");
setTouch(document.getElementById("rightButton"), "right");
setTouch(document.getElementById("fireButton"), "fire");

resize();
startWave();
requestAnimationFrame(loop);
