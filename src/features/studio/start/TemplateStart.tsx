import { useState, useMemo } from 'react';
import { ArrowRight, AudioLines, Play, Square } from 'lucide-react';
import { forms, sketch, styles, type FormId } from '../../../music/forms';
import { backingStyles } from '../../../music/backing';
import { partBars, songLength, songBars, songDuration } from '../../../music/song';
import { arrange, ensemble, presets } from '../../../music/sectionOrchestra/design';
import { voices } from '../../../music/instruments';
import { KeySelect } from '../KeySelect';
import { Notes } from '../Notes';
import type { StartProps } from './Controls';
import './template.css';
export default function TemplateStart({ start, transport }: StartProps) {
  const [form, setForm] = useState<FormId>('pop');
  const [styleIndex, setStyle] = useState(0);
  const [key, setKey] = useState({ tonic: 0, minor: false });
  const style = styles[styleIndex];
  const [preset, setPreset] = useState('');
  const song = useMemo(() => {
    const base = sketch(form, style, key.tonic, key.minor);
    return preset ? arrange(base, 0, ensemble(preset, partBars(base.parts[0])), true).draft : base;
  }, [form, style, key, preset]);
  const playing = transport.playingId === 'template';

  return (
    <section className="sk-launch">
      <div className="sk-options">
        <div className="sk-genres" role="group" aria-label="장르">
          {styles.map(({ id }, i) => (
            <button
              key={id}
              aria-pressed={i === styleIndex}
              onClick={() => {
                transport.stop();
                setStyle(i);
              }}
            >
              {backingStyles[id].genre}
            </button>
          ))}
        </div>
        <div className="sk-fields">
          <label>
            곡 형식
            <select
              value={form}
              onChange={(e) => {
                transport.stop();
                setForm(e.target.value as FormId);
              }}
            >
              {Object.entries(forms).map(([id, f]) => (
                <option value={id} key={id}>
                  {f.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            조성
            <KeySelect
              {...key}
              change={(tonic, minor) => {
                transport.stop();
                setKey({ tonic, minor });
              }}
            />
          </label>
        </div>
        <div className="sk-fields sk-orchestra">
          <label>
            추가 악기 편성
            <select
              value={preset}
              onChange={(e) => {
                transport.stop();
                setPreset(e.target.value);
              }}
            >
              <option value="">기본 파트만</option>
              {Object.keys(presets).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          {preset && (
            <small>
              {song.parts[0].orchestra
                ?.map((v) => voices[v.instrument].split(' · ')[0])
                .join(' · ')}
            </small>
          )}
        </div>
        <button className="sk-enter" onClick={() => start(song)}>
          이 구성으로 시작 <ArrowRight size={18} />
        </button>
      </div>
      <div className="sk-score">
        <div className="sk-scoretop">
          <span>
            <AudioLines size={18} /> 미리 듣기
          </span>
          <span>
            {songBars(song)}마디　·　{song.bpm} BPM
          </span>
        </div>
        <div className="sk-cover">
          <div className="sk-disc" aria-hidden="true">
            <i />
          </div>
          <h2>{backingStyles[style.id].genre}</h2>
          <p>{forms[form].sequence}</p>
        </div>
        <div className="sk-strip">
          {song.parts.map((p, i) => (
            <div
              key={i}
              data-active={playing && Math.floor(transport.step / 64) === i}
              style={{ background: ['#d7ed98', '#b5dfd1', '#ffc79c'][p.theme! - 1] }}
            >
              <Notes part={p} />
              <b>{p.label}</b>
            </div>
          ))}
        </div>
        <div className="sk-audition">
          <button
            aria-label={playing ? '정지' : '스케치 듣기'}
            onClick={() =>
              playing
                ? transport.stop()
                : void transport.start(
                    song,
                    { start: 0, end: songLength(song) },
                    undefined,
                    'template',
                  )
            }
          >
            {playing ? (
              <Square size={16} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
          </button>
          <div>
            <b>{voices[style.instrument]}</b>
            <div className="sk-progress">
              <i
                style={{
                  width: (playing ? ((transport.step + 1) * 100) / songLength(song) : 0) + '%',
                }}
              />
            </div>
          </div>
          <span>{songDuration(song)}</span>
        </div>
      </div>
    </section>
  );
}
