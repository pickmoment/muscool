import { useEffect, useRef, useState } from 'react';
import { AudioLines, Play, Trash2, Upload } from 'lucide-react';
import type { Instrument } from '../../music/instruments';
import { pitchName, pitchRows } from '../../music/pitches';
import { sampleStore, type UserSample } from '../../storage/samples';
import type { Transport } from '../../audio/useTransport';
import { Modal } from '../../shared/Modal';
import './samples.css';

type Props = {
  transport: Transport;
  notify: (s: string) => void;
  select: (id: Instrument) => void;
};

export default function SampleManager({ transport, notify, select }: Props) {
  const [open, setOpen] = useState(false);
  const [samples, setSamples] = useState<UserSample[]>([]);
  const [base, setBase] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<number>();
  const [file, setFile] = useState<File>();
  const input = useRef<HTMLInputElement>(null);
  const occupied = samples.some((s) => s.midi === base);
  useEffect(() => {
    if (!open) return;
    let live = true;
    setBusy(true);
    setError('');
    sampleStore
      .list()
      .then((items) => {
        if (live) setSamples(items);
      })
      .catch(() => {
        if (live) setError('이 브라우저에서 샘플 저장 공간을 열 수 없어요.');
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [open]);
  function close() {
    if (busy) return;
    transport.stop();
    setConfirm(undefined);
    setFile(undefined);
    setOpen(false);
  }
  async function register() {
    if (!file || busy || occupied) return;
    setBusy(true);
    setError('');
    transport.stop();
    try {
      const { addSample } = await import('../../audio/samples');
      const saved = await addSample(file, base);
      setSamples((prev) => [...prev, saved].sort((a, b) => a.midi - b.midi));
      setFile(undefined);
      if (input.current) input.current.value = '';
      transport.preview(base, 'custom', { volume: 0.65, seconds: 1.8 });
    } catch (err) {
      setError(err instanceof Error ? err.message : '샘플을 등록하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }
  async function remove(sample: UserSample) {
    setBusy(true);
    setError('');
    transport.stop();
    try {
      const { removeSample } = await import('../../audio/samples');
      await removeSample(sample);
      setSamples((prev) => prev.filter((item) => item.id !== sample.id));
      setConfirm(undefined);
    } catch {
      setError('샘플을 지우지 못했어요.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="mc-btn"
        onClick={() => {
          transport.stop();
          setOpen(true);
        }}
      >
        <AudioLines size={16} />내 샘플
      </button>
      {open && (
        <Modal title="내 샘플 악기" onClose={close}>
          <p>
            한 음을 녹음한 파일과 기준음을 등록하세요. 연주할 때 가장 가까운 샘플을 골라 음높이를
            맞춰요.
          </p>
          <div className="sample-bank">
            <div className="sample-register">
              <label>
                기준음
                <select
                  value={base}
                  disabled={busy}
                  onChange={(e) => {
                    setBase(+e.target.value);
                    setError('');
                  }}
                >
                  {[...pitchRows].reverse().map((n) => (
                    <option key={n} value={n}>
                      {pitchName(n)} · {n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                녹음 파일 · WAV / MP3
                <input
                  ref={input}
                  type="file"
                  accept=".wav,.mp3,audio/wav,audio/mpeg"
                  disabled={busy}
                  onChange={(e) => {
                    setFile(e.target.files?.[0]);
                    setError('');
                  }}
                />
              </label>
            </div>
            <small>10초 이하 · 최대 5MB</small>
            {occupied && (
              <small>등록된 기준음이에요. 다른 음을 고르거나 기존 샘플을 지워 주세요.</small>
            )}
            <button
              className="secondary-button"
              disabled={busy || occupied || !file}
              onClick={register}
            >
              <Upload size={15} /> {pitchName(base)} 등록하고 듣기
            </button>
            {error && (
              <div className="sample-error" role="alert">
                {error}
              </div>
            )}
            {samples.length > 0 && (
              <ul aria-label="등록한 녹음">
                {samples.map((s) => (
                  <li key={s.id}>
                    <b>{pitchName(s.midi)}</b>
                    {confirm === s.midi ? (
                      <>
                        <span>모든 곡에서 지울까요?</span>
                        <button disabled={busy} onClick={() => setConfirm(undefined)}>
                          취소
                        </button>
                        <button className="sample-error" disabled={busy} onClick={() => remove(s)}>
                          삭제
                        </button>
                      </>
                    ) : (
                      <>
                        <span title={s.file.name}>{s.file.name}</span>
                        <button
                          aria-label={pitchName(s.midi) + ' 듣기'}
                          disabled={busy}
                          onClick={() =>
                            transport.preview(s.midi, 'custom', { volume: 0.65, seconds: 10 })
                          }
                        >
                          <Play size={15} />
                        </button>
                        <button
                          aria-label={pitchName(s.midi) + ' 삭제'}
                          disabled={busy}
                          onClick={() => setConfirm(s.midi)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <small>
              이 브라우저의 모든 곡이 한 샘플 악기를 공유해요. 녹음은 이 기기에 저장되며 WAV로
              내보낼 때 들려요. 작업 파일과 MIDI에는 녹음이 포함되지 않아요.
            </small>
            <div className="modal-actions">
              <button className="secondary-button" disabled={busy} onClick={close}>
                닫기
              </button>
              <button
                className="primary-button"
                disabled={busy || !samples.length}
                onClick={() => {
                  close();
                  select('custom');
                  notify('선택한 구간에 내 샘플을 적용했어요.');
                }}
              >
                이 구간에 적용
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
