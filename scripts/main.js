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

function isCollision(origin, destination) {
  const collisionBackend = CONFIG.Canvas.polygonBackends.move;

  return collisionBackend.testCollision(origin, destination, {
    type: "move",
    mode: "any"
  });
}

async function pushTarget(attackerToken, targetToken) {
  const scene = canvas.scene;
  if (!scene) return;

  const gridSize = scene.grid.size;
  const gridDistance = scene.grid.distance;
  const totalPixels = (PUSH_DISTANCE_FEET / gridDistance) * gridSize;
  const targetWidth = targetToken.document.width ?? 1;
  const targetHeight = targetToken.document.height ?? 1;

  const dx = targetToken.center.x - attackerToken.center.x;
  const dy = targetToken.center.y - attackerToken.center.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return;

  const directionX = dx / length;
  const directionY = dy / length;

  let currentX = targetToken.document.x;
  let currentY = targetToken.document.y;
  let movedPixels = 0;

  while (movedPixels < totalPixels) {
    const stepPixels = Math.min(gridSize, totalPixels - movedPixels);
    const proposedX = currentX + directionX * stepPixels;
    const proposedY = currentY + directionY * stepPixels;
    const snapped = getSnappedTopLeft(proposedX, proposedY);

    if (
      snapped.x < 0 ||
      snapped.y < 0 ||
      snapped.x + targetWidth * gridSize > scene.width ||
      snapped.y + targetHeight * gridSize > scene.height
    ) {
      break;
    }

    if (isCollision(
      { x: currentX, y: currentY },
      { x: snapped.x, y: snapped.y }
    )) {
      break;
    }

    currentX = snapped.x;
    currentY = snapped.y;
    movedPixels += stepPixels;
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

  const itemName = normalizeName(message.item?.name);
  if (!itemName.includes(ITEM_NAME)) return;

  const attackerToken = message.token?.object;
  const targetToken = message.target?.token?.object;
  if (!attackerToken || !targetToken) return;

  void pushTarget(attackerToken, targetToken);
});
