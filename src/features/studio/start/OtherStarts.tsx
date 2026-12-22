import { lazy, useState } from 'react';
import { AudioLines, Dices } from 'lucide-react';
import { maxSongBars, newSong, changeMeter } from '../../../music/song';
import { signatures, type Signature } from '../../../music/meter';
import Hum from '../../compose/Hum';
import { Bars, Launch, Tempo, type StartProps } from './Controls';
const RandomSketch = lazy(() => import('../../compose/RandomSketch'));
export default function OtherStarts({
  mode,
  start,
  transport,
}: StartProps & { mode: 'hum' | 'random' | 'free' }) {
  const [random, setRandom] = useState(false);
  const [draft] = useState(() => newSong(-1, 1));
  const [bars, setBars] = useState(1);
  const [signature, setSignature] = useState<Signature>('4/4');
  const [bpm, setBpm] = useState(96);
  if (mode === 'free') {
    const song = changeMeter(newSong(-1, bars), {
      signature,
      division: signatures[signature].denominator === 8 ? 2 : 4,
    })!;
    song.bpm = bpm;
    return (
      <div className="seed-controls">
        <div className="seed-line">
          <Bars value={bars} set={setBars} choices={[1, 2, 4, 8, 16]} />
          <label>
            박자
            <select value={signature} onChange={(e) => setSignature(e.target.value as Signature)}>
              {Object.keys(signatures).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <Tempo value={bpm} set={setBpm} />
        <Launch start={start} transport={transport} song={song} label="빈 마디로 시작" />
      </div>
    );
  }
  return (
    <div className="seed-other">
      {mode === 'hum' ? (
        <>
          <AudioLines size={50} />
          <p>마이크에 한 음씩 흥얼거리세요. 가락을 확인하고 원하는 마디만 가져올 수 있어요.</p>
          <small>
            마이크 권한이 필요해요. 녹음은 기기에서 처리하며 원본 음성을 저장하지 않아요.
          </small>
          <Hum
            song={draft}
            idx={0}
            bar={0}
            transport={transport}
            availableBars={maxSongBars}
            startFreely
            apply={(s) => start(s)}
          />
        </>
      ) : (
        <>
          <Dices size={50} />
          <p>차분한 가락부터 점점 높아지는 가락까지, 마디 수와 움직임을 골라 후보를 들어 보세요.</p>
          <button
            className="seed-go"
            onClick={() => {
              transport.stop();
              setRandom(true);
            }}
          >
            무작위로 시작
          </button>
          {random && (
            <RandomSketch
              transport={transport}
              close={() => setRandom(false)}
              apply={(s) => start(s)}
            />
          )}
        </>
      )}
    </div>
  );
}
