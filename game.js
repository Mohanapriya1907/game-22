/**
 * G0931 Halcyon Bolometer - Phase 1: Game Setup
 * Initializes HTML5 Canvas rendering, game loop, state variables, and keyboard/mouse inputs.
 */

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Logical canvas dimensions
const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

// Game state constants
const STATES = {
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  GAMEOVER: "GAMEOVER",
};

// Core game state variables
const gameState = {
  current: STATES.MENU,
  score: 0,
  elapsedTime: 0,
  lastTimestamp: 0,
  fps: 0,
};

// Input state: keyboard
const keys = {};

// Input state: mouse (in logical canvas coordinates)
const mouse = {
  x: GAME_WIDTH / 2,
  y: GAME_HEIGHT / 2,
  isDown: false,
  justPressed: false,
};

/**
 * Convert client mouse coordinates to logical canvas coordinates.
 */
function updateMousePosition(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = GAME_WIDTH / rect.width;
  const scaleY = GAME_HEIGHT / rect.height;
  mouse.x = (event.clientX - rect.left) * scaleX;
  mouse.y = (event.clientY - rect.top) * scaleY;
}

/**
 * Initialize keyboard and mouse event listeners.
 */
function initInputs() {
  window.addEventListener("keydown", (event) => {
    keys[event.code] = true;

    // Prevent scrolling on game control keys
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }

    // Quick state transitions for testing Phase 1 setup
    if (event.code === "Space" && gameState.current === STATES.MENU) {
      gameState.current = STATES.PLAYING;
    } else if (event.code === "KeyP" || event.code === "Escape") {
      if (gameState.current === STATES.PLAYING) {
        gameState.current = STATES.PAUSED;
      } else if (gameState.current === STATES.PAUSED) {
        gameState.current = STATES.PLAYING;
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    keys[event.code] = false;
  });

  canvas.addEventListener("mousemove", (event) => {
    updateMousePosition(event);
  });

  canvas.addEventListener("mousedown", (event) => {
    if (event.button === 0) {
      updateMousePosition(event);
      mouse.isDown = true;
      mouse.justPressed = true;

      if (gameState.current === STATES.MENU) {
        gameState.current = STATES.PLAYING;
      }
    }
  });

  window.addEventListener("mouseup", (event) => {
    if (event.button === 0) {
      mouse.isDown = false;
    }
  });
}

/**
 * Update game logic for the current frame.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  if (gameState.current === STATES.PLAYING) {
    gameState.elapsedTime += dt;
  }

  // Reset single-frame input flags
  mouse.justPressed = false;
}

/**
 * Render the current frame to the canvas.
 */
function render() {
  // Clear canvas
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Subtle background grid
  ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
  ctx.lineWidth = 1;
  const gridSize = 40;
  for (let x = 0; x <= GAME_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GAME_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= GAME_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }

  // Header / HUD bar
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 20px 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("G0931 HALCYON BOLOMETER", 24, 38);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "14px monospace";
  ctx.textAlign = "right";
  ctx.fillText(
    `STATE: ${gameState.current} | FPS: ${Math.round(gameState.fps)} | TIME: ${gameState.elapsedTime.toFixed(1)}s`,
    GAME_WIDTH - 24,
    36
  );

  // Center status prompt
  ctx.textAlign = "center";
  if (gameState.current === STATES.MENU) {
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 28px 'Segoe UI', sans-serif";
    ctx.fillText("SYSTEM INITIALIZED", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 16);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "16px 'Segoe UI', sans-serif";
    ctx.fillText("Press SPACE or Click to begin", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 20);
  } else if (gameState.current === STATES.PAUSED) {
    ctx.fillStyle = "#f59e0b";
    ctx.font = "bold 28px 'Segoe UI', sans-serif";
    ctx.fillText("PAUSED", GAME_WIDTH / 2, GAME_HEIGHT / 2);
  }

  // Mouse reticle
  ctx.strokeStyle = mouse.isDown ? "#f43f5e" : "#38bdf8";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(mouse.x, mouse.y, 10, 0, Math.PI * 2);
  ctx.stroke();

  // Active keys readout
  const activeKeys = Object.keys(keys).filter((k) => keys[k]);
  ctx.fillStyle = "#64748b";
  ctx.font = "12px monospace";
  ctx.textAlign = "left";
  ctx.fillText(
    `MOUSE: (${Math.round(mouse.x)}, ${Math.round(mouse.y)}) | KEYS: ${activeKeys.join(", ") || "None"}`,
    24,
    GAME_HEIGHT - 20
  );
}

/**
 * Main game loop driven by requestAnimationFrame.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  if (!gameState.lastTimestamp) {
    gameState.lastTimestamp = timestamp;
  }

  const rawDt = (timestamp - gameState.lastTimestamp) / 1000;
  const dt = Math.min(rawDt, 0.1); // Clamp delta time to prevent large jumps
  gameState.lastTimestamp = timestamp;

  if (rawDt > 0) {
    gameState.fps = 1 / rawDt;
  }

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

/**
 * Bootstrap the game.
 */
function init() {
  initInputs();
  requestAnimationFrame(gameLoop);
}

init();
