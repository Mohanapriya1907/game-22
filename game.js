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
  VICTORY: "VICTORY",
  GAMEOVER: "GAMEOVER",
};

// Core game state variables
const gameState = {
  current: STATES.MENU,
  score: 0,
  elapsedTime: 0,
  animTime: 0,
  lastTimestamp: 0,
  fps: 0,
  endReason: "",
  eddyExposure: 0, // Unrecoverable hazard exposure timer
};

// ==========================================
// PHASE 2: FANTASY SHELTERED COVE ENVIRONMENT
// ==========================================

// Rocky platforms (x, y, width, height)
const PLATFORMS = [
  // Left upper ledge
  { x: 40, y: 210, w: 190, h: 28 },
  // Left mid stepped rock
  { x: 120, y: 340, w: 210, h: 32 },
  // Center-left tidepool basin rim
  { x: 260, y: 465, w: 180, h: 26 },
  // Center-right elevated arch
  { x: 470, y: 270, w: 200, h: 26 },
  // Right upper chamber ledge
  { x: 710, y: 185, w: 210, h: 30 },
  // Right lower rocky outcrop
  { x: 650, y: 400, w: 240, h: 32 },
];

// Tidepools nestled in rock basins (x, y, rx, ry, color)
const TIDEPOOLS = [
  { x: 155, y: 340, rx: 58, ry: 12, color: "#22d3ee" },
  { x: 350, y: 465, rx: 68, ry: 14, color: "#34d399" },
  { x: 770, y: 400, rx: 72, ry: 13, color: "#a78bfa" },
];

// Glowing aquatic plants (x, y, height, segments, color, speed, phase)
const PLANTS = [
  { x: 95, y: 540, height: 85, segments: 6, color: "#2dd4bf", speed: 1.6, phase: 0.2 },
  { x: 130, y: 548, height: 65, segments: 5, color: "#38bdf8", speed: 2.0, phase: 1.1 },
  { x: 295, y: 465, height: 42, segments: 4, color: "#34d399", speed: 2.3, phase: 2.4 },
  { x: 410, y: 545, height: 95, segments: 7, color: "#22d3ee", speed: 1.4, phase: 0.8 },
  { x: 545, y: 550, height: 70, segments: 5, color: "#818cf8", speed: 1.9, phase: 3.1 },
  { x: 715, y: 400, height: 48, segments: 4, color: "#c084fc", speed: 2.1, phase: 1.7 },
  { x: 840, y: 542, height: 88, segments: 6, color: "#2dd4bf", speed: 1.5, phase: 2.9 },
];

// Mystical light shafts from upper cavern opening
const LIGHT_SHAFTS = [
  { xTop: 310, xBottom: 190, widthTop: 70, widthBottom: 180, alpha: 0.08 },
  { xTop: 460, xBottom: 430, widthTop: 95, widthBottom: 240, alpha: 0.11 },
  { xTop: 610, xBottom: 680, widthTop: 60, widthBottom: 160, alpha: 0.07 },
];

// Floating mystical motes & rising water bubbles
const PARTICLES = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 97) % GAME_WIDTH,
  y: (i * 61) % GAME_HEIGHT,
  r: 1.2 + (i % 3) * 0.9,
  vy: -(8 + (i % 5) * 4),
  vx: (i % 2 === 0 ? 1 : -1) * (3 + (i % 4)),
  alpha: 0.25 + (i % 4) * 0.15,
  isBubble: i % 3 === 0,
  phase: i * 0.7,
}));

// ==========================================
// PHASE 3: PLAYER CHARACTER & MOVEMENT
// ==========================================

const FLOOR_Y = GAME_HEIGHT - 44;

const player = {
  x: 170,
  y: 280,
  width: 26,
  height: 38,
  vx: 0,
  vy: 0,
  speed: 240,
  accel: 1800,
  friction: 1500,
  jumpForce: 490,
  gravity: 1150,
  onGround: false,
  facing: 1, // 1 = right, -1 = left
  animTimer: 0,
  state: "idle", // "idle" | "run" | "jump" | "dash"
  // Phase 10: High Speed Dash
  isDashing: false,
  dashTimer: 0,
  dashDuration: 0.22,
  dashCooldown: 0,
  dashCooldownDuration: 1.1,
  dashSpeed: 680,
  dashEnergyCost: 18,
  dashDir: 1,
  dashTrail: [],
};

/**
 * Attempt to trigger a high-speed dash if off cooldown and enough battery energy exists.
 */
function tryStartDash() {
  if (player.isDashing || player.dashCooldown > 0) return;

  const totalCharge = batteries[0].charge + batteries[1].charge;
  if (totalCharge < player.dashEnergyCost) return;

  // Drain evenly across both batteries, falling back to the other if one is low
  let remaining = player.dashEnergyCost;
  for (const bat of batteries) {
    const share = Math.min(bat.charge, remaining / (remaining === player.dashEnergyCost ? 2 : 1));
    bat.charge = Math.max(0, bat.charge - share);
    remaining -= share;
  }
  if (remaining > 0) {
    for (const bat of batteries) {
      const take = Math.min(bat.charge, remaining);
      bat.charge = Math.max(0, bat.charge - take);
      remaining -= take;
    }
  }

  player.isDashing = true;
  player.dashTimer = player.dashDuration;
  player.dashCooldown = player.dashCooldownDuration;
  player.dashDir =
    keys["ArrowLeft"] || keys["KeyA"]
      ? -1
      : keys["ArrowRight"] || keys["KeyD"]
        ? 1
        : player.facing;
  player.facing = player.dashDir;
  player.vx = player.dashDir * player.dashSpeed;
  player.vy = 0;
  soundFX.playDash();
}

/**
 * Axis-Aligned Bounding Box (AABB) overlap check.
 */
function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.width > b.x &&
    a.y < b.y + b.h &&
    a.y + a.height > b.y
  );
}

/**
 * Update player movement, physics, collisions, and animation state.
 * @param {number} dt
 */
function updatePlayer(dt) {
  const moveLeft = keys["ArrowLeft"] || keys["KeyA"];
  const moveRight = keys["ArrowRight"] || keys["KeyD"];
  const jumpPressed = keys["ArrowUp"] || keys["KeyW"] || keys["Space"];

  // Update dash cooldown and afterimage trail
  if (player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  }
  for (let i = player.dashTrail.length - 1; i >= 0; i--) {
    player.dashTrail[i].alpha -= dt * 4.5;
    if (player.dashTrail[i].alpha <= 0) {
      player.dashTrail.splice(i, 1);
    }
  }

  // Handle active dash vs normal movement
  if (player.isDashing) {
    player.dashTimer -= dt;
    player.vx = player.dashDir * player.dashSpeed;
    player.vy = 0;

    player.dashTrail.push({
      x: player.x + player.width / 2,
      y: player.y + player.height,
      facing: player.facing,
      alpha: 0.55,
    });

    if (player.dashTimer <= 0) {
      player.isDashing = false;
      player.vx *= 0.45;
    }
  } else {
    // Horizontal acceleration & friction
    if (moveLeft && !moveRight) {
      player.vx = Math.max(player.vx - player.accel * dt, -player.speed);
      player.facing = -1;
    } else if (moveRight && !moveLeft) {
      player.vx = Math.min(player.vx + player.accel * dt, player.speed);
      player.facing = 1;
    } else {
      if (player.vx > 0) {
        player.vx = Math.max(0, player.vx - player.friction * dt);
      } else if (player.vx < 0) {
        player.vx = Math.min(0, player.vx + player.friction * dt);
      }
    }

    // Jump
    if (jumpPressed && player.onGround) {
      player.vy = -player.jumpForce;
      player.onGround = false;
    }

    // Gravity
    player.vy += player.gravity * dt;
    if (player.vy > 700) player.vy = 700;
  }

  // Move X & resolve horizontal platform collisions
  player.x += player.vx * dt;
  for (const plat of PLATFORMS) {
    if (rectsOverlap(player, plat)) {
      if (player.vx > 0) {
        player.x = plat.x - player.width;
        player.vx = 0;
      } else if (player.vx < 0) {
        player.x = plat.x + plat.w;
        player.vx = 0;
      }
    }
  }

  // Environmental horizontal boundaries (dark chamber walls)
  const clampedPlayer = clampToChamber(player.x + player.width / 2, player.y + player.height / 2, player.width / 2);
  if (player.x < 36) {
    player.x = 36;
    player.vx = 0;
  } else if (player.x + player.width > GAME_WIDTH - 36) {
    player.x = GAME_WIDTH - 36 - player.width;
    player.vx = 0;
  }

  // Mild water drag when moving through a tidepool
  if (isPlayerInTidepool() && !player.isDashing) {
    player.vx *= 0.94;
  }

  // Update carried bolometer node position
  if (bolometerRig.carriedNode) {
    const targetPos = clampToChamber(
      player.x + player.width / 2 + player.facing * 20,
      player.y + player.height / 2,
      14
    );
    bolometerRig.carriedNode.x = targetPos.x;
    bolometerRig.carriedNode.y = targetPos.y;
  }

  // Move Y & resolve vertical platform collisions
  player.y += player.vy * dt;
  player.onGround = false;

  for (const plat of PLATFORMS) {
    if (rectsOverlap(player, plat)) {
      if (player.vy > 0) {
        player.y = plat.y - player.height;
        player.vy = 0;
        player.onGround = true;
      } else if (player.vy < 0) {
        player.y = plat.y + plat.h;
        player.vy = 0;
      }
    }
  }

  // Environmental vertical boundaries (ceiling & cove floor)
  if (player.y < 0) {
    player.y = 0;
    player.vy = 0;
  }
  if (player.y + player.height >= FLOOR_Y) {
    player.y = FLOOR_Y - player.height;
    player.vy = 0;
    player.onGround = true;
  }

  // Animation state
  if (player.isDashing) {
    player.state = "dash";
  } else if (!player.onGround) {
    player.state = "jump";
  } else if (Math.abs(player.vx) > 15) {
    player.state = "run";
  } else {
    player.state = "idle";
  }
  player.animTimer += dt * (player.state === "run" ? 10 : 3);
}

