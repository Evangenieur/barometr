import { translate } from '@/lib/i18n/catalog';
import type { Locale, SourceLocale } from '@/lib/domains/types';

export function t(record: Record<string, string>, locale: Locale): string {
  const english = record['en'];
  return record[locale] ?? (english ? translate(english, locale) : undefined) ?? english ?? Object.values(record)[0] ?? '';
}

/** Puts the values in a text's {places} */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (place, key: string) => String(values[key] ?? place));
}

/** Other languages: lib/i18n/catalogs, by the English text. Write a number's place as {n}: word order differs. */
export const UI_LABELS: Record<string, Record<SourceLocale, string>> = {
  globalView:       { fr: 'Vue globale',            en: 'Global view',            es: 'Vista global'            },
  searchPlaceholder:{ fr: 'Rechercher un pays…',    en: 'Search a country…',      es: 'Buscar un país…'         },
  share:            { fr: 'Partager',                en: 'Share',                  es: 'Compartir'               },
  linkCopied:       { fr: 'Lien copié !',            en: 'Link copied!',           es: '¡Enlace copiado!'        },
  about:            { fr: 'À propos',                en: 'About',                  es: 'Acerca de'               },
  close:            { fr: 'Fermer',                  en: 'Close',                  es: 'Cerrar'                  },
  rank:             { fr: 'Rang',                    en: 'Rank',                   es: 'Rango'                   },
  of:               { fr: 'sur',                     en: 'of',                     es: 'de'                      },
  globalScore:      { fr: 'Score global',            en: 'Global score',           es: 'Puntuación global'       },
  worldAvg:         { fr: 'Moyenne mondiale',        en: 'World average',          es: 'Promedio mundial'        },
  domainAvg:        { fr: 'Moyenne domaine',         en: 'Domain average',         es: 'Promedio del dominio'    },
  indicatorAvg:     { fr: 'Moyenne indicateur',      en: 'Indicator average',      es: 'Promedio del indicador'  },
  firstPlace:       { fr: 'Premier du classement',   en: 'First in the ranking',   es: 'Primero de la clasificación' },
  lastPlace:        { fr: 'Dernier du classement',   en: 'Last in the ranking',    es: 'Último de la clasificación'  },
  best:             { fr: 'Meilleur',                en: 'Best',                   es: 'Mejor'                   },
  worst:            { fr: 'Pire',                    en: 'Worst',                  es: 'Peor'                    },
  distribution:     { fr: 'Distribution',            en: 'Distribution',           es: 'Distribución'            },
  fullRanking:      { fr: 'Classement complet',      en: 'Full ranking',           es: 'Clasificación completa'  },
  favorite:         { fr: 'Favori',                  en: 'Favourite',              es: 'Favorito'                },
  favorites:        { fr: 'Favoris',                 en: 'Favourites',             es: 'Favoritos'               },
  showMore:         { fr: 'Voir plus',               en: 'Show more',              es: 'Ver más'                 },
  showLess:         { fr: 'Voir moins',              en: 'Show less',              es: 'Ver menos'               },
  noData:           { fr: 'Sans données',            en: 'No data',                es: 'Sin datos'               },
  estimatedTrend:   { fr: 'Tendance estimée',        en: 'Estimated trend',        es: 'Tendencia estimada'      },
  backToMap:        { fr: '← Retour à la carte',     en: '← Back to map',         es: '← Volver al mapa'       },
  indicators:       { fr: 'Indicateurs',             en: 'Indicators',             es: 'Indicadores'             },
  sources:          { fr: 'Sources',                  en: 'Sources',               es: 'Fuentes'                 },
  notScored:        { fr: 'hors score',              en: 'not scored',            es: 'fuera de la puntuación'  },
  weight:           { fr: 'Poids',                    en: 'Weight',                es: 'Peso'                    },
  copySource:       { fr: 'Copier',                   en: 'Copy',                  es: 'Copiar'                  },
  copied:           { fr: 'Copié !',                  en: 'Copied!',               es: '¡Copiado!'               },
  worldStats:       { fr: 'Statistiques mondiales',   en: 'World statistics',      es: 'Estadísticas mundiales'  },
  domains:          { fr: 'Domaines',                 en: 'Domains',               es: 'Dominios'                },
  menu:             { fr: 'Menu',                     en: 'Menu',                  es: 'Menú'                    },
  observatory:      { fr: 'Observatoire mondial',     en: 'World observatory',     es: 'Observatorio mundial'    },
  noDataAvailable:  { fr: 'Aucune donnée disponible', en: 'No data available',     es: 'No hay datos disponibles'},
  clear:            { fr: 'Effacer',                  en: 'Clear',                 es: 'Borrar'                  },
  trendTitle:       { fr: 'Évolution du score',       en: 'Score change',           es: 'Evolución de la puntuación' },
  trendUp2:         { fr: 'forte amélioration',       en: 'strong improvement',     es: 'fuerte mejora'           },
  trendUp1:         { fr: 'amélioration',             en: 'improvement',            es: 'mejora'                  },
  trendDown1:       { fr: 'dégradation',              en: 'deterioration',          es: 'deterioro'               },
  trendDown2:       { fr: 'forte dégradation',        en: 'sharp deterioration',    es: 'fuerte deterioro'        },
  provisional:      { fr: 'estimation',               en: 'estimate',               es: 'estimación'              },
  growth:           { fr: 'Croissance du PIB (%)',    en: 'GDP growth (%)',         es: 'Crecimiento del PIB (%)' },
  inflation:        { fr: 'Inflation (%)',            en: 'Inflation (%)',          es: 'Inflación (%)'           },
  unemployment:     { fr: 'Chômage (%)',              en: 'Unemployment (%)',       es: 'Desempleo (%)'           },
  debt:             { fr: 'Dette publique (% PIB)',   en: 'Public debt (% GDP)',    es: 'Deuda pública (% PIB)'   },
  balance:          { fr: 'Solde public (% PIB)',     en: 'Budget balance (% GDP)', es: 'Saldo público (% PIB)'   },
  quarterlyGdp:     { fr: 'PIB, évolution trimestrielle (%)', en: 'GDP, quarterly change (%)', es: 'PIB, variación trimestral (%)' },
  value:            { fr: 'Valeur',                  en: 'Value',                  es: 'Valor'                   },
  showAs:           { fr: 'Afficher les indicateurs en', en: 'Show indicators as',  es: 'Mostrar los indicadores en' },
  outlook:          { fr: 'Estimations et prévisions', en: 'Estimates and forecasts', es: 'Estimaciones y previsiones' },
  outlookNote:      { fr: 'Hors score global, sauf l’inflation 2026. e : estimation, p : prévision.', en: 'Not part of the global score, except 2026 inflation. e: estimate, f: forecast.', es: 'Fuera de la puntuación global, salvo la inflación de 2026. e: estimación, p: previsión.' },
  partialData:      { fr: 'données partielles',      en: 'partial data',           es: 'datos parciales'         },
  outlookScore:     { fr: 'Score de conjoncture (/100)', en: 'Outlook score (/100)', es: 'Puntuación de coyuntura (/100)' },
  outlookYear:      { fr: 'Année affichée',          en: 'Year shown',             es: 'Año mostrado'            },
  outlookMap:       { fr: 'Voir la carte et le classement', en: 'See the map and the ranking', es: 'Ver el mapa y la clasificación' },
  actual:           { fr: 'publié',                  en: 'published',              es: 'publicado'               },
  estimate:         { fr: 'estimation',              en: 'estimate',               es: 'estimación'              },
  forecast:         { fr: 'prévision',               en: 'forecast',               es: 'previsión'               },
  language:         { fr: 'Langue',                  en: 'Language',               es: 'Idioma'                  },
  mapLegend:        { fr: 'Légende de la carte',     en: 'Map legend',             es: 'Leyenda del mapa'        },
  score100:         { fr: 'Score / 100',              en: 'Score / 100',            es: 'Puntuación / 100'        },
  timeline:         { fr: 'Évolution dans le temps', en: 'Change over time',       es: 'Evolución en el tiempo'  },
  year:             { fr: 'Année',                   en: 'Year',                   es: 'Año'                     },
  play:             { fr: 'Lire',                    en: 'Play',                   es: 'Reproducir'              },
  pause:            { fr: 'Pause',                   en: 'Pause',                  es: 'Pausa'                   },
  replay:           { fr: 'Rejouer',                 en: 'Replay',                 es: 'Repetir'                 },
  completeOnly:     { fr: 'pays aux données complètes cette année-là', en: 'countries with complete data that year', es: 'países con datos completos ese año' },
  yearlyMean:       { fr: 'Moyennes annuelles, puis dernier chiffre.', en: 'Yearly averages, then the latest figure.', es: 'Medias anuales y último dato.' },
  tenYearMean:      { fr: 'Moyennes sur dix ans.',   en: 'Ten-year averages.',     es: 'Medias de diez años.'    },
  currentPrices:    { fr: 'Prix courants, inflation comprise.', en: 'Current prices, inflation included.', es: 'Precios corrientes, inflación incluida.' },
  globalPast:       { fr: 'Sur {n} domaines suivis depuis {year}', en: 'Based on {n} domains tracked since {year}', es: 'Sobre {n} dominios seguidos desde {year}' },
  globalNow:        { fr: 'Score complet sur {n} domaines · calcul différent', en: 'Full score on {n} domains · different basis', es: 'Puntuación completa sobre {n} dominios · otro cálculo' },
  noHistory:        { fr: 'Pas d’historique comparable', en: 'No comparable history', es: 'Sin historial comparable' },
  historyError:     { fr: 'Historique non chargé',   en: 'History not loaded',     es: 'Historial no cargado'    },
  retry:            { fr: 'Réessayer',                en: 'Try again',              es: 'Reintentar'              },
  latestFigures:    { fr: 'Derniers chiffres publiés', en: 'Latest published figures',  es: 'Últimos datos publicados' },
  loading:          { fr: 'Chargement…',             en: 'Loading…',               es: 'Cargando…'               },
  enlarge:          { fr: 'Agrandir le panneau',     en: 'Enlarge the panel',      es: 'Ampliar el panel'        },
  reduce:           { fr: 'Réduire le panneau',      en: 'Shrink the panel',       es: 'Reducir el panel'        },
  higherBetter:     { fr: '↑ Plus = mieux',           en: '↑ Higher = better',     es: '↑ Mayor = mejor'         },
  lowerBetter:      { fr: '↓ Moins = mieux',          en: '↓ Lower = better',      es: '↓ Menor = mejor'         },
  indicator:        { fr: 'Indicateur',               en: 'Indicator',             es: 'Indicador'               },
  unit:             { fr: 'Unité',                    en: 'Unit',                  es: 'Unidad'                  },
  direction:        { fr: 'Direction',                en: 'Direction',             es: 'Dirección'               },

  // With places to fill
  nCountries:       { fr: '{n} pays',                en: '{n} countries',          es: '{n} países'              },
  nCountriesRanked: { fr: '{n} pays classés',        en: '{n} countries ranked',   es: '{n} países clasificados' },
  nDomains:         { fr: '{n} domaines',            en: '{n} domains',            es: '{n} dominios'            },
  nIndicators:      { fr: '{n} indicateurs',         en: '{n} indicators',         es: '{n} indicadores'         },
  nOlderFigures:    { fr: 'dont {n} sur une valeur antérieure', en: 'including {n} on an earlier figure', es: 'incluidos {n} con un valor anterior' },
  rankOf:           { fr: '{rank} sur {total} pays', en: '{rank} of {total} countries', es: '{rank} de {total} países' },
  rankOfRanked:     { fr: '{rank} sur {total} pays classés', en: '{rank} of {total} countries ranked', es: '{rank} de {total} países clasificados' },
  outOf:            { fr: 'sur {total} pays',        en: 'of {total} countries',   es: 'de {total} países'       },
  dataYears:        { fr: 'Données {years}',         en: 'Data {years}',           es: 'Datos {years}'           },
  noFigureIn:       { fr: 'pas de chiffre en {year}', en: 'no figure in {year}',   es: 'sin dato en {year}'      },
  noResults:        { fr: 'Aucun résultat pour « {query} »', en: 'No results for “{query}”', es: 'Sin resultados para «{query}»' },
  sourceIs:         { fr: 'Source : {name}',         en: 'Source: {name}',         es: 'Fuente: {name}'          },
  trendSince:       { fr: 'précédent : {value}',     en: 'previous: {value}',      es: 'anterior: {value}'       },
  changeFrom:       { fr: '{change} par rapport à {period}', en: '{change} from {period}', es: '{change} respecto a {period}' },
  unchangedFrom:    { fr: 'inchangé par rapport à {period}', en: 'unchanged from {period}', es: 'sin cambios respecto a {period}' },
  quarter:          { fr: 'T{q} {year}',             en: 'Q{q} {year}',            es: 'T{q} {year}'             },

  // Read by screen readers, search engines and social networks
  score:            { fr: 'Score',                   en: 'Score',                  es: 'Puntuación'              },
  actions:          { fr: 'Actions',                 en: 'Actions',                es: 'Acciones'                },
  mapLabel:         { fr: 'Carte du monde interactive', en: 'Interactive world map', es: 'Mapa del mundo interactivo' },
  copyUrl:          { fr: 'Copier l’adresse',        en: 'Copy the address',       es: 'Copiar la dirección'     },
  siteTitle:        { fr: 'Barometr — Observatoire mondial des équilibres socio-économiques', en: 'Barometr — World observatory of socio-economic balances', es: 'Barometr — Observatorio mundial de los equilibrios socioeconómicos' },
  siteDescription:  { fr: 'Explorez et comparez les pays du monde sur des dimensions sociales, économiques et environnementales grâce à des scores météo lisibles.', en: 'Explore and compare the countries of the world on social, economic and environmental dimensions with easy-to-read weather scores.', es: 'Explore y compare los países del mundo en dimensiones sociales, económicas y ambientales con puntuaciones meteorológicas fáciles de leer.' },
};

export function ui(key: keyof typeof UI_LABELS, locale: Locale, values?: Record<string, string | number>): string {
  const label = UI_LABELS[key];
  if (!label) return key;
  return values ? fill(t(label, locale), values) : t(label, locale);
}
