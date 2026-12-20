import { Sendable } from '../../models/Sendable';
import { TaskBuilder } from '../../models/TaskBuilder';
import { htmlToElement } from '../../utils/dom';
import { Parser } from '../Parser';

const TIME_VALUE_REGEX =
  /(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(milliseconds?|msecs?|ms|миллисекунд[а-яё]*|мс|seconds?|secs?|s|секунд[а-яё]*|сек[а-яё]*|сония|soniya|с)(?![\p{L}\d])/iu;

const MEMORY_VALUE_REGEX =
  /(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(gigabytes?|gib|gb|гигабайт[а-яё]*|гб|megabytes?|mib|mb|мегабайт[а-яё]*|мб|kilobytes?|kib|kb|килобайт[а-яё]*|кб|bytes?|байт[а-яё]*)(?![\p{L}\d])/iu;

const TIME_LABEL_REGEX =
  /(?:ограничени[а-яё]*\s+(?:по\s+)?времени|(?<![\p{L}])время(?![\p{L}])|(?<![\p{L}])time(?:\s+limit)?(?![\p{L}])|вақт|вакт|vaqt|муддат|муҳлат|соат)/iu;

const MEMORY_LABEL_REGEX =
  /(?:ограничени[а-яё]*\s+(?:по\s+)?памяти|(?<![\p{L}])память(?![\p{L}])|(?<![\p{L}])memory(?:\s+limit)?(?![\p{L}])|хотира|xotira|hotira)/iu;

export class ElecticodeProblemParser extends Parser {
  public getMatchPatterns(): string[] {
    return [
      'https://electicode.tj/*/problems/*',
      'https://electicode.tj/*/contests/*/problems/*',
      'https://www.electicode.tj/*/problems/*',
      'https://www.electicode.tj/*/contests/*/problems/*',
    ];
  }

  public getRegularExpressions(): RegExp[] {
    return [
      /^https?:\/\/(?:www\.)?electicode\.tj\/[a-z]{2}(?:-[a-z]{2})?\/problems\/[^/?#]+\/?(?:[?#].*)?$/i,
      /^https?:\/\/(?:www\.)?electicode\.tj\/[a-z]{2}(?:-[a-z]{2})?\/contests\/[^/?#]+\/problems\/[^/?#]+\/?(?:[?#].*)?$/i,
    ];
  }

  public async parse(url: string, html: string): Promise<Sendable> {
    const elem = htmlToElement(html);
    const task = new TaskBuilder('Electicode').setUrl(url);

    let contestName = this.extractContestName(elem, url);
    const name = this.extractName(elem, contestName);
    if (!name) {
      throw new Error('Failed to find the problem title.');
    }
    task.setName(name);

    if (!contestName) {
      contestName = this.extractContestNameFromTitle(elem, name);
    }
    if (contestName) {
      task.setCategory(contestName);
    }

    const statement = this.findStatementElement(elem);
    if (!statement || this.extractTextWithLatex(statement).trim().length === 0) {
      throw new Error('Failed to find the problem statement.');
    }

    const timeLimit = this.extractLimit(elem, statement, 'time');
    if (timeLimit === null) {
      throw new Error('Failed to find the time limit.');
    }
    task.setTimeLimit(timeLimit);

    const memoryLimit = this.extractLimit(elem, statement, 'memory');
    if (memoryLimit === null) {
      throw new Error('Failed to find the memory limit.');
    }
    task.setMemoryLimit(memoryLimit);

    for (const test of this.extractTests(elem)) {
      task.addTest(test.input, test.output, false);
    }

    return task.build();
  }

  private extractName(elem: Element, contestName: string | null): string | null {
    const headings = [...elem.querySelectorAll('h1')].filter(heading => heading.closest('nav, footer') === null);
    const titles = headings.map(heading => heading.textContent?.trim() ?? '').filter(title => title.length > 0);

    if (titles.length === 0) {
      return null;
    }

    const pageTitle = elem.querySelector('title')?.textContent ?? '';
    const quotedTitle = /«([^»]+)»/.exec(pageTitle)?.[1]?.trim();
    const onlyContestHeading =
      contestName !== null && titles.length === 1 && titles[0].toLowerCase() === contestName.toLowerCase();

    if (titles.length === 1 && !onlyContestHeading) {
      return titles[0];
    }

    if (quotedTitle && (titles.includes(quotedTitle) || onlyContestHeading)) {
      return quotedTitle;
    }

    if (onlyContestHeading) {
      const alternative = elem
        .querySelector('[data-problem-title], .problem-title, .problem-name, .task-title')
        ?.textContent?.trim();
      if (alternative) {
        return alternative;
      }
    }

    if (contestName) {
      const filtered = titles.filter(title => title.toLowerCase() !== contestName.toLowerCase());
      if (filtered.length > 0) {
        return filtered[0];
      }
    }

    const mainHeading = headings.find(heading => heading.closest('main') !== null);
    return mainHeading?.textContent?.trim() || titles[0];
  }

  private extractContestName(elem: Element, url: string): string | null {
    const contestMatch = /\/contests\/([^/?#]+)\/problems\//i.exec(url);
    if (!contestMatch) {
      return null;
    }

    const contestCode = decodeURIComponent(contestMatch[1]);

    const explicitSelectors = [
      '[data-contest-title]',
      '.contest-title',
      '.contest-name',
      '[class*="contest-title"]',
      '[class*="contest-name"]',
      '[class*="ContestTitle"]',
      '[class*="ContestName"]',
    ];

    for (const selector of explicitSelectors) {
      const text = elem.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
      if (text) {
        return text;
      }
    }

    for (const link of elem.querySelectorAll('a[href]')) {
      if (link.closest('nav, footer') !== null) {
        continue;
      }

      const href = link.getAttribute('href') ?? '';
      const match = /(?:^|\/)contests\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(href);
      if (!match || decodeURIComponent(match[1]) !== contestCode) {
        continue;
      }

      const text = link.textContent?.replace(/\s+/g, ' ').trim();
      if (text) {
        return text;
      }
    }

    return null;
  }

  private extractContestNameFromTitle(elem: Element, taskName: string): string | null {
    const rawTitles = [
      elem.querySelector('title')?.textContent ?? '',
      elem.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? '',
    ];

    for (const rawTitle of rawTitles) {
      if (!rawTitle) {
        continue;
      }

      const parts = rawTitle
        .split(/\s*(?:·|•|—|–|\|)\s*/)
        .map(part => part.trim())
        .filter(part => part.length > 0);

      const candidates = parts.filter(part => {
        const lower = part.toLowerCase();
        if (lower.includes('electicode')) {
          return false;
        }
        if (lower === taskName.toLowerCase() || part.includes(`«${taskName}»`)) {
          return false;
        }
        if (/^(?:задача|problem)\s*[«"']/i.test(part) || /^задача$/i.test(part)) {
          return false;
        }
        return part.length <= 120;
      });

      if (candidates.length === 1) {
        return candidates[0];
      }
    }

    return null;
  }

  private findStatementElement(elem: Element): Element | null {
    const selectors = ['#content', '[data-problem-statement]', '.problem-statement', '.statement', '.prose'];

    for (const selector of selectors) {
      const candidates = [...elem.querySelectorAll(selector)].filter(
        candidate => this.extractTextWithLatex(candidate).trim().length > 0,
      );

      if (candidates.length > 0) {
        candidates.sort((a, b) => this.extractTextWithLatex(b).length - this.extractTextWithLatex(a).length);
        return candidates[0];
      }
    }

    return null;
  }

  private extractTextWithLatex(element: Element): string {
    const clone = element.cloneNode(true) as Element;

    clone.querySelectorAll('.katex').forEach(katex => {
      const annotation = katex.querySelector('annotation[encoding="application/x-tex"]');
      if (annotation) {
        katex.textContent = annotation.textContent ?? '';
      } else {
        katex.querySelectorAll('.katex-html').forEach(visual => visual.remove());
      }
    });

    return clone.textContent ?? '';
  }

  private extractLimit(elem: Element, statement: Element, kind: 'time' | 'memory'): number | null {
    const valueRegex = kind === 'time' ? TIME_VALUE_REGEX : MEMORY_VALUE_REGEX;
    const labelRegex = kind === 'time' ? TIME_LABEL_REGEX : MEMORY_LABEL_REGEX;

    const parse = (text: string | null | undefined, maxLength: number = 250): number | null => {
      if (!text) {
        return null;
      }

      const normalized = text.replace(/\s+/g, ' ').trim();
      if (normalized.length === 0 || normalized.length > maxLength) {
        return null;
      }

      const match = valueRegex.exec(normalized);
      if (!match) {
        return null;
      }

      return this.convertLimit(match[1], match[2], kind);
    };

    const allElements = [...elem.querySelectorAll('*')];

    for (const el of allElements) {
      if (el.closest('pre, code, script, style, noscript, nav, footer') !== null) {
        continue;
      }

      const text = el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      if (text.length === 0 || text.length > 200 || !labelRegex.test(text)) {
        continue;
      }

      const ownValue = parse(text);
      if (ownValue !== null) {
        return ownValue;
      }

      let parent = el.parentElement;
      for (let depth = 0; depth < 3 && parent && parent !== elem; depth++, parent = parent.parentElement) {
        const parentValue = parse(parent.textContent);
        if (parentValue !== null) {
          return parentValue;
        }
      }

      for (const sibling of [el.previousElementSibling, el.nextElementSibling]) {
        const siblingValue = parse(sibling?.textContent);
        if (siblingValue !== null) {
          return siblingValue;
        }
      }
    }

    for (const el of allElements) {
      const hint = `${el.getAttribute('class') ?? ''} ${el.getAttribute('id') ?? ''}`;
      const hintMatches = kind === 'time' ? /time/i.test(hint) : /memory|\bmem\b/i.test(hint);
      if (!hintMatches) {
        continue;
      }

      const value = parse(el.textContent);
      if (value !== null) {
        return value;
      }
    }

    for (const el of allElements) {
      if (statement.contains(el) || el.closest('pre, code, script, style, noscript, nav, footer') !== null) {
        continue;
      }

      const value = parse(el.textContent, 120);
      if (value !== null) {
        return value;
      }
    }

    for (const el of allElements) {
      if (el.closest('pre, code, script, style, noscript') !== null) {
        continue;
      }

      const value = parse(el.textContent, 160);
      if (value !== null) {
        return value;
      }
    }

    return null;
  }

  private convertLimit(amount: string, unit: string, kind: 'time' | 'memory'): number {
    const value = parseFloat(amount.replace(',', '.'));
    const normalized = unit.toLowerCase();

    if (kind === 'time') {
      if (/^(?:ms|msec|millisecond|мс|миллисекунд)/i.test(normalized)) {
        return value;
      }

      return value * 1000;
    }

    if (/^(?:gb|gib|гб|gigabyte|гигабайт)/i.test(normalized)) {
      return value * 1024;
    }

    if (/^(?:kb|kib|кб|kilobyte|килобайт)/i.test(normalized)) {
      return value / 1024;
    }

    if (/^(?:bytes?|байт)/i.test(normalized)) {
      return value / (1024 * 1024);
    }

    return value;
  }

  private extractTests(elem: Element): { input: string; output: string }[] {
    const nestedInputs = [...elem.querySelectorAll('.test-case-input')];
    const nestedOutputs = [...elem.querySelectorAll('.test-case-output')];

    if (nestedInputs.length > 0 || nestedOutputs.length > 0) {
      return this.pairTests(
        nestedInputs.map(input => this.extractExampleText(input)),
        nestedOutputs.map(output => this.extractExampleText(output)),
      );
    }

    const allCurrentInputs = [...elem.querySelectorAll('.whitespace-pre.font-mono')];
    if (allCurrentInputs.length > 0) {
      const labelledInputs = allCurrentInputs.filter(element => {
        const container = element.parentElement;
        return /(?:ввод|вывод|input|output|кириш|баромад|chiqish|kirish)/iu.test(container?.textContent ?? '');
      });
      const currentInputs = labelledInputs.length > 0 ? labelledInputs : allCurrentInputs;

      if (currentInputs.length % 2 !== 0) {
        throw new Error('Failed to match sample inputs with sample outputs.');
      }

      const tests: { input: string; output: string }[] = [];
      for (let i = 0; i < currentInputs.length; i += 2) {
        tests.push({
          input: this.extractExampleText(currentInputs[i]),
          output: this.extractExampleText(currentInputs[i + 1]),
        });
      }
      return tests;
    }

    return [];
  }

  private pairTests(inputs: string[], outputs: string[]): { input: string; output: string }[] {
    if (inputs.length !== outputs.length) {
      throw new Error('Failed to match sample inputs with sample outputs.');
    }

    return inputs.map((input, index) => ({ input, output: outputs[index] }));
  }

  private extractExampleText(element: Element): string {
    const clone = element.cloneNode(true) as Element;

    clone.querySelectorAll('br').forEach(br => {
      br.replaceWith('\n');
    });

    return (clone.textContent ?? '').replace(/\r\n?/g, '\n');
  }
}
