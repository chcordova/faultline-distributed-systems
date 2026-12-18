export interface EditorialCaseItem {
  title: string;
  bodyHtml: string;
}

export interface EditorialIncidentItem {
  incidentId: string | null;
  title: string;
  bodyHtml: string;
  isContextNote: boolean;
}

export interface EditorialAntipatternItem {
  number: string;
  title: string;
  bodyHtml: string;
}

export interface ParsedEditorialSections {
  productionCases: EditorialCaseItem[];
  incidents: EditorialIncidentItem[];
  antipatterns: EditorialAntipatternItem[];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdown(raw: string): string {
  let html = escapeHtml(raw.trim());
  // Inline code first so asterisks inside code aren't formatted
  const codeTokens: string[] = [];
  html = html.replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = codeTokens.length;
    codeTokens.push(
      `<code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-sky-300 font-mono text-[0.86em] border border-slate-200 dark:border-slate-700/70">${code}</code>`
    );
    return `@@CODE_${idx}@@`;
  });

  html = html.replace(
    /\*\*([^*]+)\*\*/g,
    '<strong class="font-semibold text-slate-900 dark:text-slate-100">$1</strong>'
  );
  html = html.replace(/\*([^*]+)\*/g, '<em class="italic">$1</em>');

  html = html.replace(/@@CODE_(\d+)@@/g, (_m, idxStr: string) => {
    return codeTokens[Number(idxStr)] ?? '';
  });

  return html;
}

function extractSectionLines(body: string, headingPrefix: string): string[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const result: string[] = [];
  let inSection = false;

  for (const line of lines) {
    if (line.startsWith('## ')) {
      if (inSection) break;
      if (line.toLowerCase().startsWith(`## ${headingPrefix.toLowerCase()}`)) {
        inSection = true;
      }
      continue;
    }
    if (inSection) {
      const trimmed = line.trim();
      if (trimmed.length > 0) {
        result.push(trimmed);
      }
    }
  }
  return result;
}

export function parseEditorialSections(body: string): ParsedEditorialSections {
  const caseLines = extractSectionLines(
    body,
    'Casos de ingeniería en producción'
  );
  const incidentLines = extractSectionLines(
    body,
    'Incidentes y post-mortems de referencia'
  );
  const antiLines = extractSectionLines(
    body,
    'Anti-patrones y trampas de nivel Senior'
  );

  const productionCases: EditorialCaseItem[] = caseLines
    .filter((l) => l.startsWith('- '))
    .map((line) => {
      const content = line.slice(2).trim();
      const m = content.match(/^\*\*([^*]+?):\*\*\s*([\s\S]+)$/);
      if (m) {
        return {
          title: m[1].trim(),
          bodyHtml: renderInlineMarkdown(m[2]),
        };
      }
      return {
        title: 'Caso de producción',
        bodyHtml: renderInlineMarkdown(content),
      };
    });

  const incidents: EditorialIncidentItem[] = incidentLines
    .filter((l) => l.startsWith('- '))
    .map((line) => {
      const content = line.slice(2).trim();
      const incMatch = content.match(
        /^\*\*`?(INC-[A-Z0-9-]+)`?\s*\(([^)]+)\):\*\*\s*([\s\S]+)$/
      );
      if (incMatch) {
        return {
          incidentId: incMatch[1],
          title: incMatch[2].trim(),
          bodyHtml: renderInlineMarkdown(incMatch[3]),
          isContextNote: false,
        };
      }
      const noteMatch = content.match(/^\*([^*]+?):\*\s*([\s\S]+)$/);
      if (noteMatch) {
        return {
          incidentId: null,
          title: noteMatch[1].trim(),
          bodyHtml: renderInlineMarkdown(noteMatch[2]),
          isContextNote: true,
        };
      }
      return {
        incidentId: null,
        title: 'Referencia de incidente',
        bodyHtml: renderInlineMarkdown(content),
        isContextNote: true,
      };
    });

  const antipatterns: EditorialAntipatternItem[] = antiLines
    .filter((l) => /^\d+\.\s+/.test(l))
    .map((line, index) => {
      const content = line.replace(/^\d+\.\s+/, '').trim();
      const m = content.match(/^\*\*([\s\S]+?):\*\*\s*([\s\S]+)$/);
      const num = String(index + 1).padStart(2, '0');
      if (m) {
        return {
          number: num,
          title: m[1].replace(/\*/g, '').replace(/`/g, '').trim(),
          bodyHtml: renderInlineMarkdown(m[2]),
        };
      }
      return {
        number: num,
        title: `Anti-patrón ${num}`,
        bodyHtml: renderInlineMarkdown(content),
      };
    });

  return { productionCases, incidents, antipatterns };
}
