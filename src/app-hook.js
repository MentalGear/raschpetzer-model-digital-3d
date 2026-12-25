        import { params, DEFAULT_PARAMS, hydrateControlsHook, tourEd, paramsDiff } from './params.js';
        import { worldPerPxAt } from './selection.js';
        import { qanatFade, LAYER_FADE_MS, layerFades, rebuildFaded } from './fades.js';
        import { geodata, pillarDefs, getTerrainHeight } from './geodata.js';
        import { scene, camera, controls, renderer, modelGroup } from './init.js';
        import { villaAnchor, modelBuildCount, buildParametricModel } from './model.js';
        import { metersPerUnitH } from './poi.js';
        import { camSet } from './camera.js';
        import { shaftCovers, villaLook } from './site-details.js';
        import { annotateMode, flowAnim } from './tools.js';
        import { attract, attractCaptionAt, stopAttract, attractRevealAt } from './attract.js';
        import { tourFromBuiltIn } from './tours.js';
        import { tourEdOpen, tourEdClose } from './tour-editor.js';
        import { attractGoto, attractGotoDot } from './attract-ui.js';
        // window.__app: the one door through which the browser tests (tests/*.spec.js) reach the
        // app's state and functions. Each entry is a getter, so a value that the app replaces (the
        // model group on every rebuild, the camera after init, hydrateControlsHook once the panel
        // is set up) is read as it is now, not as it was when this file ran. Add a name here before
        // a test uses it; the app itself never reads window.__app.
        (function () {
            const live = {
                // state
                params: () => params, DEFAULT_PARAMS: () => DEFAULT_PARAMS, LAYER_FADE_MS: () => LAYER_FADE_MS,
                scene: () => scene, camera: () => camera, controls: () => controls, renderer: () => renderer,
                modelGroup: () => modelGroup, geodata: () => geodata, pillarDefs: () => pillarDefs,
                layerFades: () => layerFades, qanatFade: () => qanatFade, villaLook: () => villaLook,
                villaAnchor: () => villaAnchor, shaftCovers: () => shaftCovers, attract: () => attract, tourEd: () => tourEd,
                flowAnim: () => flowAnim, annotateMode: () => annotateMode,
                builds: () => modelBuildCount,   // how many times buildParametricModel has run
                // functions
                buildParametricModel: () => buildParametricModel, rebuildFaded: () => rebuildFaded,
                hydrateControlsHook: () => hydrateControlsHook, paramsDiff: () => paramsDiff,
                camSet: () => camSet, getTerrainHeight: () => getTerrainHeight,
                metersPerUnitH: () => metersPerUnitH, worldPerPxAt: () => worldPerPxAt,
                stopAttract: () => stopAttract, attractGoto: () => attractGoto, attractGotoDot: () => attractGotoDot,
                attractCaptionAt: () => attractCaptionAt, attractRevealAt: () => attractRevealAt,
                tourFromBuiltIn: () => tourFromBuiltIn, tourEdOpen: () => tourEdOpen, tourEdClose: () => tourEdClose,
            };
            const app = {};
            for (const [name, get] of Object.entries(live)) Object.defineProperty(app, name, { get, enumerable: true });
            window.__app = app;
        })();
