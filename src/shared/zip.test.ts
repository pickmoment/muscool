import { describe, it, expect, vi } from 'vitest';
import { zipFiles } from './zip';

describe('파트별 WAV 묶음', () => {
  it('중앙 디렉터리에서 한글 이름, 실제 파일 위치, 크기와 CRC를 읽을 수 있다', async () => {
    const files = [
      { name: '01 멜로디 🎹.wav', blob: new Blob(['123456789']) },
      { name: '02 베이스.wav', blob: new Blob([]) },
    ];
    const archive = await zipFiles(files);
    expect(archive.type).toBe('application/zip');
    const buffer = await archive.arrayBuffer();
    const view = new DataView(buffer);
    const word = (offset: number) => view.getUint16(offset, true);
    const long = (offset: number) => view.getUint32(offset, true);
    const text = (offset: number, size: number) =>
      new TextDecoder().decode(new Uint8Array(buffer, offset, size));
    const end = buffer.byteLength - 22;
    expect(long(end)).toBe(0x06054b50);
    expect([word(end + 8), word(end + 10)]).toEqual([2, 2]);
    let directory = long(end + 16);
    expect(directory + long(end + 12)).toBe(end);
    let next = 0;
    for (const [index, { name, blob }] of files.entries()) {
      expect(long(directory)).toBe(0x02014b50);
      const length = word(directory + 28);
      expect(text(directory + 46, length)).toBe(name);
      expect(word(directory + 8)).toBe(0x0800);
      expect(word(directory + 10)).toBe(0);
      const crc = index === 0 ? 0xcbf43926 : 0;
      expect(long(directory + 16)).toBe(crc);
      expect([long(directory + 20), long(directory + 24)]).toEqual([blob.size, blob.size]);
      const local = long(directory + 42);
      expect(local).toBe(next);
      expect(long(local)).toBe(0x04034b50);
      expect(word(local + 6)).toBe(0x0800);
      expect(word(local + 8)).toBe(0);
      expect(long(local + 14)).toBe(crc);
      expect([long(local + 18), long(local + 22)]).toEqual([blob.size, blob.size]);
      expect(word(local + 26)).toBe(length);
      expect(text(local + 30, length)).toBe(name);
      const start = local + 30 + length;
      expect(text(start, blob.size)).toBe(await blob.text());
      next = start + blob.size;
      directory += 46 + length;
    }
    expect(next).toBe(long(end + 16));
    expect(directory).toBe(end);
  });

  it('큰 파일은 조각별로 읽으며 CRC를 이어서 계산한다', async () => {
    const blob = new Blob([new Uint8Array(1024 * 1024 + 31).fill(65)]);
    const slice = vi.spyOn(blob, 'slice');
    const readAll = vi.spyOn(blob, 'arrayBuffer');
    const archive = await zipFiles([{ name: 'hat.wav', blob }]);
    expect(slice).toHaveBeenCalledTimes(2);
    expect(readAll).not.toHaveBeenCalled();
    const header = new DataView(await archive.slice(0, 30).arrayBuffer());
    expect(header.getUint32(14, true)).toBe(0xa12f4284);
  });

  it('중복, 잘못된 이름과 ZIP32 한도 초과를 읽기 전에 거절한다', async () => {
    const blob = new Blob(['1']);
    const slice = vi.spyOn(blob, 'slice');
    for (const name of [
      '',
      '..',
      '../kick.wav',
      'a\\b.wav',
      'a:b',
      'CON.wav',
      'a\0.wav',
      '\ud800',
      '한'.repeat(22000),
    ])
      await expect(zipFiles([{ name, blob }])).rejects.toThrow(/이름/);
    await expect(
      zipFiles([
        { name: '킥.wav', blob },
        { name: '킥.WAV'.normalize('NFD'), blob },
      ]),
    ).rejects.toThrow(/같은 이름/);
    vi.spyOn(blob, 'size', 'get').mockReturnValue(0xffffffff - 50);
    await expect(zipFiles([{ name: 'hat.wav', blob }])).rejects.toThrow(/한도/);
    expect(slice).not.toHaveBeenCalled();
  });

  it('시작 전과 읽는 중에 중단해도 부분 파일을 반환하지 않는다', async () => {
    const controller = new AbortController();
    const blob = new Blob(['123456789']);
    const slice = vi.spyOn(blob, 'slice');
    const run = () => zipFiles([{ name: 'melody.wav', blob }], controller.signal);
    const pending = run();
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await expect(run()).rejects.toMatchObject({ name: 'AbortError' });
    expect(slice).toHaveBeenCalledTimes(1);
  });
});
