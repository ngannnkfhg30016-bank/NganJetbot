import type { DriveInput } from './kinematics';
import type { HandLandmarker } from '@mediapipe/tasks-vision';

type Point = { x: number; y: number };
const commands = {
  'Dừng': { throttle: 0, steering: 0 },
  'Tiến': { throttle: 1, steering: 0 },
  'Lùi': { throttle: -1, steering: 0 },
  'Xoay trái': { throttle: 0, steering: -1 },
  'Xoay phải': { throttle: 0, steering: 1 },
};
type Command = keyof typeof commands;

// The square input already matches the mirrored selfie preview. Ignore wrist angle.
export function handCommand(points?: Point[]): Command {
  if (points?.length !== 21) return 'Dừng';
  const width = Math.hypot(points[5].x - points[17].x, points[5].y - points[17].y);
  let dx = 0, dy = 0, extended = 0;
  for (const i of [5, 9, 13, 17]) {
    const base = points[i], joint = points[i + 1], tip = points[i + 3];
    const x = tip.x - base.x, y = tip.y - base.y;
    const first = Math.hypot(joint.x - base.x, joint.y - base.y);
    if (Math.hypot(x, y) < Math.max(width * 0.65, first * 1.48)) continue;
    dx += x;
    dy += y;
    extended++;
  }
  if (extended < 3 || width < 0.03) return 'Dừng';
  if (Math.abs(dx) > 1.25 * Math.abs(dy)) return dx < 0 ? 'Xoay trái' : 'Xoay phải';
  if (Math.abs(dy) > 1.25 * Math.abs(dx)) return dy < 0 ? 'Tiến' : 'Lùi';
  return 'Dừng';
}

export class HandDrive {
  private readonly button = document.querySelector<HTMLButtonElement>('#hand-toggle')!;
  private readonly video = document.querySelector<HTMLVideoElement>('#hand-video')!;
  private readonly status = document.getElementById('hand-status')!;
  private readonly error = document.getElementById('hand-error')!;
  private session?: AbortController;
  private model?: HandLandmarker;
  private command: Command = 'Dừng';
  private previous: Command = 'Dừng';
  private lastFrame = 0;

  get active() { return !!this.session; }

  private show(command: Command, label: string = command) {
    this.command = command;
    if (this.status.textContent !== label) this.status.textContent = label;
  }

  read(): DriveInput {
    if (this.lastFrame && performance.now() - this.lastFrame > 400) {
      this.show('Dừng', 'Dừng · Chờ hình');
    }
    return commands[this.command];
  }

  stop(message = '') {
    if (!this.session) return;
    this.session.abort();
    this.session = undefined;
    (this.video.srcObject as MediaStream | null)?.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
    this.model?.close();
    this.model = undefined;
    this.previous = 'Dừng';
    this.lastFrame = 0;
    this.show('Dừng');
    this.button.setAttribute('aria-pressed', 'false');
    this.button.textContent = 'Lái bằng camera';
    this.error.textContent = message;
  }

  async start() {
    if (this.active) return;
    this.session = new AbortController();
    const { signal } = this.session;
    this.error.textContent = '';
    this.button.setAttribute('aria-pressed', 'true');
    this.button.textContent = 'Tắt camera';
    this.show('Dừng', 'Chờ quyền camera');
    if (!navigator.mediaDevices?.getUserMedia) {
      this.stop('Camera cần trình duyệt hỗ trợ và HTTPS hoặc localhost.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: 'user', width: 640, height: 480 },
      });
      if (signal.aborted) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      this.video.srcObject = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => this.stop('Camera đã ngắt.'), { signal });
      await this.video.play();
      if (signal.aborted) return;
      this.show('Dừng', 'Đang tải MediaPipe…');
      const { loadHandModel } = await import('./handModel');
      if (signal.aborted) return;
      const model = await loadHandModel();
      if (signal.aborted) {
        model.close();
        return;
      }
      this.model = model;
      this.track(signal, model);
    } catch (e) {
      if (signal.aborted) return;
      this.stop(this.video.srcObject ? 'Không khởi động được MediaPipe hoặc video.'
        : e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Hãy cho phép camera trong trình duyệt rồi thử lại.'
          : 'Không mở được camera. Kiểm tra kết nối hoặc ứng dụng đang dùng camera.');
    }
  }

  private track(signal: AbortSignal, model: HandLandmarker) {
    const video = this.video;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 640;
    const ctx = canvas.getContext('2d')!;
    // Vary padding only during acquisition, so a close-up hand fits the detector.
    const scales = [1, 0.7, 0.5];
    let scaleIndex = 0;
    const frame = () => {
      if (signal.aborted) return;
      const now = performance.now();
      if (now - this.lastFrame >= 60) {
        try {
          const scale = 640 * scales[scaleIndex] / Math.max(video.videoWidth, video.videoHeight);
          const w = video.videoWidth * scale, h = video.videoHeight * scale;
          ctx.setTransform(-1, 0, 0, 1, 320, 320);
          ctx.fillStyle = '#888';
          ctx.fillRect(-320, -320, 640, 640);
          ctx.drawImage(video, -w / 2, -h / 2, w, h);
          const points = model.detectForVideo(canvas, now).landmarks[0];
          if (!points) scaleIndex = (scaleIndex + 1) % scales.length;
          const next = handCommand(points);
          // Slow WebGL frames can delay callbacks. Expire motion separately in read().
          const stable = next === this.previous;
          this.show(stable ? next : 'Dừng', !points ? 'Dừng · Mất dấu tay' : undefined);
          this.previous = next;
          this.lastFrame = performance.now();
        } catch {
          this.stop('MediaPipe bị gián đoạn. Hãy bật lại camera.');
          return;
        }
      }
      video.requestVideoFrameCallback(frame);
    };
    video.requestVideoFrameCallback(frame);
  }
}