// ==========================================
// PHASE 4: TIDEPOOL-EDDY BOLOMETER RIG
// ==========================================

const bolometerRig = {
  nodes: [
    {
      id: "A",
      label: "NODE A",
      x: 155,
      y: 332,
      radius: 14,
      active: true,
      resonating: false,
      energy: 1,
      pulsePhase: 0,
      angle: 0.25,
      beamLength: 320,
    },
    {
      id: "B",
      label: "NODE B",
      x: 350,
      y: 457,
      radius: 14,
      active: false,
      resonating: false,
      energy: 0.2,
      pulsePhase: Math.PI,
      angle: -0.65,
      beamLength: 320,
    },
  ],
  selectedIndex: 0,
  aimingWithMouse: false,
  draggedNode: null,
  carriedNode: null, // Phase 12: Node carried by player with [F]
  dragStartX: 0,
  dragStartY: 0,
  hasDragged: false,
};

// ==========================================
// PHASE 12: COLLISION & INTERACTION
// ==========================================

/**
 * Find the nearest bolometer node within interaction range of the player.
 */
function getNearbyNode(maxDist = 64) {
  const px = player.x + player.width / 2;
  const py = player.y + player.height / 2;
  let nearest = null;
  let minDist = maxDist;

  for (let i = 0; i < bolometerRig.nodes.length; i++) {
    const node = bolometerRig.nodes[i];
    const d = Math.hypot(node.x - px, node.y - py);
    if (d < minDist) {
      minDist = d;
      nearest = { node, index: i, dist: d };
    }
  }
  return nearest;
}

/**
 * Clamp a coordinate pair inside the dark chamber walls and floor.
 */
