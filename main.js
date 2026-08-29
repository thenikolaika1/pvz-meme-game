// PvZ Meme — точка входа.

// --- Регистрация service worker ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      console.error('Не удалось зарегистрировать service worker:', error);
    });
  });
}

// --- Инициализация canvas ---
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// --- Растения (оригинальные, мемные) ---
const PLANTS = [
  { id: 'sunbro', emoji: '🌻', name: 'Солнечный Бро', cost: 50 },
  { id: 'mushroom', emoji: '🍄', name: 'Грибной Дед', cost: 75 },
  { id: 'cactus', emoji: '🌵', name: 'Кактус Крепыш', cost: 100 },
  { id: 'pepper', emoji: '🌶️', name: 'Перчик Огонь', cost: 125 },
  { id: 'broccoli', emoji: '🥦', name: 'Брокколи Танк', cost: 150 },
];

const LAWN_ROWS = 5;
const LAWN_COLS = 9;

// --- Состояние игры ---
const state = {
  sun: 200,
  selectedCardIndex: null,
  grid: Array.from({ length: LAWN_ROWS }, () => Array(LAWN_COLS).fill(null)),
  pointer: { x: 0, y: 0, active: false },
  hoveredCell: null,
  gameStarted: false,
};

// Анимируемый прогресс подсветки каждой карточки (0 — не выбрана, 1 — выбрана).
const cardAnim = PLANTS.map(() => 0);

// --- Раскладка игрового поля (пересчитывается при ресайзе) ---
let layout = null;

function computeLayout() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  const panelHeight = Math.max(76, Math.min(120, height * 0.14));
  const houseWidth = width * 0.135;
  const roadWidth = Math.min(100, Math.max(48, width * 0.055));
  const lawnX = houseWidth;
  const lawnWidth = Math.max(0, width - houseWidth - roadWidth);
  const areaHeight = height - panelHeight;
  const cellW = lawnWidth / LAWN_COLS;
  const cellH = areaHeight / LAWN_ROWS;

  const padding = 10;
  const cardSize = panelHeight - padding * 2;
  const sunBadge = { x: padding, y: padding, width: cardSize * 1.3, height: cardSize };
  const cardGap = Math.max(8, cardSize * 0.12);
  const cardRects = PLANTS.map((plant, i) => ({
    x: sunBadge.x + sunBadge.width + cardGap + i * (cardSize + cardGap),
    y: padding,
    width: cardSize,
    height: cardSize,
    plant,
  }));

  layout = {
    width,
    height,
    panelHeight,
    house: { x: 0, y: panelHeight, width: houseWidth, height: areaHeight },
    lawn: { x: lawnX, y: panelHeight, width: lawnWidth, height: areaHeight, cellW, cellH },
    road: { x: lawnX + lawnWidth, y: panelHeight, width: roadWidth, height: areaHeight },
    sunBadge,
    cardRects,
  };
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  computeLayout();
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// --- Вспомогательные функции рисования ---

function roundRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

