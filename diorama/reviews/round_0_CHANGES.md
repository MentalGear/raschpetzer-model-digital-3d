# Round 0 — baseline real-time version

Renderer: three.js r187 (the same build as the app), `diorama/index.html` and `diorama-rt.js`. Captured headless in Playwright Chromium (SwiftShader) at deviceScaleFactor 2, then downsampled to 1600×1000.

- **Geometry:** `p5_diorama.glb` from the Cycles build, iteration 2:
  - figures with the earlier, chunkier proportions;
  - materials flattened to base colour and roughness;
  - no grass or particle scatter;
  - merged at load time into 45 draw calls, 423 k triangles.
- **Engine looks:**
  - `paintify()` paint-variation patch;
  - section shader that rebuilds the info-board strata from world Y (same depth compression as Cycles: top 2.5 m and bottom zone true scale, middle 30.5 m ×1/5);
  - warm key light with a PCF 4096² shadow map, hemisphere fill and lamp point light;
  - thin-lens depth of field (96-tap gather) calibrated to the Cycles cameras;
  - saturation lift and vignette;
  - ACES tone mapping.
- **Not yet in the engine:**
  - ambient occlusion;
  - grain;
  - textured materials (wood grain, rope, chips);
  - grass;
  - slender figures;
  - branchy trees;
  - plaster relief.
- **Quality target:** the Cycles stills (`../../render_*.png`).