function clampToChamber(x, y, pad = 18) {
  const minX = 36 + pad;
  const maxX = GAME_WIDTH - 36 - pad;
  const minY = 48 + pad;
  const maxY = FLOOR_Y - 12;
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

/**
 * Check if the player is currently standing in any tidepool obstacle.
 */
function isPlayerInTidepool() {
  const px = player.x + player.width / 2;
  const py = player.y + player.height;
  for (const pool of TIDEPOOLS) {
    const dx = (px - pool.x) / pool.rx;
    const dy = (py - pool.y) / (pool.ry * 2.2);
    if (dx * dx + dy * dy <= 1) {
      return pool;
    }
  }
  return null;
}

/**
 * Pick up or drop the nearest bolometer node using [F].
 */
function toggleCarryNode() {
  if (bolometerRig.carriedNode) {
    const clamped = clampToChamber(bolometerRig.carriedNode.x, bolometerRig.carriedNode.y, 14);
    bolometerRig.carriedNode.x = clamped.x;
    bolometerRig.carriedNode.y = clamped.y;
    bolometerRig.carriedNode = null;
    return;
  }

  const nearby = getNearbyNode(64);
  if (nearby) {
    bolometerRig.carriedNode = nearby.node;
    bolometerRig.selectedIndex = nearby.index;
  }
}

/**
 * Render diegetic interaction prompts and tidepool contact ripples.
 */
function renderInteractions() {
  const pool = isPlayerInTidepool();
  if (pool) {
    ctx.save();
    ctx.strokeStyle = `${pool.color}99`;
    ctx.lineWidth = 1.5;
    const rippleR = 14 + Math.sin(gameState.animTime * 8) * 4;
    ctx.beginPath();
    ctx.ellipse(player.x + player.width / 2, player.y + player.height, rippleR, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (gameState.current !== STATES.PLAYING) return;

  const nearby = getNearbyNode(64);
  if (nearby && !bolometerRig.carriedNode) {
    const { node } = nearby;
    ctx.save();
    ctx.fillStyle = "rgba(7, 13, 25, 0.85)";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(node.x - 56, node.y + 18, 112, 18, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e0f2fe";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("[E] TOGGLE  [F] MOVE", node.x, node.y + 30);
    ctx.restore();
  }
}

/**
 * Check if a sensor node is positioned within a tidepool's resonance zone.
 */
function isNodeInTidepool(node) {
  for (const pool of TIDEPOOLS) {
    const dx = (node.x - pool.x) / (pool.rx * 1.15);
    const dy = (node.y - pool.y) / (pool.ry * 2.0);
    if (dx * dx + dy * dy <= 1) {
      return true;
    }
  }
  return false;
}

/**
 * Toggle the nearest bolometer node to the player.
 */
function toggleNearestNode() {
  const px = player.x + player.width / 2;
  const py = player.y + player.height / 2;
  let nearest = null;
  let minDist = 75;

  for (const node of bolometerRig.nodes) {
    const d = Math.hypot(node.x - px, node.y - py);
    if (d < minDist) {
      minDist = d;
      nearest = node;
    }
  }

  if (nearest) {
    nearest.active = !nearest.active;
    soundFX.playToggle(nearest.active);
  }
}

/**
 * Update bolometer rig states, resonance, and energy levels.
 * @param {number} dt
 */
function updateBolometerRig(dt) {
  // Keyboard rotation for the selected sensor node (J/L or [ / ])
  const selectedNode = bolometerRig.nodes[bolometerRig.selectedIndex];
  if (selectedNode) {
    const rotSpeed = 2.4;
    if (keys["KeyJ"] || keys["BracketLeft"]) {
      selectedNode.angle -= rotSpeed * dt;
    }
    if (keys["KeyL"] || keys["BracketRight"]) {
      selectedNode.angle += rotSpeed * dt;
    }
  }

  for (const node of bolometerRig.nodes) {
    node.resonating = node.active && isNodeInTidepool(node);
    const targetEnergy = node.active ? (node.resonating ? 1.0 : 0.7) : 0.15;
    node.energy += (targetEnergy - node.energy) * Math.min(1, dt * 6);
    node.pulsePhase += dt * (node.active ? 4.5 : 1.2);
  }
}

/**
 * Render the two connected bolometer sensor nodes and their energy tether.
 */
function renderBolometerRig() {
  const [nodeA, nodeB] = bolometerRig.nodes;
  const bothActive = nodeA.active && nodeB.active;
  const t = gameState.animTime;

  // 1. Connecting energy cable/tether between Node A and Node B
  ctx.save();
  ctx.beginPath();
  const midX = (nodeA.x + nodeB.x) / 2;
  const midY = (nodeA.y + nodeB.y) / 2 + 28;
  ctx.moveTo(nodeA.x, nodeA.y);
  ctx.quadraticCurveTo(midX, midY, nodeB.x, nodeB.y);
  ctx.strokeStyle = bothActive ? "rgba(56, 189, 248, 0.75)" : "rgba(100, 116, 139, 0.45)";
  ctx.lineWidth = bothActive ? 3 : 2;
  ctx.stroke();

  // Animated energy pulse along the tether when active
  if (nodeA.active || nodeB.active) {
    const pulseT = (t * 0.8) % 1;
    const invT = 1 - pulseT;
    const px = invT * invT * nodeA.x + 2 * invT * pulseT * midX + pulseT * pulseT * nodeB.x;
    const py = invT * invT * nodeA.y + 2 * invT * pulseT * midY + pulseT * pulseT * nodeB.y;

    ctx.fillStyle = bothActive ? "#34d399" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Render radiant aiming beams for active sensor nodes
  for (let i = 0; i < bolometerRig.nodes.length; i++) {
    const node = bolometerRig.nodes[i];
    if (!node.active) continue;

    const endX = node.x + Math.cos(node.angle) * node.beamLength;
    const endY = node.y + Math.sin(node.angle) * node.beamLength;
    const beamColor = node.resonating ? "52, 211, 153" : "56, 189, 248";

    ctx.save();
    // Outer soft beam glow
    const beamGrad = ctx.createLinearGradient(node.x, node.y, endX, endY);
    beamGrad.addColorStop(0, `rgba(${beamColor}, 0.55)`);
    beamGrad.addColorStop(0.7, `rgba(${beamColor}, 0.22)`);
    beamGrad.addColorStop(1, `rgba(${beamColor}, 0)`);

    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = node.resonating ? 10 : 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(node.x, node.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Animated dashed core beam
    ctx.strokeStyle = `rgba(248, 250, 252, 0.8)`;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -t * 90;
    ctx.beginPath();
    ctx.moveTo(node.x, node.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Emitter direction indicator on node rim
    const tipX = node.x + Math.cos(node.angle) * (node.radius + 5);
    const tipY = node.y + Math.sin(node.angle) * (node.radius + 5);
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Render each sensor node
  for (let i = 0; i < bolometerRig.nodes.length; i++) {
    const node = bolometerRig.nodes[i];
    const isSelected = i === bolometerRig.selectedIndex;
    const glowRadius = 22 + Math.sin(node.pulsePhase) * 5;
    const glowColor = node.resonating
      ? "rgba(52, 211, 153, 0.45)"
      : node.active
        ? "rgba(56, 189, 248, 0.35)"
        : "rgba(148, 163, 184, 0.12)";

    // Outer glow
    const grad = ctx.createRadialGradient(node.x, node.y, 2, node.x, node.y, glowRadius);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(node.x, node.y, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // Eddy coil ring
    ctx.strokeStyle = node.active ? "#38bdf8" : "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Metallic housing
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius - 3, 0, Math.PI * 2);
    ctx.fill();

    // Glowing indicator core
    ctx.fillStyle = node.resonating ? "#34d399" : node.active ? "#38bdf8" : "#64748b";
    ctx.beginPath();
    ctx.arc(node.x, node.y, 5, 0, Math.PI * 2);
    ctx.fill();

    // Selection ring for keyboard/mouse aiming
    if (isSelected) {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Node label & state
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    const statusText = node.resonating ? "RESONATING" : node.active ? "ACTIVE" : "STANDBY";
    ctx.fillText(`${node.label} [${statusText}]`, node.x, node.y - 20);
  }
}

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
    if (
      (event.code === "KeyR" || event.code === "Enter") &&
      (gameState.current === STATES.VICTORY || gameState.current === STATES.GAMEOVER)
    ) {
      gameState.current = STATES.PLAYING;
      gameState.elapsedTime = 0;
      gameState.score = 0;
      gameState.eddyExposure = 0;
      loadLevel(moonTide.level);
    } else if (event.code === "Space" && gameState.current === STATES.MENU) {
      gameState.current = STATES.PLAYING;
    } else if (event.code === "KeyE" && gameState.current === STATES.PLAYING) {
      toggleNearestNode();
    } else if (event.code === "KeyF" && gameState.current === STATES.PLAYING) {
      toggleCarryNode();
    } else if (event.code === "KeyQ" && gameState.current === STATES.PLAYING) {
      bolometerRig.selectedIndex = (bolometerRig.selectedIndex + 1) % bolometerRig.nodes.length;
    } else if (
      (event.code === "ShiftLeft" || event.code === "ShiftRight" || event.code === "KeyK") &&
      gameState.current === STATES.PLAYING
    ) {
      tryStartDash();
    } else if (event.code === "Digit1") {
      loadLevel(1);
    } else if (event.code === "Digit2") {
      loadLevel(2);
    } else if (event.code === "KeyM") {
      soundFX.muted = !soundFX.muted;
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

    if (bolometerRig.aimingWithMouse && gameState.current === STATES.PLAYING) {
      const selected = bolometerRig.nodes[bolometerRig.selectedIndex];
      if (selected) {
        selected.angle = Math.atan2(mouse.y - selected.y, mouse.x - selected.x);
      }
    }

    if (bolometerRig.draggedNode && gameState.current === STATES.PLAYING) {
      const dist = Math.hypot(mouse.x - bolometerRig.dragStartX, mouse.y - bolometerRig.dragStartY);
      if (dist > 4) {
        bolometerRig.hasDragged = true;
      }
      const clamped = clampToChamber(mouse.x, mouse.y, 14);
      bolometerRig.draggedNode.x = clamped.x;
      bolometerRig.draggedNode.y = clamped.y;
    }
  });

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  canvas.addEventListener("mousedown", (event) => {
    updateMousePosition(event);

    if (event.button === 2 && gameState.current === STATES.PLAYING) {
      bolometerRig.aimingWithMouse = true;
      const selected = bolometerRig.nodes[bolometerRig.selectedIndex];
      if (selected) {
        selected.angle = Math.atan2(mouse.y - selected.y, mouse.x - selected.x);
      }
      return;
    }

    if (event.button === 0) {
      mouse.isDown = true;
      mouse.justPressed = true;

      if (gameState.current !== STATES.PLAYING) {
        const buttons = getOverlayButtons();
        for (const btn of buttons) {
          if (
            mouse.x >= btn.x &&
            mouse.x <= btn.x + btn.w &&
            mouse.y >= btn.y &&
            mouse.y <= btn.y + btn.h
          ) {
            soundFX.playToggle(true);
            btn.action();
            return;
          }
        }
        return;
      }

      if (gameState.current === STATES.PLAYING) {
        for (let i = 0; i < bolometerRig.nodes.length; i++) {
          const node = bolometerRig.nodes[i];
          if (Math.hypot(mouse.x - node.x, mouse.y - node.y) <= node.radius + 6) {
            bolometerRig.selectedIndex = i;
            bolometerRig.draggedNode = node;
            bolometerRig.dragStartX = mouse.x;
            bolometerRig.dragStartY = mouse.y;
            bolometerRig.hasDragged = false;
            break;
          }
        }
      }
    }
  });

  window.addEventListener("mouseup", (event) => {
    if (event.button === 2) {
      bolometerRig.aimingWithMouse = false;
    }
    if (event.button === 0) {
      mouse.isDown = false;
      if (bolometerRig.draggedNode) {
        if (!bolometerRig.hasDragged) {
          bolometerRig.draggedNode.active = !bolometerRig.draggedNode.active;
        }
        bolometerRig.draggedNode = null;
      }
    }
  });
}

// ==========================================
// PHASE 6: HIDDEN HEAT SOURCES
// ==========================================

const HEAT_SOURCES = [
  {
    id: "hs-1",
    name: "THERMAL VENT α",
    x: 68,
    y: 165,
    intensity: 0.85,
    detectionRadius: 28,
    state: "hidden", // "hidden" | "discovered"
    heatProgress: 0,
    pulsePhase: 0.4,
  },
  {
    id: "hs-2",
    name: "EMBER RIFT β",
    x: 52,
    y: 390,
    intensity: 0.72,
    detectionRadius: 26,
    state: "hidden",
    heatProgress: 0,
    pulsePhase: 1.8,
  },
  {
    id: "hs-3",
    name: "FUMAROLE γ",
    x: 882,
    y: 140,
    intensity: 0.92,
    detectionRadius: 30,
    state: "hidden",
    heatProgress: 0,
    pulsePhase: 2.9,
  },
  {
    id: "hs-4",
    name: "CORE SEEP δ",
    x: 895,
    y: 345,
    intensity: 0.65,
    detectionRadius: 26,
    state: "hidden",
    heatProgress: 0,
    pulsePhase: 4.1,
  },
  {
    id: "hs-5",
    name: "CALDERA NODE ε",
    x: 520,
    y: 92,
    intensity: 0.78,
    detectionRadius: 28,
    state: "hidden",
    heatProgress: 0,
    pulsePhase: 5.2,
  },
];

// Active expanding discovery shockwaves
const DETECTION_FLASHES = [];

// ==========================================
// PHASE 8: HEAT MAPPING SYSTEM
// ==========================================

const heatMap = {
  records: [],
  toastMessage: "",
  toastTimer: 0,
};

/**
 * Record a newly discovered heat source into the heat map.
 */
function recordHeatSource(source) {
  if (heatMap.records.some((r) => r.id === source.id)) return;
  heatMap.records.push({
    id: source.id,
    name: source.name,
    x: source.x,
    y: source.y,
    intensity: source.intensity,
    mappedAt: gameState.elapsedTime,
  });
  heatMap.toastMessage = `MAPPED: ${source.name} (${Math.round(source.intensity * 100)}%)`;
  heatMap.toastTimer = 2.8;
  soundFX.playDiscovered();

  if (heatMap.records.length === HEAT_SOURCES.length) {
    gameState.current = STATES.VICTORY;
    gameState.endReason =
      moonTide.level === 1
        ? "SHELTERED COVE FULLY MAPPED"
        : "ALL DEEP-CHAMBER HEAT SOURCES MAPPED";
  }
}

/**
 * Update heat map feedback timers.
 */
function updateHeatMap(dt) {
  if (heatMap.toastTimer > 0) {
    heatMap.toastTimer = Math.max(0, heatMap.toastTimer - dt);
  }
}

/**
 * Render the thermal mini-map overlay, progress bar, and mapping toast.
 */
function renderHeatMap() {
  const total = HEAT_SOURCES.length;
  const mapped = heatMap.records.length;
  const progress = total > 0 ? mapped / total : 0;

  // 1. Compact mini-map panel (bottom-right)
  const mapW = 156;
  const mapH = 98;
  const mapX = GAME_WIDTH - mapW - 18;
  const mapY = GAME_HEIGHT - mapH - 18;

  ctx.save();
  ctx.fillStyle = "rgba(7, 13, 25, 0.82)";
  ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 6);
  ctx.fill();
  ctx.stroke();

  // Header text
  ctx.fillStyle = "#bae6fd";
  ctx.font = "bold 10px monospace";
  ctx.textAlign = "left";
  ctx.fillText(`HEAT MAP ${mapped}/${total}`, mapX + 8, mapY + 14);

  ctx.fillStyle = "#fb923c";
  ctx.textAlign = "right";
  ctx.fillText(`${Math.round(progress * 100)}%`, mapX + mapW - 8, mapY + 14);

  // Progress bar
  const barX = mapX + 8;
  const barY = mapY + 20;
  const barW = mapW - 16;
  const barH = 5;
  ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 2);
  ctx.fill();

  if (progress > 0) {
    const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    barGrad.addColorStop(0, "#fb923c");
    barGrad.addColorStop(1, "#34d399");
    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * progress, barH, 2);
    ctx.fill();
  }

  // Mini-map plot area
  const plotX = mapX + 8;
  const plotY = mapY + 31;
  const plotW = mapW - 16;
  const plotH = mapH - 38;
  ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
  ctx.fillRect(plotX, plotY, plotW, plotH);

  // Plot sensor nodes as tiny cyan dots
  for (const node of bolometerRig.nodes) {
    const nx = plotX + (node.x / GAME_WIDTH) * plotW;
    const ny = plotY + (node.y / GAME_HEIGHT) * plotH;
    ctx.fillStyle = node.active ? "#38bdf8" : "#64748b";
    ctx.beginPath();
    ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Plot mapped heat sources as glowing orange blips
  for (const rec of heatMap.records) {
    const rx = plotX + (rec.x / GAME_WIDTH) * plotW;
    const ry = plotY + (rec.y / GAME_HEIGHT) * plotH;
    ctx.fillStyle = "rgba(251, 146, 60, 0.35)";
    ctx.beginPath();
    ctx.arc(rx, ry, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fdba74";
    ctx.beginPath();
    ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Mapping success toast notification
  if (heatMap.toastTimer > 0) {
    const alpha = Math.min(1, heatMap.toastTimer * 1.2);
    ctx.globalAlpha = alpha;
    const toastW = 290;
    const toastH = 30;
    const toastX = (GAME_WIDTH - toastW) / 2;
    const toastY = 54;

    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(toastX, toastY, toastW, toastH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#d1fae5";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(heatMap.toastMessage, GAME_WIDTH / 2, toastY + 19);
  }

  ctx.restore();
}

/**
 * Shortest angle difference in radians in [-PI, PI].
 */
function angleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Evaluate how strongly an active sensor node detects a heat source
 * using distance calculation, directional alignment, and detection range.
 */
function evaluateSensorDetection(node, source) {
  if (!node.active) return 0;

  const dx = source.x - node.x;
  const dy = source.y - node.y;
  const dist = Math.hypot(dx, dy);

  // Outside detection range
  if (dist > node.beamLength + source.detectionRadius) {
    return 0;
  }

  // Directional alignment check (cosine / angular cone)
  const targetAngle = Math.atan2(dy, dx);
  const diff = Math.abs(angleDiff(node.angle, targetAngle));
  const maxCone = Math.atan2(source.detectionRadius, Math.max(dist, 1));

  if (diff > Math.max(0.14, maxCone)) {
    return 0;
  }

  const distFactor = 1 - Math.min(1, dist / (node.beamLength + source.detectionRadius));
  const alignFactor = 1 - diff / Math.max(0.14, maxCone);
  return Math.max(0.15, distFactor * 0.45 + alignFactor * 0.55);
}

/**
 * Check active radiant sensor beams against hidden heat sources.
 * @param {number} dt
 */
function updateHeatSources(dt) {
  // Update discovery shockwave flashes
  for (let i = DETECTION_FLASHES.length - 1; i >= 0; i--) {
    const f = DETECTION_FLASHES[i];
    f.radius += 140 * dt;
    f.alpha -= 1.5 * dt;
    if (f.alpha <= 0) {
      DETECTION_FLASHES.splice(i, 1);
    }
  }

  for (const source of HEAT_SOURCES) {
    source.pulsePhase += dt * (2.5 + source.intensity * 2.5);
    source.signalStrength = 0;

    for (const node of bolometerRig.nodes) {
      const strength = evaluateSensorDetection(node, source);
      if (strength > source.signalStrength) {
        source.signalStrength = strength;
      }
    }

    if (source.state === "discovered") continue;

    if (source.signalStrength > 0) {
      const rate = 1.4 + source.signalStrength * 1.8;
      source.heatProgress = Math.min(1, source.heatProgress + dt * rate);
      if (source.heatProgress >= 1) {
        source.state = "discovered";
        gameState.score += Math.round(source.intensity * 100);
        recordHeatSource(source);
        DETECTION_FLASHES.push({
          x: source.x,
          y: source.y,
          radius: 10,
          alpha: 0.95,
        });
      }
    } else {
      source.heatProgress = Math.max(0, source.heatProgress - dt * 0.6);
    }
  }
}

/**
 * Render glowing detection effects and discovered heat sources.
 */
function renderHeatSources() {
  // Expanding discovery shockwaves
  for (const f of DETECTION_FLASHES) {
    ctx.save();
    ctx.strokeStyle = `rgba(251, 146, 60, ${f.alpha})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const source of HEAT_SOURCES) {
    // Glowing scan/lock-on effect while targeting a hidden heat source
    if (source.state === "hidden" && source.heatProgress > 0.05) {
      const p = source.heatProgress;
      const scanRadius = 10 + p * source.detectionRadius;

      const scanGrad = ctx.createRadialGradient(
        source.x,
        source.y,
        1,
        source.x,
        source.y,
        scanRadius
      );
      scanGrad.addColorStop(0, `rgba(253, 186, 116, ${0.5 * p})`);
      scanGrad.addColorStop(1, "rgba(251, 146, 60, 0)");
      ctx.fillStyle = scanGrad;
      ctx.beginPath();
      ctx.arc(source.x, source.y, scanRadius, 0, Math.PI * 2);
      ctx.fill();

      // Progress arc around the hidden source
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.85 * p})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(
        source.x,
        source.y,
        source.detectionRadius * 0.85,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * p
      );
      ctx.stroke();
      continue;
    }

    if (source.state !== "discovered") continue;

    const pulse = Math.sin(source.pulsePhase) * 4;
    const outerRadius = 22 + source.intensity * 18 + pulse;

    // Warm thermal glow
    const grad = ctx.createRadialGradient(
      source.x,
      source.y,
      2,
      source.x,
      source.y,
      outerRadius
    );
    grad.addColorStop(0, "rgba(255, 237, 213, 0.95)");
    grad.addColorStop(0.35, `rgba(251, 146, 60, ${0.65 * source.intensity})`);
    grad.addColorStop(0.7, `rgba(239, 68, 68, ${0.3 * source.intensity})`);
    grad.addColorStop(1, "rgba(239, 68, 68, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(source.x, source.y, outerRadius, 0, Math.PI * 2);
    ctx.fill();

    // Detection ring
    ctx.strokeStyle = "rgba(251, 146, 60, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(source.x, source.y, source.detectionRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Bright core
    ctx.fillStyle = "#fff7ed";
    ctx.beginPath();
    ctx.arc(source.x, source.y, 4 + source.intensity * 3, 0, Math.PI * 2);
    ctx.fill();

    // Label
    ctx.fillStyle = "#fed7aa";
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      `${source.name} [${Math.round(source.intensity * 100)}%]`,
      source.x,
      source.y - source.detectionRadius - 6
    );
  }
}

// ==========================================
// PHASE 9: DUAL BATTERY SYSTEM
// ==========================================

const batteries = [
  {
    id: "A",
    label: "BAT A",
    charge: 100,
    capacity: 100,
    drainRate: 6.5,     // % per second when active
    rechargeRate: 12.0, // % per second when standby
    warning: "NONE",    // "NONE" | "LOW" | "CRITICAL"
    isCharging: false,
  },
  {
    id: "B",
    label: "BAT B",
    charge: 100,
    capacity: 100,
    drainRate: 6.5,
    rechargeRate: 12.0,
    warning: "NONE",
    isCharging: false,
  },
];

/**
 * Update both independent batteries based on sensor node activity and tidepool resonance.
 * @param {number} dt
 */
function updateBatteries(dt) {
  for (let i = 0; i < batteries.length; i++) {
    const bat = batteries[i];
    const node = bolometerRig.nodes[i];
    if (!node) continue;

    if (node.active) {
      // Tidepool resonance offsets part of the energy drain
      const effectiveDrain = node.resonating ? bat.drainRate * 0.4 : bat.drainRate;
      bat.charge = Math.max(0, bat.charge - effectiveDrain * dt);
      bat.isCharging = false;

      // Auto-shutoff when depleted
      if (bat.charge <= 0) {
        node.active = false;
      }
    } else {
      bat.charge = Math.min(bat.capacity, bat.charge + bat.rechargeRate * dt);
      bat.isCharging = bat.charge < bat.capacity;
    }

    // Two-tier energy warnings
    if (bat.charge <= 12) {
      bat.warning = "CRITICAL";
      soundFX.playBatteryWarning();
    } else if (bat.charge <= 30) {
      bat.warning = "LOW";
    } else {
      bat.warning = "NONE";
    }
  }
}

/**
 * Render the two independent battery gauges and energy warnings in the HUD.
 */
function renderBatteriesHUD() {
  const startX = 20;
  const gaugeW = 138;
  const gaugeH = 22;
  const gap = 8;
  const startY = GAME_HEIGHT - 20 - batteries.length * (gaugeH + gap);
  const blink = Math.sin(gameState.animTime * 8) > 0;

  ctx.save();
  for (let i = 0; i < batteries.length; i++) {
    const bat = batteries[i];
    const y = startY + i * (gaugeH + gap);
    const ratio = bat.charge / bat.capacity;

    // Background pill
    ctx.fillStyle = "rgba(7, 13, 25, 0.82)";
    ctx.strokeStyle =
      bat.warning === "CRITICAL" && blink
        ? "#ef4444"
        : bat.warning === "LOW"
          ? "#f59e0b"
          : "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(startX, y, gaugeW, gaugeH, 5);
    ctx.fill();
    ctx.stroke();

    // Fill bar
    const fillColor =
      bat.warning === "CRITICAL"
        ? "#ef4444"
        : bat.warning === "LOW"
          ? "#f59e0b"
          : bat.isCharging
            ? "#34d399"
            : "#38bdf8";

    const innerW = (gaugeW - 56) * ratio;
    ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
    ctx.beginPath();
    ctx.roundRect(startX + 48, y + 5, gaugeW - 56, gaugeH - 10, 3);
    ctx.fill();

    if (innerW > 0) {
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.roundRect(startX + 48, y + 5, innerW, gaugeH - 10, 3);
      ctx.fill();
    }

    // Label
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText(bat.label, startX + 8, y + 14);

    // Percentage / warning readout to the right
    ctx.textAlign = "left";
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = fillColor;
    const statusLabel =
      bat.warning === "CRITICAL"
        ? `${Math.round(bat.charge)}% ! CRITICAL`
        : bat.warning === "LOW"
          ? `${Math.round(bat.charge)}% LOW`
          : bat.isCharging
            ? `${Math.round(bat.charge)}% +`
            : `${Math.round(bat.charge)}%`;
    ctx.fillText(statusLabel, startX + gaugeW + 8, y + 14);
  }
  ctx.restore();
}

// ==========================================
// PHASE 11: MOON-TIDE EDDIES (LEVEL 2 HAZARDS)
// ==========================================

const moonTide = {
  level: 1, // Press 2 to enter Level 2 (Moon-Tide Eddies), 1 for Level 1
  cycleTime: 0,
  tideFactor: 0, // 0..1 receding/rising moon-tide cycle
  warningFlash: 0,
  eddies: [
    { x: 260, y: 420, radius: 34, vx: 65, minX: 140, maxX: 430, spin: 0 },
    { x: 640, y: 310, radius: 38, vx: -78, minX: 470, maxX: 820, spin: 1.5 },
    { x: 500, y: 495, radius: 30, vx: 90, minX: 220, maxX: 780, spin: 3.1 },
  ],
  barriers: [
    { x: 390, baseY: 365, w: 32, maxH: 110, phase: 0 },
    { x: 615, baseY: 420, w: 34, maxH: 125, phase: Math.PI },
  ],
};

/**
 * Update moving moon-tide eddies, rising pathway barriers, and player collisions.
 * @param {number} dt
 */
function updateMoonTide(dt) {
  if (moonTide.level < 2) return;

  moonTide.cycleTime += dt;
  moonTide.tideFactor = (Math.sin(moonTide.cycleTime * 0.7) + 1) / 2;
  moonTide.warningFlash = Math.max(0, moonTide.warningFlash - dt * 2.5);

  const px = player.x + player.width / 2;
  const py = player.y + player.height / 2;

  // Move swirling eddies and check player collision
  for (const eddy of moonTide.eddies) {
    eddy.x += eddy.vx * dt;
    eddy.spin += dt * (eddy.vx > 0 ? 4.5 : -4.5);

    if (eddy.x < eddy.minX) {
      eddy.x = eddy.minX;
      eddy.vx = Math.abs(eddy.vx);
    } else if (eddy.x > eddy.maxX) {
      eddy.x = eddy.maxX;
      eddy.vx = -Math.abs(eddy.vx);
    }

    const dx = px - eddy.x;
    const dy = py - eddy.y;
    const dist = Math.hypot(dx, dy);

    if (dist < eddy.radius + 14 && !player.isDashing) {
      // Swirling push current + minor battery disruption
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      player.vx += nx * 420 * dt;
      player.vy += ny * 180 * dt;
      batteries[0].charge = Math.max(0, batteries[0].charge - 6 * dt);
      batteries[1].charge = Math.max(0, batteries[1].charge - 6 * dt);
      moonTide.warningFlash = 0.85;
      gameState.eddyExposure += dt;
    }
  }

  // Update progressively blocked pathway barriers
  for (const b of moonTide.barriers) {
    const wave = (Math.sin(moonTide.cycleTime * 0.9 + b.phase) + 1) / 2;
    b.currentH = wave * b.maxH;
    b.currentY = b.baseY - b.currentH;
    b.isWarning = wave > 0.25 && wave < 0.65;

    if (
      b.currentH > 20 &&
      !player.isDashing &&
      player.x < b.x + b.w &&
      player.x + player.width > b.x &&
      player.y < b.currentY + b.currentH &&
      player.y + player.height > b.currentY
    ) {
      if (px < b.x + b.w / 2) {
        player.x = b.x - player.width;
      } else {
        player.x = b.x + b.w;
      }
      player.vx = -player.vx * 0.4;
      moonTide.warningFlash = 0.7;
    }
  }
}

/**
 * Render animated moon-tide eddies, pathway barriers, and warning indicators.
 */
function renderMoonTide() {
  if (moonTide.level < 2) return;

  ctx.save();

  // Subtle moonlight hazard tint
  ctx.fillStyle = "rgba(56, 189, 248, 0.04)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // 1. Progressively blocked water-current barriers
  for (const b of moonTide.barriers) {
    if (b.currentH > 4) {
      const grad = ctx.createLinearGradient(b.x, b.currentY, b.x, b.baseY);
      grad.addColorStop(0, "rgba(125, 211, 252, 0.75)");
      grad.addColorStop(1, "rgba(14, 116, 144, 0.45)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(b.x, b.currentY, b.w, b.currentH, 6);
      ctx.fill();

      ctx.strokeStyle = "rgba(224, 242, 254, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Warning indicator when rising/blocking
    if (b.isWarning) {
      const blink = Math.sin(gameState.animTime * 10) > 0;
      if (blink) {
        ctx.fillStyle = "#facc15";
        ctx.font = "bold 14px monospace";
        ctx.textAlign = "center";
        ctx.fillText("▲", b.x + b.w / 2, b.baseY - b.currentH - 8);
      }
    }
  }

  // 2. Moving swirling moon-tide eddies
  for (const eddy of moonTide.eddies) {
    const grad = ctx.createRadialGradient(eddy.x, eddy.y, 4, eddy.x, eddy.y, eddy.radius);
    grad.addColorStop(0, "rgba(186, 230, 253, 0.5)");
    grad.addColorStop(0.6, "rgba(14, 165, 233, 0.25)");
    grad.addColorStop(1, "rgba(14, 165, 233, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(eddy.x, eddy.y, eddy.radius, 0, Math.PI * 2);
    ctx.fill();

    // Animated spinning vortex arcs
    ctx.strokeStyle = "rgba(186, 230, 253, 0.8)";
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 2; ring++) {
      const r = eddy.radius * (0.45 + ring * 0.35);
      const start = eddy.spin + ring * Math.PI;
      ctx.beginPath();
      ctx.arc(eddy.x, eddy.y, r, start, start + Math.PI * 1.15);
      ctx.stroke();
    }

    // Hazard marker
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("EDDY", eddy.x, eddy.y + eddy.radius + 12);
  }

  // 3. Brief edge flash on collision
  if (moonTide.warningFlash > 0) {
    ctx.strokeStyle = `rgba(244, 63, 94, ${moonTide.warningFlash * 0.7})`;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, GAME_WIDTH - 8, GAME_HEIGHT - 8);
  }

  ctx.restore();
}

/**
 * Update game logic for the current frame.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  gameState.animTime += dt;

  if (gameState.current === STATES.PLAYING) {
    gameState.elapsedTime += dt;
    updatePlayer(dt);
    updateBolometerRig(dt);
    updateBatteries(dt);
    updateHeatSources(dt);
    updateHeatMap(dt);
    updateMoonTide(dt);
  }

  // Update floating motes and water bubbles
  for (const p of PARTICLES) {
    p.y += p.vy * dt;
    p.x += Math.sin(gameState.animTime * 1.5 + p.phase) * p.vx * dt;

    if (p.y < -10) {
      p.y = p.isBubble ? GAME_HEIGHT - 15 : GAME_HEIGHT - 80;
      p.x = (p.x + 137) % GAME_WIDTH;
    }
  }

  // Check failure conditions (Phase 18)
  if (gameState.current === STATES.PLAYING) {
    const allDepleted = batteries.every((b) => b.charge <= 0.1);
    if (allDepleted && moonTide.warningFlash > 0.2) {
      gameState.current = STATES.GAMEOVER;
      gameState.endReason = "TOTAL BOLOMETER ENERGY DEPLETION";
    } else if (gameState.eddyExposure >= 3.5) {
      gameState.current = STATES.GAMEOVER;
      gameState.endReason = "RIG OVERWHELMED BY MOON-TIDE EDDIES";
    }
  }

  // Reset single-frame input flags
  mouse.justPressed = false;
}

/**
 * Render the fantasy sheltered cove environment.
 */
function renderEnvironment() {
  const t = gameState.animTime;

  // 1. Deep cavern backdrop gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  bgGrad.addColorStop(0, "#050914");
  bgGrad.addColorStop(0.55, "#0a1628");
  bgGrad.addColorStop(1, "#071d2b");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // 2. Dark chambers & recessed cavern silhouettes
  ctx.fillStyle = "#040710";
  // Left chamber wall
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(140, 0);
  ctx.lineTo(95, 130);
  ctx.lineTo(45, 260);
  ctx.lineTo(75, 420);
  ctx.lineTo(0, 560);
  ctx.closePath();
  ctx.fill();

  // Right chamber wall
  ctx.beginPath();
  ctx.moveTo(GAME_WIDTH, 0);
  ctx.lineTo(GAME_WIDTH - 160, 0);
  ctx.lineTo(GAME_WIDTH - 105, 150);
  ctx.lineTo(GAME_WIDTH - 60, 310);
  ctx.lineTo(GAME_WIDTH - 85, 470);
  ctx.lineTo(GAME_WIDTH, 580);
  ctx.closePath();
  ctx.fill();

  // Ceiling stalactites
  ctx.fillStyle = "#070c18";
  const stalactites = [180, 260, 370, 520, 660, 760];
  for (let i = 0; i < stalactites.length; i++) {
    const sx = stalactites[i];
    const sh = 45 + (i % 3) * 24;
    ctx.beginPath();
    ctx.moveTo(sx - 22, 0);
    ctx.lineTo(sx + 22, 0);
    ctx.lineTo(sx, sh);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Mystical light shafts from upper cavern opening
  for (const shaft of LIGHT_SHAFTS) {
    const grad = ctx.createLinearGradient(shaft.xTop, 0, shaft.xBottom, GAME_HEIGHT * 0.85);
    grad.addColorStop(0, `rgba(125, 211, 252, ${shaft.alpha})`);
    grad.addColorStop(1, "rgba(125, 211, 252, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(shaft.xTop - shaft.widthTop / 2, 0);
    ctx.lineTo(shaft.xTop + shaft.widthTop / 2, 0);
    ctx.lineTo(shaft.xBottom + shaft.widthBottom / 2, GAME_HEIGHT * 0.85);
    ctx.lineTo(shaft.xBottom - shaft.widthBottom / 2, GAME_HEIGHT * 0.85);
    ctx.closePath();
    ctx.fill();
  }

  // 4. Rocky platforms
  for (const plat of PLATFORMS) {
    const rockGrad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.h);
    rockGrad.addColorStop(0, "#1e293b");
    rockGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 8);
    ctx.fill();

    // Subtle rim highlight
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(plat.x + 8, plat.y + 1);
    ctx.lineTo(plat.x + plat.w - 8, plat.y + 1);
    ctx.stroke();
  }

  // 5. Glowing tidepools
  for (const pool of TIDEPOOLS) {
    // Outer bioluminescent aura
    const aura = ctx.createRadialGradient(pool.x, pool.y, 4, pool.x, pool.y, pool.rx * 1.25);
    aura.addColorStop(0, `${pool.color}44`);
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(pool.x, pool.y, pool.rx * 1.25, pool.ry * 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pool water surface
    ctx.fillStyle = `${pool.color}88`;
    ctx.beginPath();
    ctx.ellipse(pool.x, pool.y, pool.rx, pool.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated ripple ring
    const rippleScale = 0.55 + (Math.sin(t * 2 + pool.x) + 1) * 0.2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(pool.x, pool.y, pool.rx * rippleScale, pool.ry * rippleScale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 6. Glowing aquatic plants
  for (const plant of PLANTS) {
    const segH = plant.height / plant.segments;
    let px = plant.x;
    let py = plant.y;

    ctx.strokeStyle = plant.color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px, py);

    for (let s = 1; s <= plant.segments; s++) {
      const sway = Math.sin(t * plant.speed + plant.phase + s * 0.6) * (s * 3.2);
      px = plant.x + sway;
      py = plant.y - s * segH;
      ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Bioluminescent bulb at tip
    const bulbGlow = ctx.createRadialGradient(px, py, 1, px, py, 16);
    bulbGlow.addColorStop(0, plant.color);
    bulbGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bulbGlow;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. Animated cove water at the bottom
  const waterY = GAME_HEIGHT - 68;
  ctx.fillStyle = "rgba(14, 116, 144, 0.38)";
  ctx.beginPath();
  ctx.moveTo(0, GAME_HEIGHT);
  for (let x = 0; x <= GAME_WIDTH; x += 20) {
    const wave = Math.sin(x * 0.02 + t * 2.2) * 5 + Math.cos(x * 0.045 - t * 1.4) * 3;
    ctx.lineTo(x, waterY + wave);
  }
  ctx.lineTo(GAME_WIDTH, GAME_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Water surface shimmer line
  ctx.strokeStyle = "rgba(103, 232, 249, 0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= GAME_WIDTH; x += 20) {
    const wave = Math.sin(x * 0.02 + t * 2.2) * 5 + Math.cos(x * 0.045 - t * 1.4) * 3;
    if (x === 0) ctx.moveTo(x, waterY + wave);
    else ctx.lineTo(x, waterY + wave);
  }
  ctx.stroke();

  // 8. Floating mystical motes & bubbles
  for (const p of PARTICLES) {
    if (p.isBubble) {
      ctx.strokeStyle = `rgba(165, 243, 252, ${p.alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 1, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(196, 181, 253, ${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Render the animated player character.
 */
function renderPlayer() {
  // Phase 10: Dash afterimage trail
  for (const ghost of player.dashTrail) {
    ctx.save();
    ctx.globalAlpha = ghost.alpha;
    ctx.translate(ghost.x, ghost.y);
    ctx.scale(ghost.facing, 1);
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.roundRect(-8, -32, 16, 26, 6);
    ctx.fill();
    ctx.restore();
  }

  const cx = player.x + player.width / 2;
  const bob = player.state === "idle" ? Math.sin(player.animTimer) * 1.5 : 0;
  const legSwing = player.state === "run" ? Math.sin(player.animTimer) * 6 : 0;

  ctx.save();
  ctx.translate(cx, player.y + player.height);
  ctx.scale(player.facing, 1);

  // Subtle player aura
  const aura = ctx.createRadialGradient(0, -18, 2, 0, -18, 26);
  aura.addColorStop(0, "rgba(56, 189, 248, 0.22)");
  aura.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -18, 26, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, -12);
  ctx.lineTo(-4 + legSwing, -2);
  ctx.moveTo(4, -12);
  ctx.lineTo(4 - legSwing, -2);
  ctx.stroke();

  // Bolometer backpack
  ctx.fillStyle = "#0284c7";
  ctx.beginPath();
  ctx.roundRect(-11, -26 + bob, 6, 14, 2);
  ctx.fill();

  // Torso
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.roundRect(-7, -27 + bob, 14, 16, 4);
  ctx.fill();

  // Helmet / Head
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.arc(0, -32 + bob, 8, 0, Math.PI * 2);
  ctx.fill();

  // Glowing visor
  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.roundRect(1, -35 + bob, 7, 5, 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Render the complete unified gameplay HUD (Phase 13):
 * level, heat count, mapping %, sensor direction, dash availability, and hazard warnings.
 */
function renderGameplayHUD() {
  const total = HEAT_SOURCES.length;
  const mapped = heatMap.records.length;
  const pct = total > 0 ? Math.round((mapped / total) * 100) : 0;
  const selectedNode = bolometerRig.nodes[bolometerRig.selectedIndex];
  const deg = selectedNode ? Math.round((selectedNode.angle * 180) / Math.PI) : 0;
  const blink = Math.sin(gameState.animTime * 8) > 0;

  ctx.save();

  // Top HUD bar backdrop
  ctx.fillStyle = "rgba(5, 9, 20, 0.78)";
  ctx.fillRect(0, 0, GAME_WIDTH, 42);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 42);
  ctx.lineTo(GAME_WIDTH, 42);
  ctx.stroke();

  // Top-left: Title + Level + Heat Detection + Mapping %
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 13px 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("G0931 HALCYON BOLOMETER", 16, 19);

  ctx.font = "bold 11px monospace";
  ctx.fillStyle = moonTide.level >= 2 ? "#38bdf8" : "#34d399";
  ctx.fillText(`LVL ${moonTide.level}${moonTide.level >= 2 ? " [MOON-TIDE]" : ""}`, 16, 35);

  ctx.fillStyle = "#fdba74";
  ctx.fillText(`HEAT: ${mapped}/${total} (${pct}%)`, 155, 35);

  // Top-right: Sensor Direction + Score + State/Time
  ctx.textAlign = "right";
  ctx.font = "11px monospace";
  ctx.fillStyle = "#bae6fd";
  const nodeLabel = selectedNode ? selectedNode.label : "NODE";
  ctx.fillText(
    `${nodeLabel}: ${deg}° | SCORE: ${gameState.score} | ${gameState.current} | ${gameState.elapsedTime.toFixed(1)}s`,
    GAME_WIDTH - 16,
    25
  );

  // Dash availability pill (dynamically positioned above battery gauges)
  const dashX = 20;
  const dashY = GAME_HEIGHT - 20 - batteries.length * 30 - 28;
  const dashW = 138;
  const dashH = 20;
  const hasDashEnergy = batteries[0].charge + batteries[1].charge >= player.dashEnergyCost;
  const dashReady = player.dashCooldown <= 0 && hasDashEnergy;

  ctx.fillStyle = "rgba(7, 13, 25, 0.82)";
  ctx.strokeStyle = dashReady
    ? "#34d399"
    : !hasDashEnergy
      ? "#f59e0b"
      : "rgba(100, 116, 139, 0.5)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(dashX, dashY, dashW, dashH, 5);
  ctx.fill();
  ctx.stroke();

  if (player.dashCooldown > 0) {
    const cdRatio = 1 - player.dashCooldown / player.dashCooldownDuration;
    ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
    ctx.beginPath();
    ctx.roundRect(dashX + 2, dashY + 2, (dashW - 4) * cdRatio, dashH - 4, 3);
    ctx.fill();
  }

  ctx.font = "bold 10px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = dashReady ? "#d1fae5" : !hasDashEnergy ? "#fde68a" : "#94a3b8";
  const dashText = dashReady
    ? "DASH READY [SHIFT]"
    : !hasDashEnergy
      ? "DASH: LOW ENERGY"
      : `DASH CD ${player.dashCooldown.toFixed(1)}s`;
  ctx.fillText(dashText, dashX + dashW / 2, dashY + 13);

  // Environmental hazard warning banner (top-center when active)
  const anyCritical = batteries.some((b) => b.warning === "CRITICAL");
  const hazardActive = moonTide.warningFlash > 0.1 || anyCritical;
  if (hazardActive && blink && gameState.current === STATES.PLAYING) {
    const warnMsg = anyCritical ? "⚠ CRITICAL BATTERY LEVEL" : "⚠ MOON-TIDE EDDY DISRUPTION";
    ctx.fillStyle = "rgba(127, 29, 29, 0.88)";
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(GAME_WIDTH / 2 - 140, 48, 280, 24, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fee2e2";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.fillText(warnMsg, GAME_WIDTH / 2, 64);
  }

  // Level 1 introductory objective hint (bottom-center)
  if (gameState.current === STATES.PLAYING && moonTide.level === 1) {
    const mappedCount = heatMap.records.length;
    let hint = "";
    if (mappedCount === 0) {
      hint = "AIM: [J/L] or Right-Click  •  TOGGLE: [E]  •  SWITCH NODE: [Q]";
    } else if (mappedCount < HEAT_SOURCES.length) {
      hint = `GREAT! MOVE & AIM SENSORS TO MAP ${HEAT_SOURCES.length - mappedCount} MORE HEAT SOURCE(S)`;
    } else {
      hint = "COVE MAPPED! PRESS [2] FOR LEVEL 2 (MOON-TIDE EDDIES)";
    }
    ctx.fillStyle = "rgba(7, 13, 25, 0.72)";
    ctx.beginPath();
    ctx.roundRect(GAME_WIDTH / 2 - 210, GAME_HEIGHT - 36, 420, 22, 5);
    ctx.fill();
    ctx.fillStyle = mappedCount === HEAT_SOURCES.length ? "#34d399" : "#bae6fd";
    ctx.font = "11px monospace";
    ctx.textAlign = "center";
    ctx.fillText(hint, GAME_WIDTH / 2, GAME_HEIGHT - 21);
  }

  ctx.restore();
}

/**
 * Render the current frame to the canvas.
 */
function render() {
  renderEnvironment();
  renderMoonTide();
  renderHeatSources();
  renderBolometerRig();
  renderPlayer();
  renderInteractions();
  renderBatteriesHUD();
  renderHeatMap();
  renderGameplayHUD();

  // Center status prompt & interactive menu overlays (Phase 19)
  ctx.textAlign = "center";
  if (gameState.current === STATES.MENU) {
    ctx.save();
    ctx.fillStyle = "rgba(5, 9, 20, 0.62)";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 34px 'Segoe UI', sans-serif";
    ctx.fillText("G0931 HALCYON BOLOMETER", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 64);

    ctx.fillStyle = "#bae6fd";
    ctx.font = "14px monospace";
    ctx.fillText("Tidepool-Eddy Thermal Expedition", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 36);

    renderOverlayButtons();
    ctx.restore();
  } else if (gameState.current === STATES.PAUSED) {
    ctx.save();
    ctx.fillStyle = "rgba(5, 9, 20, 0.68)";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    ctx.fillStyle = "#f59e0b";
    ctx.font = "bold 30px 'Segoe UI', sans-serif";
    ctx.fillText("PAUSED", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 38);

    renderOverlayButtons();
    ctx.restore();
  } else if (gameState.current === STATES.VICTORY || gameState.current === STATES.GAMEOVER) {
    const isWin = gameState.current === STATES.VICTORY;
    ctx.save();
    ctx.fillStyle = "rgba(5, 9, 20, 0.78)";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    ctx.fillStyle = isWin ? "#34d399" : "#f87171";
    ctx.font = "bold 36px 'Segoe UI', sans-serif";
    ctx.fillText(isWin ? "VICTORY" : "GAME OVER", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 52);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "14px monospace";
    ctx.fillText(gameState.endReason, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20);

    ctx.fillStyle = "#bae6fd";
    ctx.font = "13px monospace";
    ctx.fillText(
      `SCORE: ${gameState.score}  |  TIME: ${gameState.elapsedTime.toFixed(1)}s  |  MAPPED: ${heatMap.records.length}/${HEAT_SOURCES.length}`,
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2 + 12
    );

    renderOverlayButtons();
    ctx.restore();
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

// Level 2 additional deep-chamber heat sources
const LEVEL2_EXTRA_SOURCES = [
  {
    id: "hs-6",
    name: "ABYSS VENT ζ",
    x: 245,
    y: 120,
    intensity: 0.94,
    detectionRadius: 24,
    state: "hidden",
    heatProgress: 0,
    pulsePhase: 1.3,
  },
  {
    id: "hs-7",
    name: "TIDAL RIFT η",
    x: 735,
    y: 485,
    intensity: 0.88,
    detectionRadius: 24,
    state: "hidden",
    heatProgress: 0,
    pulsePhase: 3.7,
  },
];

const BASE_HEAT_SOURCES = [...HEAT_SOURCES];

/**
 * Load a level cleanly (Level 1: Sheltered Cove Tidepool, Level 2: Moon-Tide Eddies).
 */
function loadLevel(levelNum) {
  moonTide.level = levelNum;
  moonTide.cycleTime = 0;
  moonTide.warningFlash = 0;

  // Reset player position
  player.x = 170;
  player.y = 280;
  player.vx = 0;
  player.vy = 0;
  player.isDashing = false;
  player.dashCooldown = 0;
  player.dashTrail.length = 0;

  // Reset bolometer rig & batteries based on level
  bolometerRig.carriedNode = null;
  bolometerRig.draggedNode = null;
  bolometerRig.selectedIndex = 0;

  bolometerRig.nodes[0].x = 155;
  bolometerRig.nodes[0].y = 332;
  bolometerRig.nodes[0].active = true;
  bolometerRig.nodes[0].angle = -0.35;

  bolometerRig.nodes[1].x = 350;
  bolometerRig.nodes[1].y = 457;
  bolometerRig.nodes[1].active = false;
  bolometerRig.nodes[1].angle = -0.65;

  // Level 2 adds a 3rd node (NODE C) and 3rd battery (BAT C)
  if (levelNum === 2) {
    if (bolometerRig.nodes.length < 3) {
      bolometerRig.nodes.push({
        id: "C",
        label: "NODE C",
        x: 770,
        y: 392,
        radius: 14,
        active: false,
        resonating: false,
        energy: 0.2,
        pulsePhase: 2.1,
        angle: -2.4,
        beamLength: 320,
      });
    } else {
      bolometerRig.nodes[2].x = 770;
      bolometerRig.nodes[2].y = 392;
      bolometerRig.nodes[2].active = false;
      bolometerRig.nodes[2].angle = -2.4;
    }

    if (batteries.length < 3) {
      batteries.push({
        id: "C",
        label: "BAT C",
        charge: 100,
        capacity: 100,
        drainRate: 8.5,
        rechargeRate: 10.5,
        warning: "NONE",
        isCharging: false,
      });
    }
  } else {
    if (bolometerRig.nodes.length > 2) bolometerRig.nodes.length = 2;
    if (batteries.length > 2) batteries.length = 2;
  }

  // Phase 16: Balanced battery rates & dash tuning per level
  for (const bat of batteries) {
    bat.charge = bat.capacity;
    bat.warning = "NONE";
    bat.isCharging = false;
    bat.drainRate = levelNum === 2 ? 7.0 : 5.0;
    bat.rechargeRate = levelNum === 2 ? 12.5 : 14.0;
  }

  for (const node of bolometerRig.nodes) {
    node.beamLength = levelNum === 2 ? 320 : 350;
  }

  player.dashDuration = levelNum === 2 ? 0.22 : 0.24;
  player.dashCooldownDuration = levelNum === 2 ? 1.05 : 0.95;
  player.dashEnergyCost = levelNum === 2 ? 16 : 15;

  // Balance Moon-Tide eddy patrol speeds for readable medium difficulty
  moonTide.eddies[0].vx = 58;
  moonTide.eddies[1].vx = -68;
  moonTide.eddies[2].vx = 78;

  // Configure heat sources per level
  HEAT_SOURCES.length = 0;
  HEAT_SOURCES.push(...BASE_HEAT_SOURCES);
  if (levelNum === 2) {
    HEAT_SOURCES.push(...LEVEL2_EXTRA_SOURCES);
  }

  for (const source of HEAT_SOURCES) {
    source.state = "hidden";
    source.heatProgress = 0;
    source.signalStrength = 0;
  }
  heatMap.records.length = 0;
  heatMap.toastTimer = 0;
  DETECTION_FLASHES.length = 0;

  if (levelNum === 1) {
    HEAT_SOURCES[0].detectionRadius = 38;
    HEAT_SOURCES[1].detectionRadius = 36;
    HEAT_SOURCES[2].detectionRadius = 38;
    HEAT_SOURCES[3].detectionRadius = 34;
    HEAT_SOURCES[4].detectionRadius = 36;
    heatMap.toastMessage = "LEVEL 1: SHELTERED COVE — AIM SENSORS TO MAP HEAT";
    heatMap.toastTimer = 3.2;
  } else {
    HEAT_SOURCES[0].detectionRadius = 30;
    HEAT_SOURCES[1].detectionRadius = 28;
    HEAT_SOURCES[2].detectionRadius = 30;
    HEAT_SOURCES[3].detectionRadius = 28;
    HEAT_SOURCES[4].detectionRadius = 30;
    heatMap.toastMessage = "LEVEL 2: 3 NODES • 7 HEAT SOURCES • MOON-TIDE EDDIES";
    heatMap.toastTimer = 3.5;
  }
  soundFX.playLevelStart();
}

// ==========================================
// PHASE 17: PROCEDURAL FANTASY AUDIO SYSTEM
// ==========================================

const soundFX = {
  ctx: null,
  muted: false,
  lastWarningTime: 0,

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  playTone(freq, duration = 0.18, type = "sine", volume = 0.08, delay = 0) {
    const audio = this.ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  playToggle(active) {
    this.playTone(active ? 523.25 : 329.63, 0.16, "triangle", 0.07);
    if (active) this.playTone(659.25, 0.2, "sine", 0.05, 0.05);
  },

  playDash() {
    this.playTone(220, 0.18, "sawtooth", 0.04);
    this.playTone(440, 0.14, "sine", 0.05, 0.03);
  },

  playDiscovered() {
    this.playTone(523.25, 0.28, "sine", 0.07, 0);
    this.playTone(659.25, 0.3, "sine", 0.07, 0.08);
    this.playTone(783.99, 0.42, "triangle", 0.08, 0.16);
  },

  playBatteryWarning() {
    const now = performance.now();
    if (now - this.lastWarningTime < 2200) return;
    this.lastWarningTime = now;
    this.playTone(196, 0.14, "square", 0.03, 0);
    this.playTone(146.83, 0.18, "square", 0.03, 0.16);
  },

  playLevelStart() {
    this.playTone(392, 0.24, "sine", 0.05, 0);
    this.playTone(493.88, 0.28, "sine", 0.05, 0.09);
    this.playTone(587.33, 0.36, "triangle", 0.06, 0.18);
  },
};

// ==========================================
// PHASE 19: MAIN MENU & GAME FLOW BUTTONS
// ==========================================

let activeOverlayButtons = [];

/**
 * Compute clickable UI buttons based on current game state.
 */
function getOverlayButtons() {
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;

  if (gameState.current === STATES.MENU) {
    return [
      { label: "START GAME", x: cx - 110, y: cy - 8, w: 220, h: 40, action: () => startLevel(1), accent: "#38bdf8" },
      { label: "LEVEL 1: COVE", x: cx - 145, y: cy + 48, w: 138, h: 32, action: () => startLevel(1), accent: "#34d399" },
      { label: "LEVEL 2: EDDIES", x: cx + 7, y: cy + 48, w: 138, h: 32, action: () => startLevel(2), accent: "#a78bfa" },
    ];
  }

  if (gameState.current === STATES.PAUSED) {
    return [
      { label: "RESUME", x: cx - 95, y: cy - 12, w: 190, h: 34, action: () => { gameState.current = STATES.PLAYING; }, accent: "#34d399" },
      { label: "RESTART LEVEL", x: cx - 95, y: cy + 32, w: 190, h: 34, action: () => startLevel(moonTide.level), accent: "#38bdf8" },
      { label: "EXIT TO MENU", x: cx - 95, y: cy + 76, w: 190, h: 34, action: () => { gameState.current = STATES.MENU; }, accent: "#f87171" },
    ];
  }

  if (gameState.current === STATES.VICTORY || gameState.current === STATES.GAMEOVER) {
    const isWin = gameState.current === STATES.VICTORY;
    const buttons = [];
    let y = cy + 46;
    if (isWin && moonTide.level === 1) {
      buttons.push({ label: "NEXT LEVEL (LVL 2)", x: cx - 110, y, w: 220, h: 34, action: () => startLevel(2), accent: "#34d399" });
      y += 42;
    }
    buttons.push({ label: "RESTART LEVEL", x: cx - 110, y, w: 220, h: 34, action: () => startLevel(moonTide.level), accent: "#38bdf8" });
    y += 42;
    buttons.push({ label: "EXIT TO MENU", x: cx - 110, y, w: 220, h: 34, action: () => { gameState.current = STATES.MENU; }, accent: "#f87171" });
    return buttons;
  }

  return [];
}

/**
 * Start or restart a level cleanly into PLAYING state.
 */
function startLevel(levelNum) {
  gameState.current = STATES.PLAYING;
  gameState.elapsedTime = 0;
  gameState.score = 0;
  gameState.eddyExposure = 0;
  gameState.endReason = "";
  loadLevel(levelNum);
}

/**
 * Render clickable overlay buttons with hover feedback.
 */
function renderOverlayButtons() {
  activeOverlayButtons = getOverlayButtons();
  for (const btn of activeOverlayButtons) {
    const hovered =
      mouse.x >= btn.x &&
      mouse.x <= btn.x + btn.w &&
      mouse.y >= btn.y &&
      mouse.y <= btn.y + btn.h;

    ctx.save();
    ctx.fillStyle = hovered ? `${btn.accent}33` : "rgba(15, 23, 42, 0.88)";
    ctx.strokeStyle = hovered ? btn.accent : `${btn.accent}88`;
    ctx.lineWidth = hovered ? 2 : 1.3;
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hovered ? "#ffffff" : "#e2e8f0";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 4);
    ctx.restore();
  }
}

/**
 * Bootstrap the game.
 */
function init() {
  initInputs();
  loadLevel(1);
  requestAnimationFrame(gameLoop);
}

init();