// Детерминированный псевдослучайный шум по seed — чтобы травинки не "прыгали" между кадрами.
function seededRandom(seed) {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// --- Отрисовка лужайки (сетка 5×9 + emoji-трава) ---
function drawLawn(lawn) {
  for (let r = 0; r < LAWN_ROWS; r++) {
    for (let c = 0; c < LAWN_COLS; c++) {
      const x = lawn.x + c * lawn.cellW;
      const y = lawn.y + r * lawn.cellH;

      ctx.fillStyle = (r + c) % 2 === 0 ? '#2ecc40' : '#27ae38';
      ctx.fillRect(x, y, lawn.cellW, lawn.cellH);

      // Emoji-текстура травы, зафиксированная по seed от координат клетки.
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.font = `${lawn.cellH * 0.26}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const seed = r * 97 + c * 13;
      for (let b = 0; b < 3; b++) {
        const bx = x + seededRandom(seed + b * 31) * lawn.cellW;
        const by = y + seededRandom(seed + b * 31 + 7) * lawn.cellH;
        ctx.fillText('🌱', bx, by);
      }
      ctx.restore();

      ctx.strokeStyle = 'rgba(26, 26, 46, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, lawn.cellW, lawn.cellH);

      const isEmpty = !state.grid[r][c];
      const isHovered = state.hoveredCell && state.hoveredCell.row === r && state.hoveredCell.col === c;
      if (state.selectedCardIndex !== null && isHovered && isEmpty) {
        ctx.strokeStyle = '#c6ff3d';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 2, y + 2, lawn.cellW - 4, lawn.cellH - 4);
      }
    }
  }
}

// --- Отрисовка растений, посаженных на лужайке ---
function drawPlantedCells(lawn, timestamp) {
  const growDuration = 350;
  for (let r = 0; r < LAWN_ROWS; r++) {
    for (let c = 0; c < LAWN_COLS; c++) {
      const cell = state.grid[r][c];
      if (!cell) continue;

      const plant = PLANTS.find((p) => p.id === cell.plantId);
      const elapsed = timestamp - cell.plantedAt;
      const t = Math.min(1, elapsed / growDuration);
      const scale = Math.max(0, elapsed >= growDuration ? 1 : easeOutBack(t));

      const cx = lawn.x + c * lawn.cellW + lawn.cellW / 2;
      const cy = lawn.y + r * lawn.cellH + lawn.cellH / 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.font = `${Math.min(lawn.cellW, lawn.cellH) * 0.62}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(plant.emoji, 0, 0);
      ctx.restore();
    }
  }
}

// --- Отрисовка дороги справа с разметкой и статичными "зомби" ---
function drawRoad(road) {
  ctx.fillStyle = '#33323f';
  ctx.fillRect(road.x, road.y, road.width, road.height);

  const rowH = road.height / LAWN_ROWS;
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = Math.max(2, road.width * 0.05);
  ctx.setLineDash([road.width * 0.18, road.width * 0.14]);
  for (let r = 0; r < LAWN_ROWS; r++) {
    const midY = road.y + r * rowH + rowH / 2;
    ctx.beginPath();
    ctx.moveTo(road.x, midY);
    ctx.lineTo(road.x + road.width, midY);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Статичные заглушки противников — без логики/анимации, вне скоупа этой доработки.
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.font = `${rowH * 0.55}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [1, 3].forEach((r) => {
    ctx.fillText('🧟', road.x + road.width * 0.55, road.y + r * rowH + rowH / 2);
  });
  ctx.restore();
}

// --- Отрисовка дома слева (полностью оригинальная геометрия) ---
function drawHouse(house) {
  const { x: x0, y: y0, width: w, height: h } = house;

  ctx.fillStyle = '#151527';
  ctx.fillRect(x0, y0, w, h);

  const wallW = w * 0.72;
  const wallH = h * 0.34;
  const wallX = x0 + (w - wallW) / 2;
  const wallY = y0 + h * 0.5;

  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1a1a2e';

  // Стена
  ctx.fillStyle = '#f4e3c1';
  ctx.fillRect(wallX, wallY, wallW, wallH);
  ctx.strokeRect(wallX, wallY, wallW, wallH);

  // Крыша
  const roofOverhang = wallW * 0.12;
  const roofH = h * 0.16;
  ctx.beginPath();
  ctx.moveTo(wallX - roofOverhang, wallY);
  ctx.lineTo(wallX + wallW / 2, wallY - roofH);
  ctx.lineTo(wallX + wallW + roofOverhang, wallY);
  ctx.closePath();
  ctx.fillStyle = '#ff2e63';
  ctx.fill();
  ctx.stroke();

  // Дверь
  const doorW = wallW * 0.26;
  const doorH = wallH * 0.75;
  const doorX = wallX + wallW * 0.58;
  const doorY = wallY + wallH - doorH;
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(doorX, doorY, doorW, doorH);
  ctx.fillStyle = '#ffe600';
  ctx.beginPath();
  ctx.arc(doorX + doorW * 0.78, doorY + doorH * 0.55, doorW * 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Окно с крестовиной
  const winSize = wallW * 0.22;
  const winX = wallX + wallW * 0.16;
  const winY = wallY + wallH * 0.18;
  ctx.fillStyle = '#c6ff3d';
  ctx.fillRect(winX, winY, winSize, winSize);
  ctx.strokeRect(winX, winY, winSize, winSize);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(winX + winSize / 2, winY);
  ctx.lineTo(winX + winSize / 2, winY + winSize);
  ctx.moveTo(winX, winY + winSize / 2);
  ctx.lineTo(winX + winSize, winY + winSize / 2);
  ctx.stroke();

  drawSign(x0, y0, w, h);
  drawMailbox(x0, y0, w, h);
}

// Мемная табличка на покосившемся колышке.
function drawSign(x0, y0, w, h) {
  const centerX = x0 + w * 0.5;
  const centerY = y0 + h * 0.2;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(-0.08);

  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-4, 8, 8, h * 0.12);

  const plankW = w * 0.92;
  const plankH = h * 0.085;
  ctx.fillStyle = '#c98a4b';
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 3;
  ctx.fillRect(-plankW / 2, -plankH / 2, plankW, plankH);
  ctx.strokeRect(-plankW / 2, -plankH / 2, plankW, plankH);

  const text = 'БАЗА PLAYER';
  let fontSize = plankH * 0.55;
  ctx.font = `900 ${fontSize}px "Comic Sans MS", "Segoe UI", sans-serif`;
  const maxTextWidth = plankW * 0.86;
  const measured = ctx.measureText(text).width;
  if (measured > maxTextWidth) {
    fontSize *= maxTextWidth / measured;
    ctx.font = `900 ${fontSize}px "Comic Sans MS", "Segoe UI", sans-serif`;
  }
  ctx.fillStyle = '#fff7e0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);

  ctx.restore();
}

// Мятый почтовый ящик с криво наклеенными emoji-стикерами.
function drawMailbox(x0, y0, w, h) {
  const postX = x0 + w * 0.8;
  const postHeight = h * 0.14;
  const postBaseY = y0 + h * 0.92;
  const postTopY = postBaseY - postHeight;

  ctx.save();
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 3;
  ctx.fillStyle = '#5a5a6e';
  ctx.fillRect(postX - 3, postTopY, 6, postHeight);
  ctx.strokeRect(postX - 3, postTopY, 6, postHeight);

  ctx.translate(postX, postTopY);
  ctx.rotate(-0.08);

  const boxW = w * 0.24;
  const boxH = h * 0.075;
  ctx.fillStyle = '#8f97a3';
  ctx.beginPath();
  ctx.moveTo(-boxW * 0.1, 0);
  ctx.lineTo(boxW * 0.9, 0);
  ctx.quadraticCurveTo(boxW * 0.95, -boxH, boxW * 0.6, -boxH);
  ctx.lineTo(-boxW * 0.05, -boxH * 0.92);
  ctx.quadraticCurveTo(-boxW * 0.15, -boxH * 0.4, -boxW * 0.1, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Флажок
  ctx.fillStyle = '#ff2e63';
  ctx.beginPath();
  ctx.moveTo(boxW * 0.9, -boxH * 0.85);
  ctx.lineTo(boxW * 0.9 + 10, -boxH * 0.65);
  ctx.lineTo(boxW * 0.9, -boxH * 0.45);
  ctx.closePath();
  ctx.fill();

  // Стикеры-мемы
  ctx.font = `${boxH * 0.85}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const stickers = [
    { emoji: '😂', dx: boxW * 0.05, dy: -boxH * 0.5, rot: -0.25 },
    { emoji: '🔥', dx: boxW * 0.35, dy: -boxH * 0.65, rot: 0.2 },
    { emoji: '💀', dx: boxW * 0.6, dy: -boxH * 0.4, rot: -0.15 },
  ];
  stickers.forEach((s) => {
    ctx.save();
    ctx.translate(s.dx, s.dy);
    ctx.rotate(s.rot);
    ctx.fillText(s.emoji, 0, 0);
    ctx.restore();
  });

  ctx.restore();
}

// --- Отрисовка панели карточек растений и счётчика солнца ---
function drawCardPanel() {
  const { panelHeight, width, sunBadge, cardRects } = layout;

  ctx.fillStyle = '#12121f';
  ctx.fillRect(0, 0, width, panelHeight);
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, panelHeight);
  ctx.lineTo(width, panelHeight);
  ctx.stroke();

  // Счётчик солнца
  roundRectPath(sunBadge.x, sunBadge.y, sunBadge.width, sunBadge.height, 12);
  ctx.fillStyle = '#2a2a1a';
  ctx.fill();
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffe600';
  ctx.font = `900 ${sunBadge.height * 0.42}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`☀️ ${state.sun}`, sunBadge.x + sunBadge.width / 2, sunBadge.y + sunBadge.height / 2 + 1);

  // Карточки растений
  cardRects.forEach((card, i) => {
    const anim = cardAnim[i];
    const scale = 1 + 0.08 * anim;
    const lift = -6 * anim;
    const cx = card.x + card.width / 2;
    const cy = card.y + card.height / 2 + lift;
    const half = card.width / 2;
    const affordable = state.sun >= card.plant.cost;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    if (anim > 0.02) {
      ctx.shadowColor = '#c6ff3d';
      ctx.shadowBlur = 18 * anim;
    }

    roundRectPath(-half, -half, card.width, card.height, 10);
    ctx.fillStyle = affordable ? '#1f2b1a' : '#241a1a';
    ctx.fill();
    ctx.lineWidth = anim > 0.02 ? 3 + anim : 2;
    ctx.strokeStyle = anim > 0.02 ? '#c6ff3d' : 'rgba(255, 255, 255, 0.25)';
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    ctx.font = `${card.width * 0.42}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.plant.emoji, 0, -card.height * 0.12);

    ctx.fillStyle = affordable ? '#ffe600' : '#ff6b6b';
    ctx.font = `700 ${card.width * 0.2}px sans-serif`;
    ctx.fillText(`☀️${card.plant.cost}`, 0, card.height * 0.32);

    ctx.restore();
  });
}

