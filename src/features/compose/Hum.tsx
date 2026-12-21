import { useRef, useState, useEffect } from 'react';
import { Mic } from 'lucide-react';
import { pitch, quantize } from '../../audio/pitch';
import { NOTE_NAMES } from '../../music/model';
import { repeatPhrase } from '../../music/song';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';

export default function Hum({
  simple,
  song,
  bar,
  edit,
  transport,
}: Pick<Editor, 'song' | 'bar' | 'edit' | 'transport'> & { simple: boolean }) {
  const [open, setOpen] = useState(false),
    [beat, setBeat] = useState(-3),
    [result, setResult] = useState<(number | null)[] | null>(null),
    [error, setError] = useState('');
  const cleanup = useRef(() => {}),
    request = useRef(0);
  const stop = () => {
    request.current++;
    cleanup.current();
    cleanup.current = () => {};
  };
  useEffect(() => () => stop(), []);
  const close = () => {
    stop();
    setOpen(false);
    setBeat(-3);
    setError('');
    setResult(null);
  };
  async function listen() {
    stop();
    setError('');
    setResult(null);
    setBeat(-2);
    const token = request.current;
    try {
      const ctx = new AudioContext();
      cleanup.current = () => {
        void ctx.close();
      };
      await ctx.resume();
      if (token !== request.current) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (token !== request.current) {
        release();
        return;
      }
      cleanup.current = () => {
        release();
        void ctx.close();
      };
      const node = ctx.createAnalyser();
      node.fftSize = 4096;
      ctx.createMediaStreamSource(stream).connect(node);
      const data = new Float32Array(node.fftSize),
        samples: number[][] = [[], [], [], []];
      const start = performance.now() + 1200;
      setBeat(-1);
      const timer = setInterval(() => {
        const i = Math.floor(((performance.now() - start) * song.bpm) / 60000);
        if (i < 0) return;
        if (i >= 4) {
          stop();
          const notes = quantize(samples, simple);
          setResult(notes);
          setBeat(-3);
          if (!notes) setError('높이가 잘 들리지 않았어요. 조금 더 가까이에서 불러보세요.');
          return;
        }
        setBeat(i);
        node.getFloatTimeDomainData(data);
        const n = pitch(data, ctx.sampleRate);
        if (n !== null) samples[i].push(n);
      }, 36);
      const hide = () => {
        if (document.hidden) close();
      };
      document.addEventListener('visibilitychange', hide);
      cleanup.current = () => {
        clearInterval(timer);
        release();
        void ctx.close();
        document.removeEventListener('visibilitychange', hide);
      };
    } catch {
      if (token === request.current) {
        stop();
        setBeat(-3);
        setError('마이크를 열지 못했어요. HTTPS 또는 localhost에서 마이크 권한을 확인해 주세요.');
      }
    }
  }
  return (
    <>
      <button
        className="mc-link"
        onClick={() => {
          transport.stop();
          setOpen(true);
        }}
      >
        <Mic size={15} />
        허밍으로 입력
      </button>
      {open && (
        <Modal title="네 박을 흥얼거려 보세요" onClose={close}>
          <p>
            숫자에 맞춰 한 박에 한 음씩 불러보세요. 목소리의 높낮이를 가까운 음에 맞춰요. 음성은 이
            기기에서만 분석하고 저장하지 않아요.
          </p>
          <div className="mc-parts">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={beat === i ? 'active' : ''}>
                {result ? (result[i] === null ? '쉼' : NOTE_NAMES[result[i]!]) : i + 1}
              </span>
            ))}
          </div>
          <p role="status">
            {error ||
              (beat === -2
                ? '마이크 연결 중…'
                : beat === -1
                  ? '준비…'
                  : beat >= 0
                    ? '지금 불러주세요'
                    : result
                      ? simple
                        ? '네 마디의 멜로디를 바꿔요.'
                        : bar + 1 + '마디의 멜로디를 바꿔요.'
                      : '준비되면 마이크를 켜세요.')}
          </p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={close}>
              취소
            </button>
            {beat === -3 && (
              <button className="secondary-button" onClick={() => void listen()}>
                {result ? '다시 부르기' : '마이크 켜기'}
              </button>
            )}
            {result && (
              <button
                className="primary-button"
                onClick={() => {
                  const start = simple ? 0 : bar * 16;
                  edit(
                    (p) => {
                      p.melody.fill(null, start, start + 16);
                      result.forEach((n, i) => {
                        p.melody[start + i * 4] = n;
                        p.lengths[start + i * 4] = 4;
                      });
                      if (simple) repeatPhrase(p, 0);
                    },
                    simple ? 0 : bar,
                  );
                  close();
                }}
              >
                적용하고 듣기
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
