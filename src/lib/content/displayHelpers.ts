export interface ModuleDisplayMeta {
  moduleId: string;
  num: string; // "01".."06"
  title: string;
  estimatedMinutes: number;
}

export interface SearchIndexItem {
  title: string;
  subtitle: string;
  kind: 'Módulo' | 'Tema' | 'Trade-off' | 'Reto' | 'Incidente' | 'Fuente';
  href: string;
  keywords: string;
}

export function formatModuleNumber(moduleId: string): string {
  const match = moduleId.match(/^M(\d{2})$/);
  return match ? match[1] : moduleId;
}

export function formatAxisNumber(moduleId: string, axisIndex: number): string {
  return `${formatModuleNumber(moduleId)}.${axisIndex + 1}`;
}

export function estimateModuleMinutes(
  axesCount: number,
  tradeoffCount: number,
  challengeCount: number
): number {
  return axesCount * 7 + tradeoffCount * 4 + challengeCount * 10;
}

export function linkifyCrossModuleNote(
  text: string,
  moduleTitleMap: Record<string, string>
): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped.replace(/\b(M0[1-6])\b/g, (modId) => {
    const num = formatModuleNumber(modId);
    const title = moduleTitleMap[modId];
    const label = title ? `${num} · ${title}` : num;
    return `<a href="/modules/${modId}" class="font-medium text-indigo-600 dark:text-sky-400 hover:underline underline-offset-2">${label}</a>`;
  });
}

export function buildGlobalSearchIndex(
  modules: Array<{
    data: {
      module_id: string;
      title: string;
      goal: string;
      axes: Array<{
        axis_id: string;
        title: string;
        level_1: string;
        level_2: string;
        level_3: string;
      }>;
      tradeoff_cards: Array<{
        card_id: string;
        title: string;
        decision: string;
      }>;
      challenges: Array<{
        challenge_id: string;
        type: string;
        title: string;
      }>;
      incidents?: string[];
      references: Array<{
        id: string;
        title: string;
        citation: string;
      }>;
    };
  }>
): SearchIndexItem[] {
  const items: SearchIndexItem[] = [];

  for (const entry of modules) {
    const d = entry.data;
    const num = formatModuleNumber(d.module_id);
    const modLabel = `${num} · ${d.title}`;

    items.push({
      title: modLabel,
      subtitle: d.goal,
      kind: 'Módulo',
      href: `/modules/${d.module_id}`,
      keywords: `${d.module_id} ${num} ${d.title} ${d.goal}`.toLowerCase(),
    });

    d.axes.forEach((ax, idx) => {
      items.push({
        title: `${formatAxisNumber(d.module_id, idx)} ${ax.title}`,
        subtitle: modLabel,
        kind: 'Tema',
        href: `/modules/${d.module_id}#ejes`,
        keywords: `${ax.axis_id} ${ax.title} ${ax.level_1} ${ax.level_2} ${ax.level_3} ${d.title}`.toLowerCase(),
      });
    });

    for (const card of d.tradeoff_cards) {
      items.push({
        title: card.title,
        subtitle: `${modLabel} · Decisiones`,
        kind: 'Trade-off',
        href: `/modules/${d.module_id}#tradeoffs`,
        keywords: `${card.card_id} ${card.title} ${card.decision} ${d.title}`.toLowerCase(),
      });
    }

    for (const ch of d.challenges) {
      const typeLabel = ch.type === 'post-mortem' ? 'Post-Mortem' : 'ADR';
      items.push({
        title: ch.title,
        subtitle: `${modLabel} · Reto ${typeLabel}`,
        kind: 'Reto',
        href: `/modules/${d.module_id}#retos`,
        keywords: `${ch.challenge_id} ${typeLabel} ${ch.title} ${d.title}`.toLowerCase(),
      });
    }

    for (const inc of d.incidents ?? []) {
      items.push({
        title: inc.replace(/^INC-/, '').replace(/-/g, ' '),
        subtitle: `${modLabel} · Incidente real`,
        kind: 'Incidente',
        href: `/modules/${d.module_id}#casos`,
        keywords: `${inc} ${inc.replace(/-/g, ' ')} ${d.title}`.toLowerCase(),
      });
    }

    for (const ref of d.references) {
      items.push({
        title: ref.title,
        subtitle: `${modLabel} · ${ref.id}`,
        kind: 'Fuente',
        href: `/modules/${d.module_id}#fuentes`,
        keywords: `${ref.id} ${ref.title} ${ref.citation} ${d.title}`.toLowerCase(),
      });
    }
  }

  return items;
}
