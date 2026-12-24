import { expect, test } from 'bun:test';
import { fileName } from '../src/ui/save-file.ts';

test('the file is named after the beat, without signs that files cannot have', () => {
  expect(fileName('Beat 1')).toBe('Beat 1.tapbeat.json');
  expect(fileName('a/b\\c: "d"?')).toBe('a-b-c- -d--.tapbeat.json');
  expect(fileName('...')).toBe('beat.tapbeat.json');
  expect(fileName('Beat 1', 'wav')).toBe('Beat 1.wav');
});
