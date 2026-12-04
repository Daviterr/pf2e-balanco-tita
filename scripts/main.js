const ITEM_NAME = "balanco tita";
const PUSH_DISTANCE_FEET = 10;

function normalizeName(value) {
  if (typeof value !== "string") return "";

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function getSnappedTopLeft(x, y) {
  return canvas.grid.getSnappedPoint(
    { x, y },
    { mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER }
  );
}

function isCollision(originCenter, destinationCenter) {
  const collisionBackend = CONFIG.Canvas.polygonBackends.move;

  return collisionBackend.testCollision(originCenter, destinationCenter, {
    type: "move",
    mode: "any"
  });
}

async function pushTarget(attackerToken, targetToken) {
  const scene = canvas.scene;
  if (!scene) return;

  const gridSize = scene.grid.size;
  const gridDistance = scene.grid.distance || 5;
  const steps = Math.max(1, Math.round(PUSH_DISTANCE_FEET / gridDistance));

  const targetWidthPx = (targetToken.document.width ?? 1) * gridSize;
  const targetHeightPx = (targetToken.document.height ?? 1) * gridSize;

  const dx = targetToken.center.x - attackerToken.center.x;
  const dy = targetToken.center.y - attackerToken.center.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return;

  // Converte a direção para passos discretos de grid (-1, 0 ou 1 em X e Y)
  const angle = Math.atan2(dy, dx);
  const stepDirX = Math.round(Math.cos(angle));
  const stepDirY = Math.round(Math.sin(angle));

  if (stepDirX === 0 && stepDirY === 0) return;

  let currentX = targetToken.document.x;
  let currentY = targetToken.document.y;

  for (let i = 0; i < steps; i++) {
    const proposedX = currentX + stepDirX * gridSize;
    const proposedY = currentY + stepDirY * gridSize;
    const snapped = getSnappedTopLeft(proposedX, proposedY);

    // Impede sair das bordas da cena
    if (
      snapped.x < 0 ||
      snapped.y < 0 ||
      snapped.x + targetWidthPx > scene.width ||
      snapped.y + targetHeightPx > scene.height
    ) {
      break;
    }

    // Testa colisão usando o centro real do token (inclusive criaturas 2x2+)
    const currentCenter = {
      x: currentX + targetWidthPx / 2,
      y: currentY + targetHeightPx / 2
    };
    const nextCenter = {
      x: snapped.x + targetWidthPx / 2,
      y: snapped.y + targetHeightPx / 2
    };

    if (isCollision(currentCenter, nextCenter)) {
      break;
    }

    currentX = snapped.x;
    currentY = snapped.y;
  }

  if (currentX !== targetToken.document.x || currentY !== targetToken.document.y) {
    await targetToken.document.update({ x: currentX, y: currentY });
  }
}

Hooks.on("createChatMessage", (message) => {
  if (!game.user.isGM) return;

  const context = message.flags?.pf2e?.context;
  if (context?.type !== "attack-roll") return;
  if (!["success", "criticalSuccess"].includes(context.outcome)) return;

  // Verifica o nome no item, no título do contexto ou no texto da mensagem
  const candidates = [
    message.item?.name,
    context.title,
    message.flavor
  ].map(normalizeName);

  if (!candidates.some((text) => text.includes(ITEM_NAME))) return;

  const attackerToken = message.token?.object;
  const targetToken =
    message.target?.token?.object ?? Array.from(game.user.targets)[0];

  if (!attackerToken || !targetToken) return;

  void pushTarget(attackerToken, targetToken);
});