// --- Полупрозрачный "призрак" растения под курсором ---
function drawGhost() {
  if (state.selectedCardIndex === null || !state.pointer.active) return;
  if (state.pointer.y < layout.panelHeight) return;

  const plant = PLANTS[state.selectedCardIndex];
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.font = `${Math.min(layout.lawn.cellW, layout.lawn.cellH) * 0.62}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plant.emoji, state.pointer.x, state.pointer.y);
  ctx.restore();
}

// --- Игровой цикл ---
let lastTimestamp = 0;

function draw(timestamp) {
  const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0;
  lastTimestamp = timestamp;

  // Плавное сглаживание подсветки карточек к целевому значению (0/1).
  const smoothing = 1 - Math.exp(-10 * dt);
  PLANTS.forEach((_, i) => {
    const target = state.selectedCardIndex === i ? 1 : 0;
    cardAnim[i] += (target - cardAnim[i]) * smoothing;
  });

  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

  if (layout) {
    drawLawn(layout.lawn);
    drawHouse(layout.house);
    drawRoad(layout.road);
    drawPlantedCells(layout.lawn, timestamp);
    drawGhost();
    drawCardPanel();
  }

  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);

// --- Взаимодействие с полем: выбор карточки, наведение, посадка ---

function getPointerPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
}

function hitCard(pos) {
  return layout.cardRects.findIndex(
    (card) => pos.x >= card.x && pos.x <= card.x + card.width && pos.y >= card.y && pos.y <= card.y + card.height
  );
}

function hitLawnCell(pos) {
  const { lawn } = layout;
  if (pos.x < lawn.x || pos.x > lawn.x + lawn.width || pos.y < lawn.y || pos.y > lawn.y + lawn.height) {
    return null;
  }
  const col = Math.floor((pos.x - lawn.x) / lawn.cellW);
  const row = Math.floor((pos.y - lawn.y) / lawn.cellH);
  if (row < 0 || row >= LAWN_ROWS || col < 0 || col >= LAWN_COLS) return null;
  return { row, col };
}

canvas.addEventListener('pointermove', (evt) => {
  if (!state.gameStarted || !layout) return;

  const pos = getPointerPos(evt);
  state.pointer = { x: pos.x, y: pos.y, active: true };
  state.hoveredCell = hitLawnCell(pos);

  const overCard = hitCard(pos) !== -1;
  const overPlantableCell =
    state.selectedCardIndex !== null && state.hoveredCell && !state.grid[state.hoveredCell.row][state.hoveredCell.col];
  canvas.style.cursor = overCard || overPlantableCell ? 'pointer' : 'default';
});

canvas.addEventListener('pointerleave', () => {
  state.pointer.active = false;
  state.hoveredCell = null;
});

canvas.addEventListener('pointerdown', (evt) => {
  if (!state.gameStarted || !layout) return;

  const pos = getPointerPos(evt);

  const cardIndex = hitCard(pos);
  if (cardIndex !== -1) {
    state.selectedCardIndex = state.selectedCardIndex === cardIndex ? null : cardIndex;
    return;
  }

  const cell = hitLawnCell(pos);
  if (cell && state.selectedCardIndex !== null) {
    const plant = PLANTS[state.selectedCardIndex];
    const existing = state.grid[cell.row][cell.col];
    if (!existing && state.sun >= plant.cost) {
      state.grid[cell.row][cell.col] = { plantId: plant.id, plantedAt: performance.now() };
      state.sun -= plant.cost;
      state.selectedCardIndex = null;
    }
  }
});

// --- Главное меню ---
const mainMenu = document.getElementById('main-menu');
const playButton = document.getElementById('play-button');

playButton.addEventListener('click', () => {
  mainMenu.classList.add('hidden');
  state.gameStarted = true;
});
