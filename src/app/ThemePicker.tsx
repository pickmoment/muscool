import { useLayoutEffect, useState } from 'react';
import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react';

const modes = {
  system: ['기기 설정', Monitor],
  light: ['라이트', Sun],
  dark: ['다크', Moon],
} as const;
type Mode = keyof typeof modes;

export function ThemePicker() {
  const [mode, setMode] = useState<Mode>(() => {
    const current = document.documentElement.dataset.appearance;
    return current === 'light' || current === 'dark' ? current : 'system';
  });
  const [label, Icon] = modes[mode];

  useLayoutEffect(() => {
    const device = window.matchMedia?.('(prefers-color-scheme: light)');
    const root = document.documentElement;
    root.dataset.appearance = mode;
    const apply = () => {
      const theme = mode === 'system' ? (device?.matches ? 'light' : 'dark') : mode;
      root.dataset.theme = theme;
      root.style.colorScheme = theme;
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim();
    };
    apply();
    if (mode === 'system' && device) {
      device.addEventListener('change', apply);
      return () => device.removeEventListener('change', apply);
    }
  }, [mode]);

  function choose(next: Mode) {
    setMode(next);
    try {
      if (next === 'system') localStorage.removeItem('muscool-theme');
      else localStorage.setItem('muscool-theme', next);
    } catch {
      // Keep the choice in the current document when persistence is unavailable.
    }
  }

  return (
    <label className="theme-picker" title={'화면 테마 · ' + label}>
      <Icon size={17} aria-hidden="true" />
      <span>{mode === 'system' ? '테마' : label}</span>
      <ChevronDown size={13} aria-hidden="true" />
      <select aria-label="화면 테마" value={mode} onChange={(e) => choose(e.target.value as Mode)}>
        <option value="light">라이트</option>
        <option value="dark">다크</option>
        <option value="system">기기 설정</option>
      </select>
    </label>
  );
}
