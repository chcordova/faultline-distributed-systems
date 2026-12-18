export type SupportedLocale = 'es' | 'en';

export interface DepthLevelLabel {
  key: 'level_1' | 'level_2' | 'level_3';
  num: '1' | '2' | '3';
  short: string;
  label: string;
  desc: string;
}

export interface LocaleTerminology {
  audienceBadge: string;
  depthLevels: readonly [DepthLevelLabel, DepthLevelLabel, DepthLevelLabel];
  compareAllLabel: string;
  compareAllDesc: string;
}

/**
 * Terminología por idioma:
 * - ES: usa "Senior -> Arquitecto" (familiar y directo en Latinoamérica/España).
 * - EN (futuro /en): usa "Senior -> Staff" + "Core Concepts / Production Craft / Staff Architecture".
 */
export const LOCALE_TERMINOLOGY: Record<SupportedLocale, LocaleTerminology> = {
  es: {
    audienceBadge: 'De Senior a Arquitecto',
    depthLevels: [
      {
        key: 'level_1',
        num: '1',
        short: 'Fundamentos',
        label: 'Fundamentos · Base y criterio de selección',
        desc: 'Comprende qué resuelve cada mecanismo, evita confusiones conceptuales y reconoce cuándo aplicarlo sin sobre-ingeniería.',
      },
      {
        key: 'level_2',
        num: '2',
        short: 'Ingeniería en Producción',
        label: 'Ingeniería en Producción · Operación y trampas reales',
        desc: 'Configura, opera y previene errores sutiles de producción en protocolos, motores de datos, cachés y orquestadores.',
      },
      {
        key: 'level_3',
        num: '3',
        short: 'Arquitectura de Sistemas',
        label: 'Arquitectura de Sistemas · Trade-offs y diseño bajo fallo',
        desc: 'Argumenta ganancias, costos operativos y diseña ante fallos parciales, particiones, lag y bucles metaestables.',
      },
    ],
    compareAllLabel: 'Ver los 3',
    compareAllDesc:
      'Vista comparativa completa: Fundamentos, Ingeniería en Producción y Arquitectura de Sistemas lado a lado.',
  },
  en: {
    audienceBadge: 'From Senior to Staff Architect',
    depthLevels: [
      {
        key: 'level_1',
        num: '1',
        short: 'Core Concepts',
        label: 'Core Concepts · Mental Models & Selection',
        desc: 'Understand how each mechanism works, avoid conceptual traps, and know when it is pertinent versus over-engineering.',
      },
      {
        key: 'level_2',
        num: '2',
        short: 'Production Craft',
        label: 'Production Craft · Senior Pitfalls & Operations',
        desc: 'Configure, operate, and prevent subtle Senior-level failure modes in protocols, storage engines, caches, and orchestrators.',
      },
      {
        key: 'level_3',
        num: '3',
        short: 'Staff Architecture',
        label: 'Staff Architecture · Trade-offs & Design Under Failure',
        desc: 'Reason about gains, operational costs, and design for partial failures, replication lag, partitions, and metastable loops.',
      },
    ],
    compareAllLabel: 'Compare all 3',
    compareAllDesc:
      'Side-by-side comparison of Core Concepts, Production Craft, and Staff Architecture.',
  },
};
