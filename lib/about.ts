import type { SourceLocale } from '@/lib/domains/types';

export const REPOSITORY = 'https://github.com/Evangenieur/barometr';

/** Texts of the About page */
export const ABOUT_TEXT: Record<string, Record<SourceLocale, string>> = {
  title: {
    fr: 'Méthodologie & À propos',
    en: 'Methodology & About',
    es: 'Metodología y Acerca de',
  },
  heroDesc: {
    fr: 'Barometr traduit des données socio-économiques mondiales en scores météo lisibles.',
    en: 'Barometr translates global socio-economic data into readable weather scores.',
    es: 'Barometr traduce datos socioeconómicos mundiales en puntuaciones meteorológicas legibles.',
  },
  heroStats: {
    fr: 'Chaque pays est évalué sur {domains} domaines couvrant {indicators} indicateurs, pour un total de {countries} pays couverts.',
    en: 'Each country is evaluated across {domains} domains covering {indicators} indicators, for a total of {countries} countries covered.',
    es: 'Cada país se evalúa en {domains} dominios que cubren {indicators} indicadores, para un total de {countries} países cubiertos.',
  },
  howItWorks: {
    fr: 'Comment ça marche',
    en: 'How it works',
    es: 'Cómo funciona',
  },
  step01Title: {
    fr: 'Données brutes',
    en: 'Raw data',
    es: 'Datos brutos',
  },
  step01Desc: {
    fr: 'Les indicateurs bruts proviennent de sources officielles : IMF, OCDE, OMS, Banque Mondiale, Transparency International, RSF. Les valeurs dont la source publiée n’a pas été retrouvée sont exclues du site et des scores. Les estimations et prévisions du FMI ont leur propre score et n’entrent pas dans le score global, sauf l’inflation, dont le score utilise l’estimation de l’année en cours.',
    en: 'Raw indicators come from official sources: IMF, OECD, WHO, World Bank, Transparency International, RSF. Values we could not trace to a published source are left out of the site and the scores. The IMF estimates and forecasts have their own score and are not part of the global score, except inflation, which is scored on the current-year estimate.',
    es: 'Los indicadores brutos provienen de fuentes oficiales: FMI, OCDE, OMS, Banco Mundial, Transparency International, RSF. Los valores cuya fuente publicada no se ha encontrado quedan fuera del sitio y de las puntuaciones. Las estimaciones y previsiones del FMI tienen su propia puntuación y no forman parte de la global, salvo la inflación, puntuada con la estimación del año en curso.',
  },
  step02Title: {
    fr: 'Scoring linéaire',
    en: 'Linear scoring',
    es: 'Puntuación lineal',
  },
  step02Desc: {
    fr: 'Chaque valeur brute est convertie en score 0–100 via une interpolation linéaire par paliers (excellent → bon → passable → faible → critique).',
    en: 'Each raw value is converted to a 0–100 score via linear interpolation across thresholds (excellent → good → fair → poor → critical).',
    es: 'Cada valor bruto se convierte en una puntuación 0–100 mediante interpolación lineal por umbrales (excelente → bueno → aceptable → bajo → crítico).',
  },
  step03Title: {
    fr: 'Agrégation pondérée',
    en: 'Weighted aggregation',
    es: 'Agregación ponderada',
  },
  step03Desc: {
    fr: "Les scores d'indicateurs sont agrégés en score de domaine selon leur poids relatif, à condition que le pays ait au moins la moitié des données du domaine. Les domaines sont moyennés pour le score global, qui demande au moins 60 % des domaines.",
    en: 'Indicator scores are aggregated into domain scores by their relative weight, provided the country has at least half of the domain’s data. Domains are averaged to produce the global score, which needs at least 60% of the domains.',
    es: 'Las puntuaciones de indicadores se agregan en puntuaciones de dominio según su peso relativo, siempre que el país tenga al menos la mitad de los datos del dominio. Los dominios se promedian para obtener la puntuación global, que requiere al menos el 60 % de los dominios.',
  },
  scoreWeatherTitle: {
    fr: 'Correspondance scores ↔ météo',
    en: 'Score ↔ weather mapping',
    es: 'Correspondencia puntuación ↔ clima',
  },
  thScore: {
    fr: 'Score',
    en: 'Score',
    es: 'Puntuación',
  },
  thWeather: {
    fr: 'Météo',
    en: 'Weather',
    es: 'Clima',
  },
  thLabel: {
    fr: 'Label',
    en: 'Label',
    es: 'Etiqueta',
  },
  thColor: {
    fr: 'Couleur',
    en: 'Color',
    es: 'Color',
  },
  activeDomains: {
    fr: 'Domaines actifs',
    en: 'Active domains',
    es: 'Dominios activos',
  },
  contributionGuide: {
    fr: 'Guide de contribution',
    en: 'Contribution guide',
    es: 'Guía de contribución',
  },
  contributionIntro: {
    fr: "Le projet est open source sur",
    en: 'The project is open source on',
    es: 'El proyecto es open source en',
  },
  contributionCTA: {
    fr: "N'hésitez pas à ouvrir une <pr>Pull Request</pr> pour proposer de nouveaux domaines, corriger des données ou améliorer l'interface.",
    en: 'Feel free to open a <pr>Pull Request</pr> to propose new domains, fix data, or improve the interface.',
    es: 'No dude en abrir una <pr>Pull Request</pr> para proponer nuevos dominios, corregir datos o mejorar la interfaz.',
  },
  contributionOneFile: {
    fr: "Ajouter un nouveau domaine ne nécessite de modifier <strong>qu'un seul fichier</strong> existant :",
    en: 'Adding a new domain only requires modifying <strong>a single existing file</strong>:',
    es: 'Agregar un nuevo dominio solo requiere modificar <strong>un único archivo</strong> existente:',
  },
  step1: {
    fr: 'Forker le dépôt sur',
    en: 'Fork the repository on',
    es: 'Hacer fork del repositorio en',
  },
  step2: {
    fr: 'Créer un dossier',
    en: 'Create a folder',
    es: 'Crear una carpeta',
  },
  step3: {
    fr: 'Exporter un objet',
    en: 'Export a',
    es: 'Exportar un objeto',
  },
  step3detail: {
    fr: 'avec',
    en: 'object with',
    es: 'con',
  },
  step3and: {
    fr: 'et',
    en: 'and',
    es: 'y',
  },
  step4: {
    fr: "Importer le module dans",
    en: 'Import the module in',
    es: 'Importar el módulo en',
  },
  step4detail: {
    fr: "et l'ajouter à",
    en: 'and add it to',
    es: 'y agregarlo a',
  },
  step5: {
    fr: 'Ouvrir une <pr>Pull Request</pr> avec une description des sources de données utilisées',
    en: 'Open a <pr>Pull Request</pr> with a description of the data sources used',
    es: 'Abrir una <pr>Pull Request</pr> con una descripción de las fuentes de datos utilizadas',
  },
  codeExampleLabel: {
    fr: 'Exemple',
    en: 'Example',
    es: 'Ejemplo',
  },
  creditsTitle: {
    fr: 'Crédits & Sources officielles',
    en: 'Credits & Official sources',
    es: 'Créditos y fuentes oficiales',
  },
};

