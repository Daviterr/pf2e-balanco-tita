const PUSH_DISTANCE_FEET = 10;

function normalizeText(value) {
  if (typeof value !== "string") return "";

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function matchesBalancoTita(text) {
  const norm = normalizeText(text);
  // Aceita "Balanço Titã", "Balanço do Titã", "Balanço Titânico", "balanco-tita", etc.
  return norm.includes("balanco") && norm.includes("tita");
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

    if (
      snapped.x < 0 ||
      snapped.y < 0 ||
      snapped.x + targetWidthPx > scene.width ||
      snapped.y + targetHeightPx > scene.height
    ) {
      break;
    }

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

function resolveTargetToken(message, context) {
  // 1. Alvo direto na mensagem
  if (message.target?.token?.object) return message.target.token.object;

  // 2. Alvo salvo nas flags de contexto do PF2e (UUID)
  const targetUuid = context?.target?.token;
  if (targetUuid && typeof fromUuidSync === "function") {
    const tokenDoc = fromUuidSync(targetUuid);
    if (tokenDoc?.object) return tokenDoc.object;
  }

  // 3. Fallback: alvo selecionado atualmente no mapa
  return Array.from(game.user.targets)[0] ?? null;
}

Hooks.on("createChatMessage", (message) => {
  if (!game.user.isGM) return;

  const pf2eFlags = message.flags?.pf2e;
  const context = pf2eFlags?.context;
  if (context?.type !== "attack-roll") return;

  // Busca o nome do item de origem se houver UUID
  let originName = "";
  const originUuid = pf2eFlags?.origin?.uuid;
  if (originUuid && typeof fromUuidSync === "function") {
    originName = fromUuidSync(originUuid)?.name ?? "";
  }

  // Junta todas as fontes possíveis onde o nome ou slug pode aparecer
  const rollOptions = Array.isArray(context.options) ? context.options : [];
  const textSources = [
    message.item?.name,
    originName,
    context.title,
    message.flavor,
    ...rollOptions
  ];

  const isBalancoTita = textSources.some(matchesBalancoTita);

  // Log de diagnóstico no console (F12) para você acompanhar
  console.log("[PF2e Balanço Titã] Ataque detectado:", {
    item: message.item?.name,
    originName,
    title: context.title,
    outcome: context.outcome,
    isBalancoTita
  });

  if (!isBalancoTita) return;
  if (!["success", "criticalSuccess"].includes(context.outcome)) return;

  const attackerToken = message.token?.object;
  const targetToken = resolveTargetToken(message, context);

  if (!attackerToken || !targetToken) {
    console.warn("[PF2e Balanço Titã] Atacante ou alvo não encontrado no mapa.", {
      attackerToken,
      targetToken
    });
    return;
  }

  void pushTarget(attackerToken, targetToken);
});