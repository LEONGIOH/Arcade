import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const isSoftwareWebGL = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

export interface StudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  pmremGenerator: THREE.PMREMGenerator;
  envTexture: THREE.Texture;
}

export function createStudioRenderer(container: HTMLElement): StudioRendererBundle {
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareWebGL,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareWebGL;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

  return { renderer, pmremGenerator, envTexture };
}

export function scheduleNextFrame(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  setTimerId: (id: number, isTimeout: boolean) => void
): void {
  if (!isSoftwareWebGL) {
    const rafId = requestAnimationFrame(cb);
    setTimerId(rafId, false);
    return;
  }

  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!gl || typeof gl.fenceSync !== 'function') {
    const tId = window.setTimeout(cb, 80);
    setTimerId(tId, true);
    return;
  }

  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
    if (state === gl.UNSIGNALED) {
      const tId = window.setTimeout(poll, 5);
      setTimerId(tId, true);
    } else {
      if (sync) gl.deleteSync(sync);
      const tId = window.setTimeout(cb, 80);
      setTimerId(tId, true);
    }
  };
  const tId = window.setTimeout(poll, 5);
  setTimerId(tId, true);
}

export function disposeSceneResources(
  scene: THREE.Scene,
  bundle: StudioRendererBundle
): void {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => disposeMaterial(m));
      } else if (obj.material) {
        disposeMaterial(obj.material);
      }
    }
  });
  bundle.envTexture.dispose();
  bundle.pmremGenerator.dispose();
  bundle.renderer.dispose();
}

function disposeMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  std.map?.dispose();
  std.normalMap?.dispose();
  std.roughnessMap?.dispose();
  std.emissiveMap?.dispose();
  mat.dispose();
}

export function createHardwoodCourtTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#B87238';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle wood planks
  const plankH = 16;
  for (let y = 0; y < canvas.height; y += plankH) {
    for (let x = 0; x < canvas.width; x += 96) {
      const offset = (y / plankH) % 2 === 0 ? 0 : 48;
      const shade = ((x * 13 + y * 7) % 18) - 9;
      ctx.fillStyle = `rgb(${186 + shade}, ${115 + Math.floor(shade * 0.7)}, ${56 + Math.floor(shade * 0.4)})`;
      ctx.fillRect((x + offset) % canvas.width, y, 95, plankH - 1);
    }
  }

  // Painted inner court rectangle
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 6;
  ctx.strokeRect(54, 48, canvas.width - 108, canvas.height - 96);

  // Center line
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 48);
  ctx.lineTo(canvas.width / 2, canvas.height - 48);
  ctx.stroke();

  // 3-meter attack lines
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2 - 150, 48);
  ctx.lineTo(canvas.width / 2 - 150, canvas.height - 48);
  ctx.moveTo(canvas.width / 2 + 150, 48);
  ctx.lineTo(canvas.width / 2 + 150, canvas.height - 48);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createVolleyballTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FACC15';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Blue and white aerodynamic panels
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 34, canvas.width, 54);
  ctx.fillRect(0, 168, canvas.width, 54);

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 88, canvas.width, 18);
  ctx.fillRect(0, 150, canvas.width, 18);

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  for (let x = 0; x < canvas.width; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 40, canvas.height);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createBasketballTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EA580C';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(canvas.width, 128);
  ctx.stroke();

  for (let x = 0; x < canvas.width; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createRoadTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E2530';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle asphalt grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer solid white lines
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(18, 0, 8, canvas.height);
  ctx.fillRect(canvas.width - 26, 0, 8, canvas.height);

  // Dashed lane lines (4 lanes)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
  for (let lane = 1; lane <= 3; lane++) {
    const lx = (canvas.width / 4) * lane - 3;
    for (let y = 16; y < canvas.height; y += 64) {
      ctx.fillRect(lx, y, 6, 34);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createShadowBlobTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