export const CREDITS: Array<{ name: Record<string, string>; url: string }> = [
  { name: { fr: 'Banque mondiale', en: 'World Bank', es: 'Banco Mundial' },              url: 'https://data.worldbank.org' },
  { name: { fr: 'OMS', en: 'WHO', es: 'OMS' },                    url: 'https://www.who.int/data' },
  { name: { fr: 'ONU', en: 'UN', es: 'ONU' },                     url: 'https://population.un.org/wpp/' },
  { name: { fr: 'PNUD', en: 'UNDP', es: 'PNUD' },                 url: 'https://hdr.undp.org/data-center' },
  { name: { en: 'Eurostat' },                    url: 'https://ec.europa.eu/eurostat' },
  { name: { fr: 'OCDE', en: 'OECD', es: 'OCDE' },                  url: 'https://data.oecd.org' },
  { name: { fr: 'FMI', en: 'IMF', es: 'FMI' },                    url: 'https://www.imf.org/en/Data' },
  { name: { en: 'Transparency International' },   url: 'https://www.transparency.org/en/cpi' },
  { name: { fr: 'RSF — Reporters sans frontières', en: 'RSF — Reporters Without Borders', es: 'RSF — Reporteros sin Fronteras' }, url: 'https://rsf.org/en/index' },
  { name: { en: 'International Budget Partnership' }, url: 'https://internationalbudget.org' },
  { name: { en: 'Freedom House' },               url: 'https://freedomhouse.org/report/freedom-world' },
  { name: { en: 'World Happiness Report' },      url: 'https://worldhappiness.report/' },
  { name: { en: 'World Economic Forum' },        url: 'https://www.weforum.org/reports/global-gender-gap-report/' },
  { name: { en: 'Institute for Economics & Peace' }, url: 'https://www.visionofhumanity.org/maps/' },
  { name: { en: 'UCDP' },                        url: 'https://ucdp.uu.se/' },
  { name: { fr: 'OMPI', en: 'WIPO', es: 'OMPI' }, url: 'https://www.wipo.int/global_innovation_index/' },
  { name: { fr: 'UICN', en: 'IUCN', es: 'UICN' }, url: 'https://www.iucnredlist.org/' },
  { name: { en: 'ND-GAIN' },                     url: 'https://gain.nd.edu/our-work/country-index/' },
  { name: { en: 'USGS' },                        url: 'https://www.usgs.gov/data/mineral-commodity-summaries-2026-data-release' },
  { name: { en: 'S&P Global, Trading Economics' }, url: 'https://tradingeconomics.com/country-list/manufacturing-pmi' },
  { name: { en: 'Our World in Data' },           url: 'https://ourworldindata.org' },
  { name: { en: 'Natural Earth GeoJSON' },        url: 'https://github.com/datasets/geo-countries' },
];
