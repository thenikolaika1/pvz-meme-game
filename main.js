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

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// --- Демо game loop ---
// Пока просто рисуем "газон" и пару заглушек: растение и зомби,
// чтобы визуально убедиться, что canvas и requestAnimationFrame работают.
let demoTime = 0;

function draw(timestamp) {
  demoTime = timestamp / 1000;

  const width = window.innerWidth;
  const height = window.innerHeight;

  // Фон-"газон"
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, width, height);

  const laneHeight = height / 5;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2ecc40' : '#27ae38';
    ctx.fillRect(0, i * laneHeight, width, laneHeight);
  }

  // Демо-"растение" (жёлтый квадрат с лёгкой пульсацией)
  const plantSize = 60 + Math.sin(demoTime * 3) * 6;
  const plantX = width * 0.15;
  const plantY = laneHeight * 2 + laneHeight / 2;
  ctx.fillStyle = '#ffe600';
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 4;
  ctx.fillRect(plantX - plantSize / 2, plantY - plantSize / 2, plantSize, plantSize);
  ctx.strokeRect(plantX - plantSize / 2, plantY - plantSize / 2, plantSize, plantSize);

  // Демо-"зомби" (розовый квадрат, ползущий слева направо)
  const zombieSize = 50;
  const zombieX = ((demoTime * 40) % (width + zombieSize)) - zombieSize;
  const zombieY = laneHeight * 2 + laneHeight / 2;
  ctx.fillStyle = '#ff2e63';
  ctx.fillRect(zombieX - zombieSize / 2, zombieY - zombieSize / 2, zombieSize, zombieSize);
  ctx.strokeRect(zombieX - zombieSize / 2, zombieY - zombieSize / 2, zombieSize, zombieSize);

  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);

// --- Главное меню ---
const mainMenu = document.getElementById('main-menu');
const playButton = document.getElementById('play-button');

playButton.addEventListener('click', () => {
  mainMenu.classList.add('hidden');
  // TODO: здесь будет запуск реальной игровой логики.
});
