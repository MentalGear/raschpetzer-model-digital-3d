        import { params } from './params.js';
        import { MODEL_CONFIG } from './data.js';
        import { initSelectionMarker, urlCam, pendingSelection, restoreSelectionFromURL } from './selection.js';
        import { loadPBRTextures } from './fades.js';
        import { loadInsetGeoData, loadContextGeoData, loadContextTextures, loadBaseTextures, loadOverlayTextures,
            loadGeoData } from './geodata.js';
        import { themeOverride, sceneBackgroundColor } from './theme-board.js';
        import { buildParametricModel } from './model.js';
        import { setupUI } from './ui.js';
        import { applyNavMode, setupTouchGestureExclusivity, updateZoomClamp, setupZoomToCursor, setupCameraReadout } from './camera.js';
        import { initInfoPanel, initLightbox, openLegendModal, initSourcesModal } from './panels.js';
        import { initTour, initAnnotations, initMeasure, initFlow } from './tools.js';
        import { attract, watchLoading, startAttract } from './attract.js';
        import { initAttract } from './attract-ui.js';
        import { onResize } from './main.js';
        let scene, camera, renderer, controls, modelGroup;   // created by init()
        let contourMaterial, crossSectionMaterial;
        function init() {
            const container = document.getElementById('canvas-container');

            const CAM = MODEL_CONFIG.camera || { fov: 13, position: [0, 20, 96], target: [2, 3, 0], near: 1, far: 1000 };
            scene = new THREE.Scene();
            scene.background = new THREE.Color(sceneBackgroundColor());
            initSelectionMarker();
            const darkModeMQ = window.matchMedia('(prefers-color-scheme: dark)');
            darkModeMQ.addEventListener('change', () => {
                if (themeOverride !== 'auto') return;   // an explicit Theme choice wins over the OS
                scene.background = new THREE.Color(sceneBackgroundColor());
                buildParametricModel();   // re-tint the terrain fill (dark slate vs. light beige)
            });
            document.documentElement.dataset.theme = (themeOverride === 'auto') ? '' : themeOverride;

            camera = new THREE.PerspectiveCamera(CAM.fov, container.clientWidth / container.clientHeight, CAM.near, CAM.far);
            // Low, wide oblique angle matching the reference panorama (from data/render/model-config.json) —
            // unless the URL carries a shared camera position (?cam=..., see setCameraURL/
            // parseCameraFromURL above), which takes precedence so a shared link reproduces the
            // exact view it was copied from.
            const camPos = urlCam ? urlCam.position : CAM.position;
            camera.position.set(camPos[0], camPos[1], camPos[2]);

            renderer = new THREE.WebGLRenderer({ antialias: true });
            renderer.setSize(container.clientWidth, container.clientHeight);
            // At most 2 device pixels per CSS pixel: a 3× phone would shade 2.25 times as many pixels
            // for a difference hardly visible.
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // r128 output (see THREE_LEGACY_LIGHT)
            renderer.localClippingEnabled = true;   // for the "look inside" subsurface cutaway plane
            renderer.shadowMap.enabled = true;
            renderer.sortObjects = true;
            container.appendChild(renderer.domElement);
            loadPBRTextures();   // preload realistic-stone maps (used only when params.pbr)

            controls = new THREE.OrbitControls(camera, renderer.domElement);
            controls.enableDamping = true;
            controls.dampingFactor = 0.05;
            controls.screenSpacePanning = true;     // pan in the screen plane (map-like)
            const camTarget = urlCam ? urlCam.target : CAM.target;
            controls.target.set(camTarget[0], camTarget[1], camTarget[2]);
            // Zoom-distance clamps: don't let the user dolly through the terrain or drift so
            // far out the model becomes a speck. Scaled by `surround` (item 2 makes the block
            // physically larger at surround=2, so the far clamp grows with it).
            controls.minDistance = 25;
            controls.maxDistance = 400;
            applyNavMode();                          // sets buttons/touches/speeds/tilt for Normal vs Power
            updateZoomClamp();
            controls.update();
            setupZoomToCursor();
            setupCameraReadout();
            setupTouchGestureExclusivity();

            // Lighting — bright, daylight feel to match the reference
            scene.add(new THREE.AmbientLight(0xffffff, 0.6 * THREE_LEGACY_LIGHT));

            const sun = new THREE.DirectionalLight(0xfff8f0, 0.9 * THREE_LEGACY_LIGHT);
            sun.position.set(15, 50, 30);
            sun.castShadow = true;
            scene.add(sun);

            const fill = new THREE.DirectionalLight(0xd0e8ff, 0.35 * THREE_LEGACY_LIGHT);
            fill.position.set(-30, 20, -20);
            scene.add(fill);

            // Terrain contour shader — light beige base, brown lines
            contourMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    lineColor:      { value: new THREE.Color(0x7a4a28) },
                    baseColor:      { value: new THREE.Color(0xede3d4) },
                    contourSpacing: { value: params.contourSpacing }
                },
                vertexShader: `
                    varying vec3 vWorldPos;
                    void main() {
                        vec4 wp = modelMatrix * vec4(position, 1.0);
                        vWorldPos = wp.xyz;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }`,
                fragmentShader: `
                    varying vec3 vWorldPos;
                    uniform vec3 lineColor;
                    uniform vec3 baseColor;
                    uniform float contourSpacing;
                    void main() {
                        float y  = vWorldPos.y;
                        float dF = fwidth(y / contourSpacing);
                        float lp = abs(fract(y / contourSpacing - 0.5) - 0.5) / dF;
                        float ci = 1.0 - min(lp, 1.0);
                        gl_FragColor = vec4(mix(baseColor, lineColor, ci), 1.0);
                    }`,
                side: THREE.DoubleSide
            });

            // Cross-section shader — horizontal geological strata bands on cut faces
            crossSectionMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    lineColor:      { value: new THREE.Color(0x5a3a22) },
                    strataA:        { value: new THREE.Color(0xc9b99a) },
                    strataB:        { value: new THREE.Color(0xaa9278) },
                    strataC:        { value: new THREE.Color(0x8c7460) },
                    strataD:        { value: new THREE.Color(0x6e5848) },
                    contourSpacing: { value: params.contourSpacing }
                },
                vertexShader: `
                    varying vec3 vWorldPos;
                    void main() {
                        vec4 wp = modelMatrix * vec4(position, 1.0);
                        vWorldPos = wp.xyz;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }`,
                fragmentShader: `
                    varying vec3 vWorldPos;
                    uniform vec3 lineColor;
                    uniform vec3 strataA;
                    uniform vec3 strataB;
                    uniform vec3 strataC;
                    uniform vec3 strataD;
                    uniform float contourSpacing;
                    void main() {
                        float y = vWorldPos.y;
                        // Four-colour strata bands cycling by Y
                        float bw   = 1.6;
                        float band = mod(floor(y / bw + 0.5) + 400.0, 4.0);
                        vec3 sc = band < 0.5 ? strataA
                                : band < 1.5 ? strataB
                                : band < 2.5 ? strataC
                                : strataD;
                        // Overlay thin contour lines
                        float dF = fwidth(y / contourSpacing);
                        float ci = 1.0 - min(abs(fract(y / contourSpacing - 0.5) - 0.5) / dF, 1.0);
                        gl_FragColor = vec4(mix(sc, lineColor, ci * 0.7), 1.0);
                    }`,
                side: THREE.DoubleSide
            });

            modelGroup = new THREE.Group();
            scene.add(modelGroup);

            initAnnotations();
            initMeasure();
            initFlow();
            initInfoPanel();
            initSourcesModal();
            initLightbox();
            initTour();
            initAttract();
            openLegendModal();
            // Load the baked LiDAR terrain (synchronous), then build.
            loadInsetGeoData();   // optional hi-res inset patch, if the asset shipped
            loadContextGeoData(); // coarse town-context grid (surroundings / title tour / kiosk marker)
            loadContextTextures();
            // A shared link to a specific view/selection skips the title screen.
            const linkTarget = !!(urlCam || pendingSelection);
            loadGeoData(() => {
                buildParametricModel(); restoreSelectionFromURL();
                // Next frame: setupUI() (which syncs the controls from params) must run first,
                // or the controls would pick up the tour's temporary settings.
                if (params.attractMode && !linkTarget) requestAnimationFrame(() => { attract.loading = true; startAttract(); });
            });
            watchLoading(params.attractMode && !linkTarget);
            loadBaseTextures();   // base-map drapes (async; rebuild if that layer is active)
            loadOverlayTextures();   // thematic overlays (aquifer / official contours / spot / break)
            setupUI();

            window.addEventListener('resize', onResize);
        }
        export { scene, camera, renderer, controls, modelGroup, init };
