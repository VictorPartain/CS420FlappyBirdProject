(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const overlayBtn = document.getElementById("overlayBtn");

  const scoreValue = document.getElementById("scoreValue");
  const bestValue = document.getElementById("bestValue");

  const W = canvas.width;
  const H = canvas.height;

  // ----- Config -----
  const CONFIG = {
    gravity: 0.42,
    flap: -7.6,
    terminalVel: 10.5,

    pipeWidth: 74,
    pipeGap: 160,
    pipeMinTop: 70,
    pipeSpawnEvery: 1250, // ms
    pipeSpeed: 2.65,

    groundHeight: 80,

    // Difficulty scaling
    gapMin: 130,
    gapMax: 170,
    speedMax: 4.2,
    rampEveryScore: 6, // every N points, slightly harder
  };

  // ----- Game state -----
  let running = false;
  let paused = false;
  let gameOver = false;

  let lastTime = 0;
  let spawnTimer = 0;

  let score = 0;
  let best = Number(localStorage.getItem("flappy_best") || "0");
  bestValue.textContent = String(best);

  // Bird
  const bird = {
    x: 120,
    y: H * 0.45,
    r: 14,
    vy: 0,
    rot: 0,
  };

  // Pipes
  let pipes = [];

  // Parallax background elements
  const clouds = [
    { x: 30, y: 120, s: 0.35 },
    { x: 240, y: 90, s: 0.25 },
    { x: 360, y: 140, s: 0.30 },
  ];

  function reset() {
    running = false;
    paused = false;
    gameOver = false;

    score = 0;
    scoreValue.textContent = "0";

    bird.y = H * 0.45;
    bird.vy = 0;
    bird.rot = 0;

    pipes = [];
    spawnTimer = 0;

    // Reset difficulty
    CONFIG.pipeGap = 160;
    CONFIG.pipeSpeed = 2.65;
  }

  function start() {
    if (running) return;
    running = true;
    paused = false;
    gameOver = false;

    overlay.classList.add("hidden");
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function end() {
    gameOver = true;
    running = false;
    paused = false;

    if (score > best) {
      best = score;
      localStorage.setItem("flappy_best", String(best));
      bestValue.textContent = String(best);
    }

    overlayTitle.textContent = "Game Over";
    overlayText.textContent = `Score: ${score} • Press Space / Click / Tap to try again.`;
    overlayBtn.textContent = "Restart";
    overlay.classList.remove("hidden");
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;

    if (paused) {
      overlayTitle.textContent = "Paused";
      overlayText.textContent = "Press P to resume.";
      overlayBtn.textContent = "Resume";
      overlay.classList.remove("hidden");
    } else {
      overlay.classList.add("hidden");
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function flap() {
    if (gameOver) {
      reset();
      start();
      return;
    }
    if (!running) {
      start();
    }
    if (paused) return;

    bird.vy = CONFIG.flap;
  }

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function spawnPipe() {
    const gap = CONFIG.pipeGap;

    const topH = rand(CONFIG.pipeMinTop, H - CONFIG.groundHeight - gap - 60);
    const bottomY = topH + gap;

    pipes.push({
      x: W + 20,
      topH,
      bottomY,
      passed: false,
    });
  }

  function difficultyRamp() {
    // Increase difficulty gently based on score.
    if (score > 0 && score % CONFIG.rampEveryScore === 0) {
      CONFIG.pipeSpeed = Math.min(CONFIG.speedMax, CONFIG.pipeSpeed + 0.12);
      const newGap = CONFIG.pipeGap - 5;
      CONFIG.pipeGap = Math.max(CONFIG.gapMin, Math.min(CONFIG.gapMax, newGap));
    }
  }

  function circleRectCollide(cx, cy, r, rx, ry, rw, rh) {
    // Clamp point to rect
    const px = Math.max(rx, Math.min(cx, rx + rw));
    const py = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - px;
    const dy = cy - py;
    return dx * dx + dy * dy <= r * r;
  }

  function update(dt) {
    // dt in seconds
    // Bird physics
    bird.vy += CONFIG.gravity * (dt * 60);
    bird.vy = Math.min(CONFIG.terminalVel, bird.vy);
    bird.y += bird.vy * (dt * 60);

    // Rotation (visual)
    bird.rot = Math.max(-0.6, Math.min(1.2, bird.vy / 8));

    // Ground / ceiling
    const groundY = H - CONFIG.groundHeight;
    if (bird.y + bird.r >= groundY) {
      bird.y = groundY - bird.r;
      end();
      return;
    }
    if (bird.y - bird.r <= 0) {
      bird.y = bird.r;
      bird.vy = 0;
    }

    // Spawn pipes
    spawnTimer += dt * 1000;
    if (spawnTimer >= CONFIG.pipeSpawnEvery) {
      spawnTimer = 0;
      spawnPipe();
    }

    // Move pipes
    const speed = CONFIG.pipeSpeed * (dt * 60);
    for (const p of pipes) {
      p.x -= speed;

      // Score when passed
      if (!p.passed && p.x + CONFIG.pipeWidth < bird.x) {
        p.passed = true;
        score += 1;
        scoreValue.textContent = String(score);
        difficultyRamp();
      }

      // Collisions: top pipe rect and bottom pipe rect
      const topRect = { x: p.x, y: 0, w: CONFIG.pipeWidth, h: p.topH };
      const bottomRect = { x: p.x, y: p.bottomY, w: CONFIG.pipeWidth, h: (H - CONFIG.groundHeight) - p.bottomY };

      if (
        circleRectCollide(bird.x, bird.y, bird.r, topRect.x, topRect.y, topRect.w, topRect.h) ||
        circleRectCollide(bird.x, bird.y, bird.r, bottomRect.x, bottomRect.y, bottomRect.w, bottomRect.h)
      ) {
        end();
        return;
      }
    }

    // Remove offscreen pipes
    pipes = pipes.filter(p => p.x + CONFIG.pipeWidth > -30);

    // Clouds drift
    for (const c of clouds) {
      c.x -= 0.35 * (dt * 60) * c.s;
      if (c.x < -120) c.x = W + rand(40, 180);
    }
  }

  function drawBackground() {
    // Sky gradient is from CSS canvas background.
    // Add subtle sun
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(W * 0.78, H * 0.18, 58, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();

    // Clouds
    for (const c of clouds) {
      drawCloud(c.x, c.y, 70 * c.s);
    }

    // Ground
    const groundY = H - CONFIG.groundHeight;
    ctx.fillStyle = "#5bd36b";
    ctx.fillRect(0, groundY, W, CONFIG.groundHeight);

    // Ground stripe
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(0, groundY, W, 8);
  }

  function drawCloud(x, y, s) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, s * 0.45, 0, Math.PI * 2);
    ctx.arc(x + s * 0.35, y + s * 0.08, s * 0.55, 0, Math.PI * 2);
    ctx.arc(x + s * 0.78, y, s * 0.42, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPipes() {
    const groundY = H - CONFIG.groundHeight;

    for (const p of pipes) {
      // Pipe body color
      ctx.fillStyle = "#2fbf55";
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 2;

      // Top pipe
      ctx.fillRect(p.x, 0, CONFIG.pipeWidth, p.topH);
      ctx.strokeRect(p.x, 0, CONFIG.pipeWidth, p.topH);

      // Lip
      ctx.fillStyle = "#28a548";
      ctx.fillRect(p.x - 6, p.topH - 18, CONFIG.pipeWidth + 12, 18);

      // Bottom pipe
      ctx.fillStyle = "#2fbf55";
      const bottomH = groundY - p.bottomY;
      ctx.fillRect(p.x, p.bottomY, CONFIG.pipeWidth, bottomH);
      ctx.strokeRect(p.x, p.bottomY, CONFIG.pipeWidth, bottomH);

      // Lip
      ctx.fillStyle = "#28a548";
      ctx.fillRect(p.x - 6, p.bottomY, CONFIG.pipeWidth + 12, 18);
    }
  }

  function drawBird() {
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rot);

    // Body
    ctx.fillStyle = "#ffd34d";
    ctx.beginPath();
    ctx.arc(0, 0, bird.r, 0, Math.PI * 2);
    ctx.fill();

    // Wing
    ctx.fillStyle = "rgba(0,0,0,0.10)";
    ctx.beginPath();
    ctx.ellipse(-2, 3, 10, 7, 0.6, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = "#ff7a2f";
    ctx.beginPath();
    ctx.moveTo(bird.r - 2, -2);
    ctx.lineTo(bird.r + 13, 2);
    ctx.lineTo(bird.r - 2, 6);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(5, -6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1a1a";
    ctx.beginPath();
    ctx.arc(6.5, -6, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawUI() {
    // Center prompt when not started
    if (!running && !gameOver) {
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.30)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "800 30px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Flappy Bird", W / 2, H / 2 - 20);
      ctx.font = "500 16px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.80)";
      ctx.fillText("Press Space / Click / Tap", W / 2, H / 2 + 10);
      ctx.restore();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    drawBackground();
    drawPipes();
    drawBird();
    drawUI();
  }

  function loop(t) {
    if (!running || paused) return;

    const dt = Math.min(0.033, (t - lastTime) / 1000); // cap for stability
    lastTime = t;

    update(dt);
    draw();

    if (running && !paused) requestAnimationFrame(loop);
  }

  // ----- Input -----
  overlayBtn.addEventListener("click", () => {
    if (paused) togglePause();
    else flap();
  });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === " " || k === "arrowup") {
      e.preventDefault();
      flap();
    } else if (k === "p") {
      togglePause();
    } else if (k === "enter") {
      // convenience
      if (!running) start();
    }
  });

  // click/tap on canvas
  canvas.addEventListener("mousedown", (e) => {
    e.preventDefault();
    flap();
  });

  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    flap();
  }, { passive: false });

  // ----- Boot -----
  reset();
  draw();

  // Show overlay initial
  overlayTitle.textContent = "Flappy Bird";
  overlayText.textContent = "Press Space / Click / Tap to start.";
  overlayBtn.textContent = "Start";
  overlay.classList.remove("hidden");
})();