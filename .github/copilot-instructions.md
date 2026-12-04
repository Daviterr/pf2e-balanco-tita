# Regras do Projeto: Módulo Foundry VTT (PF2e)

- **Alvo:** Foundry VTT v12+ e sistema `pf2e` (v6+).
- **Repositório:** `https://github.com/Daviterr/pf2e-balanco-tita`
- **Idioma:** Código e comentários em inglês ou português claro; mensagens de interface/chat em Português do Brasil (pt-BR).
- **Arquitetura:** Use ES Modules (`"esmodules": ["scripts/main.js"]` no `module.json`). Não use bibliotecas externas ou bundlers para manter a instalação limpa via GitHub.
- **Execução no Cliente:** Sempre proteja ações que modificam documentos (como mover tokens) com `if (!game.user.isGM) return;` dentro dos hooks (`createChatMessage`), evitando execução duplicada quando múltiplos clientes estão conectados.
- **Matemática de Grid (PF2e):**
  - Leia `canvas.scene.grid.size` (pixels por quadrado) e `canvas.scene.grid.distance` (geralmente `5` ft).
  - Para converter pés (feet) em pixels: `const pixels = (feet / canvas.scene.grid.distance) * canvas.scene.grid.size`.
  - Calcule a direção do empurrão usando o vetor normalizado entre `attackerToken.center` e `targetToken.center`.
  - Aplique o deslocamento relativo à posição superior esquerda do token alvo (`targetToken.document.x + deltaX`, `targetToken.document.y + deltaY`) e alinhe ao grid usando `canvas.grid.getSnappedPoint({ x, y }, { mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER })` para funcionar tanto em criaturas Médias (1x1) quanto Grandes (2x2+).
  - Verifique colisão com paredes usando `CONFIG.Canvas.polygonBackends.move.testCollision` antes de atualizar a posição do token.