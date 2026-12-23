import * as THREE from 'three';

const FLOOR_SIZE = 80;
const MAP_SIZE = 20;

// All markings share one flat surface so they stay aligned when orbiting or zooming.
export function createRoadFloor(anisotropy: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(canvas.width / MAP_SIZE, canvas.height / MAP_SIZE);

  ctx.fillStyle = '#90999f';
  ctx.fillRect(-10, -10, 20, 20);
  for (let side = 0; side < 4; side++) {
    ctx.rotate(Math.PI / 2);
    // Rounded concrete corners, inset paving joints and planted verges.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(1.32, 1.32, 10, 10, 0.85);
    ctx.fillStyle = '#c5c8c6';
    ctx.fill();
    ctx.lineWidth = 0.055;
    ctx.strokeStyle = '#73808a';
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = '#adb4b6';
    for (let i = 1.76; i < 10; i += 0.44) {
      ctx.fillRect(i, 1.32, 0.012, 9);
      ctx.fillRect(1.32, i, 9, 0.012);
    }
    ctx.beginPath();
    ctx.roundRect(1.35, 1.35, 10, 10, 0.82);
    ctx.strokeStyle = '#e0e1db';
    ctx.lineWidth = 0.09;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(2.28, 2.28, 9, 9, 0.54);
    ctx.fillStyle = '#94b393';
    ctx.fill();
    ctx.strokeStyle = '#859f87';
    ctx.stroke();
    ctx.restore();

    // A crossing and a two-way street at each exit.
    ctx.fillStyle = '#e9e9df';
    for (let i = -5; i <= 5; i++) ctx.fillRect(i * 0.215 - 0.063, 2.32, 0.126, 0.54);
    ctx.fillRect(0.06, 3, 1.13, 0.055);
    for (const x of [-1.22, 1.18]) ctx.fillRect(x, 2.2, 0.04, 7.8);
    ctx.fillStyle = '#eec364';
    for (const x of [-0.055, 0.02]) ctx.fillRect(x, 3, 0.035, 7);
    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.translate(direction * 0.63, 3.78);
      ctx.scale(1, direction);
      ctx.fillStyle = '#e9e9df';
      ctx.fillRect(-0.05, -0.11, 0.1, 0.44);
      ctx.beginPath();
      ctx.moveTo(-0.19, -0.07);
      ctx.lineTo(0, -0.4);
      ctx.lineTo(0.19, -0.07);
      ctx.fill();
      ctx.restore();
    }
  }

  // Flush circular test area, with a painted edge and a broken lane guide.
  const center = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.31);
  center.addColorStop(0, '#c8cfd1');
  center.addColorStop(1, '#afbabe');
  ctx.beginPath();
  ctx.arc(0, 0, 1.31, 0, Math.PI * 2);
  ctx.fillStyle = center;
  ctx.fill();
  ctx.strokeStyle = '#f0cf7b';
  ctx.lineWidth = 0.042;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 1.76, 0, Math.PI * 2);
  ctx.setLineDash([0.20, Math.PI * 1.76 / 16 - 0.20]);
  ctx.strokeStyle = '#e7e9e6';
  ctx.lineWidth = 0.032;
  ctx.stroke();

  // Fine, deterministic aggregate keeps the road matte at close range.
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let seed = 17;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = (seed >>> 28) - 7;
    pixels.data[i] += grain;
    pixels.data[i + 1] += grain;
    pixels.data[i + 2] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.center.set(0.5, 0.5);
  map.repeat.setScalar(FLOOR_SIZE / MAP_SIZE);
  map.anisotropy = Math.min(8, anisotropy);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, toneMapped: false })
  );
  floor.position.y = -0.005;
  return floor;
}
