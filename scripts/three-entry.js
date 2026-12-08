// Builds vendor/three.min.js (npm run vendor:three): three.js as the global THREE the app's
// classic scripts expect (three ≥ r160 ships no such build), with OrbitControls as THREE.OrbitControls.
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
window.THREE = Object.assign({}, T, { OrbitControls });
