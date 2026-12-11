import { drum } from './engine';
import { buildPracticePlan, normalizeInputTimestamp, practiceFrame } from '../music/rhythmPractice';
import type { PracticeMode, PracticePlan } from '../music/rhythmPractice';
export type PracticeFrame = ReturnType<typeof practiceFrame>;
export type PracticeCallbacks = {
  onStart: (plan: PracticePlan) => void;
  onFrame: (frame: PracticeFrame) => void;
  onFinish: () => void;
  onInterrupted: (reason: string) => void;
};
export function outputAudioTime(
  context: Pick<AudioContext, 'currentTime' | 'baseLatency'> & {
    outputLatency?: number;
    getOutputTimestamp?: () => AudioTimestamp;
  },
  performanceMs: number,
  nowMs: number,
) {
  const timestamp = context.getOutputTimestamp?.();
  if (
    timestamp &&
    typeof timestamp.contextTime === 'number' &&
    Number.isFinite(timestamp.contextTime) &&
    typeof timestamp.performanceTime === 'number' &&
    timestamp.performanceTime > 0 &&
    Number.isFinite(timestamp.performanceTime)
  )
    return timestamp.contextTime + (performanceMs - timestamp.performanceTime) / 1000;
  const latency = Math.min(
    1,
    Math.max(0, context.baseLatency || 0) + Math.max(0, context.outputLatency || 0),
  );
  return context.currentTime + (performanceMs - nowMs) / 1000 - latency;
}
export class PracticeEngine {
  private context?: AudioContext;
  private output?: GainNode;
  private frame?: number;
  private generation = 0;
  private startTime = 0;
  private callbacks?: PracticeCallbacks;
  async start(mode: PracticeMode, bpm: number, pattern: string, callbacks: PracticeCallbacks) {
    this.stop();
    const generation = this.generation;
    if (!this.context || this.context.state === 'closed')
      this.context = new AudioContext({ latencyHint: 'interactive' });
    const context = this.context;
    if (context.state === 'suspended') await context.resume();
    if (generation !== this.generation) return false;
    const plan = buildPracticePlan(mode, bpm, pattern),
      out = context.createGain();
    out.gain.value = 0.75;
    out.connect(context.destination);
    this.output = out;
    this.callbacks = callbacks;
    this.startTime = context.currentTime + 0.15;
    // Short exercises are scheduled completely on the audio clock, never by UI timers.
    for (const click of plan.clicks) {
      const time = this.startTime + click.timeMs / 1000;
      const osc = context.createOscillator(),
        gain = context.createGain();
      osc.frequency.value = click.accent ? 1250 : 900;
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(click.accent ? 0.18 : 0.11, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      osc.connect(gain);
      gain.connect(out);
      osc.start(time);
      osc.stop(time + 0.05);
    }
    for (const time of plan.reference)
      drum(context, out, 'kick', this.startTime + time / 1000, 0.75);
    callbacks.onStart(plan);
    let previous = performance.now(),
      lastUpdate = -Infinity;
    const animate = () => {
      const now = performance.now();
      if (context.state !== 'running' || now - previous > 350) {
        const cb = this.callbacks;
        this.stop();
        cb?.onInterrupted(
          '재생이나 화면 처리가 잠시 멈췄어요. 이번 입력은 평가하지 않아요. 화면을 열어둔 채 다시 시작해 주세요.',
        );
        return;
      }
      previous = now;
      const elapsed = (outputAudioTime(context, now, now) - this.startTime) * 1000;
      if (elapsed >= plan.finishMs) {
        this.stop();
        callbacks.onFinish();
        return;
      }
      if (now - lastUpdate >= 40) {
        lastUpdate = now;
        callbacks.onFrame(practiceFrame(plan, elapsed));
      }
      this.frame = requestAnimationFrame(animate);
    };
    this.frame = requestAnimationFrame(animate);
    return true;
  }
  tapTime(eventTimestamp: number) {
    if (!this.context || !this.callbacks) return null;
    const now = performance.now(),
      timestamp = normalizeInputTimestamp(eventTimestamp, now, performance.timeOrigin);
    return (outputAudioTime(this.context, timestamp, now) - this.startTime) * 1000;
  }
  stop() {
    this.generation++;
    this.callbacks = undefined;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    if (this.output && this.context) {
      const out = this.output;
      out.gain.setTargetAtTime(0, this.context.currentTime, 0.008);
      setTimeout(() => out.disconnect(), 80);
    }
    this.output = undefined;
  }
  dispose() {
    this.stop();
    if (this.context && this.context.state !== 'closed') void this.context.close();
  }
}
