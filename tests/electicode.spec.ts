import * as fs from 'node:fs';
import * as path from 'node:path';
import { Browser, launch, Page } from 'puppeteer';

const exposeParsersScript = fs.readFileSync(path.resolve(process.cwd(), 'build-test/expose-parsers.js'), {
  encoding: 'utf-8',
});

const fixturesDirectory = path.resolve(process.cwd(), 'tests/fixtures/electicode');

function getFixture(name: string): string {
  return fs.readFileSync(path.resolve(fixturesDirectory, name), { encoding: 'utf-8' });
}

describe('ElecticodeProblemParser', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    browser = await launch({
      headless: process.env.HEADLESS !== 'false',
    });
    page = await browser.newPage();
  });

  afterAll(async () => {
    await browser.close();
  });

  async function parseHtml(url: string, html: string): Promise<any> {
    await page.setContent(html);
    await page.evaluate(exposeParsersScript);

    return page.evaluate(
      ({ pageUrl, pageHtml }) => {
        const parser = (window as any).ElecticodeProblemParser;
        return parser.parse(pageUrl, pageHtml);
      },
      { pageUrl: url, pageHtml: html },
    );
  }

  test('is registered in the parser list', async () => {
    await page.setContent('<!DOCTYPE html><html><body></body></html>');
    await page.evaluate(exposeParsersScript);

    const isExposed = await page.evaluate(() => typeof (window as any).ElecticodeProblemParser === 'object');
    expect(isExposed).toBe(true);
  });

  test('matches regular and contest problem URLs for all locales', async () => {
    await page.setContent('<!DOCTYPE html><html><body></body></html>');
    await page.evaluate(exposeParsersScript);

    const results = await page.evaluate(() => {
      const parser = (window as any).ElecticodeProblemParser;
      const regexes: RegExp[] = parser.getRegularExpressions();

      const shouldMatch = [
        'https://electicode.tj/ru/problems/4d-objects',
        'https://electicode.tj/en/problems/4d-objects',
        'https://electicode.tj/tg/problems/4d-objects',
        'https://electicode.tj/uz/problems/4d-objects',
        'https://electicode.tj/ru/contests/long-icpc-contest/problems/B',
        'https://electicode.tj/en/contests/long-icpc-contest/problems/B',
        'https://electicode.tj/tg/contests/long-icpc-contest/problems/B',
        'https://electicode.tj/uz/contests/long-icpc-contest/problems/B',
        'https://electicode.tj/ru/problems/4d-objects/',
        'https://electicode.tj/ru/problems/4d-objects?locale=ru',
        'https://www.electicode.tj/ru/problems/4d-objects',
      ];

      const shouldNotMatch = [
        'https://electicode.tj/',
        'https://electicode.tj/ru',
        'https://electicode.tj/ru/problems',
        'https://electicode.tj/ru/problems/',
        'https://electicode.tj/ru/contests',
        'https://electicode.tj/ru/contests/long-icpc-contest',
        'https://electicode.tj/ru/contests/long-icpc-contest/problems',
        'https://electicode.tj/ru/contests/long-icpc-contest/problems/',
        'https://electicode.tj/ru/problems/4d-objects/submissions',
        'https://electicode.tj/ru/profile',
        'https://electicode.tj/ru/contests/long-icpc-contest/standings',
        'https://electicode.tj/problems/4d-objects',
        'https://example.com/ru/problems/4d-objects',
        'https://electicode.tj/ru/contests/long-icpc-contest/problems/B/submissions',
      ];

      return {
        matched: shouldMatch.filter(url => !regexes.some(regex => regex.test(url))),
        unmatched: shouldNotMatch.filter(url => regexes.some(regex => regex.test(url))),
      };
    });

    expect(results.matched).toEqual([]);
    expect(results.unmatched).toEqual([]);
  });

  test('parses a regular problem', async () => {
    const url = 'https://electicode.tj/ru/problems/4d-objects';
    const result = await parseHtml(url, getFixture('problem.html'));

    expect(result).toMatchObject({
      name: '4D-объекты',
      group: 'Electicode',
      url,
      interactive: false,
      memoryLimit: 256,
      timeLimit: 1500,
      testType: 'single',
      input: { type: 'stdin' },
      output: { type: 'stdout' },
      tests: [
        {
          input: '4\n15 10 50 100\n2 3 1 20\n7 4 1 50\n',
          output: '3\n',
        },
        {
          input: '2\n7 7\n1 1\n1 1\n',
          output: '2\n',
        },
      ],
    });
  });

  test('parses a contest problem', async () => {
    const url = 'https://electicode.tj/ru/contests/long-icpc-contest/problems/B';
    const result = await parseHtml(url, getFixture('contest-problem.html'));

    expect(result).toMatchObject({
      name: 'Индекс качества жизни',
      group: 'Electicode - Long ICPC Contest',
      url,
      interactive: false,
      memoryLimit: 256,
      timeLimit: 1000,
      testType: 'single',
      input: { type: 'stdin' },
      output: { type: 'stdout' },
      tests: [
        {
          input:
            '3\n4 3\n0 5 1\n0 4 2\n0 2 3\n0 8 1\n2 1\n3 2\n4 2\n3 2\n1 2 5\n5 1 1\n3 1 3\n3 1\n3 2\n4 4\n4 1 9\n7 0 2\n1 4 4\n3 4 8\n1 2\n1 3\n4 1\n2 3\n',
          output: 'JAH\nEI\nJAH\n',
        },
      ],
    });
  });

  test('parses the current Next.js problem markup', async () => {
    const url = 'https://electicode.tj/ru/problems/4d-objects';
    const result = await parseHtml(url, getFixture('current-problem.html'));

    expect(result).toMatchObject({
      name: '4D-объекты',
      group: 'Electicode',
      memoryLimit: 256,
      timeLimit: 1500,
      tests: [
        {
          input: '4\n15 10 50 100\n2 3 1 20\n7 4 1 50\n',
          output: '3\n',
        },
        {
          input: '2\n7 7\n1 1\n1 1\n',
          output: '2\n',
        },
      ],
    });
  });

  test('preserves KaTeX source and does not duplicate visual markup', async () => {
    await page.setContent(getFixture('contest-problem.html'));
    await page.evaluate(exposeParsersScript);

    const result = await page.evaluate(() => {
      const parser = (window as any).ElecticodeProblemParser;
      const statement = document.querySelector('.prose');
      const text: string = parser.extractTextWithLatex(statement);
      return { text, count: text.split('Q = \\frac{\\sum a_i}{n}').length - 1 };
    });

    expect(result.count).toBe(1);
    expect(result.text).toContain('Q = \\frac{\\sum a_i}{n}');
    expect(result.text).not.toContain('Профиль');
  });

  test('preserves line endings, empty lines and significant spaces in samples', async () => {
    const html = `<!DOCTYPE html>
      <html><body>
        <h1>Whitespace test</h1>
        <div class="problem-meta"><span>1500 ms</span><span>Ограничение времени</span><span>256 MB</span><span>Ограничение памяти</span></div>
        <div id="content" class="prose"><p>Statement</p></div>
        <pre class="test-case-input">a  \r\n\r\n  b</pre>
        <pre class="test-case-output">c\r\nd</pre>
      </body></html>`;

    const result = await parseHtml('https://electicode.tj/ru/problems/whitespace', html);

    expect(result.tests).toEqual([{ input: 'a  \n\n  b\n', output: 'c\nd\n' }]);
  });

  test('throws for mismatched sample inputs and outputs', async () => {
    const html = `<!DOCTYPE html>
      <html><body>
        <h1>Broken samples</h1>
        <div class="problem-meta"><span>1500 ms</span><span>Ограничение времени</span><span>256 MB</span><span>Ограничение памяти</span></div>
        <div id="content" class="prose"><p>Statement</p></div>
        <pre class="test-case-input">1</pre>
        <pre class="test-case-input">2</pre>
        <pre class="test-case-output">3</pre>
      </body></html>`;

    await expect(parseHtml('https://electicode.tj/ru/problems/broken', html)).rejects.toThrow(
      'Failed to match sample inputs with sample outputs.',
    );
  });

  test('throws for a page without a statement or limits', async () => {
    const html = `<!DOCTYPE html>
      <html><body>
        <h1>Broken page</h1>
      </body></html>`;

    await expect(parseHtml('https://electicode.tj/ru/problems/broken', html)).rejects.toThrow(
      'Failed to find the problem statement.',
    );
  });
});
