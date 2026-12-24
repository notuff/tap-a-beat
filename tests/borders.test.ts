import { expect, test } from 'bun:test';
import { Glob } from 'bun';

/** Which folders each pure folder may import from. An app or real drum pads have to be able to reuse them. */
const ALLOWED: Record<string, RegExp> = {
  groove: /^(\.\/[\w-]+\.ts|\.\.\/types\.ts)$/,
  arrange: /^(\.\/[\w-]+\.ts|\.\.\/groove\/[\w-]+\.ts|\.\.\/types\.ts)$/,
};

for (const [folder, allowed] of Object.entries(ALLOWED)) {
  test(`src/${folder} stands on its own`, async () => {
    const files = [...new Glob('*.ts').scanSync(`${import.meta.dir}/../src/${folder}`)];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const code = await Bun.file(`${import.meta.dir}/../src/${folder}/${file}`).text();
      const imports = [...code.matchAll(/from '([^']+)'/g)].map(m => m[1]);
      expect(imports.filter(path => !allowed.test(path)).map(path => `${file}: ${path}`)).toEqual([]);
      expect(code.match(/\b(Math\.random|window|document|localStorage|performance)\b/g) ?? []).toEqual([]);
    }
  });
}
