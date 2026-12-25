        import { renderer } from './init.js';
        // pickTarget: optional userData object. When given, the label stays raycastable and
        // tagged with it (e.g. a shaft's { name }) so the label text is as clickable as the
        // shaft itself; every other label keeps the default no-op raycast (decorative-only —
        // no natural inspector target, and it's not a zoom-target/rotation-centre candidate).
        // Proper title case: every word capitalised except short joining words (not first / last).
        // Canvas labels need it in text (titleCase); the caption headline does it in CSS
        // (text-transform: capitalize) with the joining words wrapped to opt out (titleCaseHTML).
        const TC_MINOR = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'nor', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'as', 'via', 'into', 'over', 'de', 'du', 'des', 'la', 'le', 'les', 'von', 'der']);
        function titleCase(str) {
            const w = String(str).split(' ');
            return w.map((t, i) => (i > 0 && i < w.length - 1 && TC_MINOR.has(t.toLowerCase())) ? t.toLowerCase()
                : t.charAt(0).toUpperCase() + t.slice(1)).join(' ');
        }
        function titleCaseHTML(str) {
            const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            const w = String(str).split(' ');
            return w.map((t, i) => (i > 0 && i < w.length - 1 && TC_MINOR.has(t.toLowerCase())) ? `<span class="tc-minor">${esc(t.toLowerCase())}</span>` : esc(t)).join(' ');
        }
        // A label's canvas texture belongs to that one label. Mark it, so that disposing the label's
        // material (every model rebuild) frees the texture too. Shared textures are never marked.
        function ownTexture(tex) { tex.userData.owned = true; return tex; }
        function disposeMaterial(m) {
            if (!m) return;
            if (m.map && m.map.userData.owned) m.map.dispose();
            m.dispose();
        }
        function createTextSprite(text, colorStr = '#111', size = 24, pickTarget = null, opt = null) {
            if (opt && opt.crisp) return createCrispTextSprite(text, colorStr, size, pickTarget, opt);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const lines = String(text).split('\n');   // supports multi-line labels
            const font = `600 ${size}px -apple-system, sans-serif`;
            // Size the canvas to the text so long labels aren't clipped (min 320 keeps
            // short labels identical to before). Sprite scale (set by callers) is unchanged.
            ctx.font = font;
            const lineH = Math.round(size * 1.35);
            canvas.width = Math.max(320, Math.ceil(Math.max(...lines.map(l => ctx.measureText(l).width))) + 28);
            canvas.height = Math.max(72, lineH * lines.length + 16);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.font = font;   // re-apply: resizing the canvas resets the context
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const cx = canvas.width / 2, cy = canvas.height / 2;
            // A glyph-hugging light stroke gives contrast on dark terrain WITHOUT the
            // rectangular halo that shadowBlur baked into the transparent canvas (that
            // faint box was the label "glitch" seen over the strata).
            ctx.lineJoin = 'round';
            ctx.lineWidth = 5;
            ctx.strokeStyle = 'rgba(245,240,234,0.92)';
            ctx.fillStyle = colorStr;
            const totalH = lineH * lines.length;
            lines.forEach((ln, i) => {
                const y = cy - totalH / 2 + lineH * (i + 0.5);
                ctx.strokeText(ln, cx, y);
                ctx.fillText(ln, cx, y);
            });
            const tex = new THREE.CanvasTexture(canvas);
            ownTexture(tex);
            // NPOT canvas (320×72): force no-mipmap linear sampling so WebGL doesn't
            // resize-to-power-of-two, which was smearing a horizontal streak across labels.
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = false;
            // depthWrite stays off (a label must never occlude anything behind it) and the
            // high renderOrder still draws labels after the terrain fill in the same pass, so
            // two labels — or a label and the fill — never flicker sorting against each other
            // the way disabling depthTest entirely once papered over. depthTest itself stays
            // ON: the terrain fill writes real depth (fillMat.depthWrite = true, "always
            // occludes the subsurface"), so with it a label on the far/underside of a hill from
            // the camera is correctly hidden instead of drawing through the terrain.
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
                map: tex, transparent: true, depthTest: true, depthWrite: false }));
            sprite.renderOrder = 30;
            if (pickTarget) sprite.userData = pickTarget;
            else sprite.raycast = () => {};   // no natural click target: not pickable (no zoom-target / rotation-centre either)
            sprite.scale.set(6, 1.35 * lines.length, 1);
            sprite.__textLabel = true;   // hidden in the far site view (updateFarView), except POI labels
            return sprite;
        }
        // Board look: a label canvas cut tight to the text and drawn at a high resolution
        // (× devicePixelRatio, mipmapped), so it stays sharp both close up and far away. Lighter
        // weight and a thin halo; '≈' drawn smaller. sprite.__aspect = width / height, so a caller
        // sets the scale from one height: sprite.scale.set(h * sprite.__aspect, h, 1).
        function createCrispTextSprite(text, colorStr, size, pickTarget, opt) {
            const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
            const lines = String(text).split('\n'), k = Math.min(4, Math.max(2, (window.devicePixelRatio || 1) * 2));
            const fs = Math.round(size * k), small = Math.round(fs * 0.85), w8 = opt.weight || 500;
            const fam = opt.family || '-apple-system, "Segoe UI", Roboto, sans-serif';
            const fBig = `${w8} ${fs}px ${fam}`, fSmall = `${w8} ${small}px ${fam}`;
            const parts = ln => ln.split(/(≈)/).filter(Boolean).map(t => ({ t, f: t === '≈' ? fSmall : fBig }));
            const widthOf = ln => parts(ln).reduce((a, q) => { ctx.font = q.f; return a + ctx.measureText(q.t).width; }, 0);
            const halo = (opt.halo != null ? opt.halo : 2.5) * k, pad = Math.ceil(halo + fs * 0.15), lineH = Math.round(fs * 1.22);
            canvas.width = Math.ceil(Math.max(...lines.map(widthOf))) + pad * 2;
            canvas.height = lineH * lines.length + pad * 2;
            ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = halo;
            ctx.strokeStyle = opt.haloColor || 'rgba(245,240,234,0.92)'; ctx.fillStyle = colorStr;
            lines.forEach((ln, i) => {
                const y = pad + lineH * (i + 0.5);
                let x = (canvas.width - widthOf(ln)) / 2;
                parts(ln).forEach(q => {
                    ctx.font = q.f;
                    if (halo > 0) ctx.strokeText(q.t, x, y);
                    ctx.fillText(q.t, x, y);
                    x += ctx.measureText(q.t).width;
                });
            });
            const tex = new THREE.CanvasTexture(canvas);
            ownTexture(tex);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.premultiplyAlpha = true;   // no dark fringes where the halo meets the transparent canvas
            tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
            if (renderer && renderer.capabilities) tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, premultipliedAlpha: true }));
            sprite.renderOrder = 30;
            if (pickTarget) sprite.userData = pickTarget; else sprite.raycast = () => {};
            sprite.__aspect = canvas.width / canvas.height;
            sprite.scale.set(sprite.__aspect, 1, 1);
            sprite.__textLabel = true;
            return sprite;
        }
        export { titleCase, titleCaseHTML, disposeMaterial, createTextSprite };
