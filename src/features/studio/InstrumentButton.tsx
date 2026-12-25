import { lazy, Suspense, useState } from 'react';
import { Headphones } from 'lucide-react';
import { useInstrumentBrowser, type BrowserOptions } from './useInstrumentBrowser';

const InstrumentBrowser = lazy(() => import('./InstrumentBrowser'));

function Comparison(props: BrowserOptions & { close: () => void }) {
  const browser = useInstrumentBrowser(props);
  return (
    <Suspense fallback={<span role="status">악기 목록을 여는 중…</span>}>
      <InstrumentBrowser {...browser} />
    </Suspense>
  );
}

export default function InstrumentButton(props: BrowserOptions) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mc-btn ensemble-browse"
        aria-haspopup="dialog"
        onClick={() => {
          if (props.transport.playing) props.transport.stop();
          setOpen(true);
        }}
      >
        <Headphones size={16} />
        악기 탐색
      </button>
      {open && <Comparison {...props} close={() => setOpen(false)} />}
    </>
  );
}
