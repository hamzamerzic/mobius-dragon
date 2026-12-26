# Möbius dragon

A small, dark, friendly dragon that lives in the Möbius logo. It comes out while you write a new chat, reacts to what you type, naps when you stop and flies off when you send.

- `index.jsx`: the app page, or the dragon over a new chat (`contributes.components`, place `new-chat`).
- `Dragon.jsx`: the canvas and the scene it is told about.
- `dragon/`: the dragon itself. `dragonMind.js` decides, `dragonStage.js` moves, `dragonArt.js` and `dragonHead.js` paint.
  `dragonStage.js` also says how the logo is knocked about (`onLogo`); Möbius turns its own logo by it.
- `tests/`: run with `node --test tests/dragon.test.mjs`.
