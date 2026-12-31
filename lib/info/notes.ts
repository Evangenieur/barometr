/**
 * What to know before reading an indicator: how its source gets the figure, what it leaves out, and
 * where the scale is Barometr's own choice. Loaded with the information panel only.
 * Other languages: lib/info/catalogs, by the English text.
 */
import { getSeriesInfo, sourceRecord } from '@/lib/history';
import { getOutlookRow } from '@/lib/outlook';
import type { SourceLocale } from '@/lib/domains/types';

export type Text = Record<SourceLocale, string>;

const PERCENTILE: Text = {
  fr: 'Le chiffre est un rang : 70 veut dire que 70 % des pays font moins bien. Il résume des avis d’experts et des enquêtes.',
  en: 'The figure is a rank: 70 means that 70% of countries do worse. It sums up expert opinions and surveys.',
  es: 'La cifra es una posición: 70 significa que el 70 % de los países está peor. Resume opiniones de expertos y encuestas.',
};
const PMI: Text = {
  fr: 'Il compare au mois précédent : 50 veut dire stable, pas moyen. Un pays en crise peut dépasser 50 dès qu’il se redresse.',
  en: 'It compares with the month before: 50 means stable, not average. A country in crisis can pass 50 as soon as it starts to recover.',
  es: 'Compara con el mes anterior: 50 significa estable, no medio. Un país en crisis puede superar 50 en cuanto empieza a recuperarse.',
};

export const INDICATOR_NOTES: Record<string, Text> = {
  life_expectancy: {
    fr: 'Ce n’est pas une prédiction : si la santé s’améliore, un enfant né aujourd’hui vivra plus longtemps.',
    en: 'This is not a prediction: if health improves, a child born today will live longer.',
    es: 'No es una predicción: si la salud mejora, un niño nacido hoy vivirá más tiempo.',
  },
  health_expenditure_gdp: {
    fr: 'Dépenser plus ne veut pas dire être mieux soigné. Les bâtiments et les équipements ne sont pas comptés.',
    en: 'Spending more does not mean better care. Buildings and equipment are not counted.',
    es: 'Gastar más no significa mejor atención. Los edificios y los equipos no se cuentan.',
  },
  hospital_beds: {
    fr: 'Les pays comptent leurs lits différemment. Soigner sans hospitaliser fait aussi baisser ce nombre.',
    en: 'Countries count their beds differently. Treating people without a hospital stay also lowers this number.',
    es: 'Los países cuentan sus camas de forma distinta. Atender sin hospitalizar también reduce esta cifra.',
  },
  uhc_index: {
    fr: 'L’indice dit si les soins essentiels sont assurés, pas ce qu’ils coûtent aux familles.',
    en: 'The index tells whether essential care is provided, not what it costs families.',
    es: 'El índice indica si se presta la atención esencial, no lo que cuesta a las familias.',
  },
  replacement_rate: {
    fr: 'C’est un calcul théorique : la future pension d’un salarié qui débute aujourd’hui, si les règles actuelles ne changent pas.',
    en: 'This is a theoretical calculation: the future pension of an employee starting work today, if the current rules do not change.',
    es: 'Es un cálculo teórico: la futura pensión de un asalariado que empieza hoy, si las reglas actuales no cambian.',
  },
  old_age_dependency: {
    fr: 'Tous les 15-64 ans sont comptés, même ceux qui étudient ou ne travaillent pas.',
    en: 'Everyone aged 15 to 64 is counted, even those who study or do not work.',
    es: 'Se cuenta a todas las personas de 15 a 64 años, incluso a las que estudian o no trabajan.',
  },
  pension_assets_gdp: {
    fr: 'Un chiffre bas n’annonce pas de petites pensions : en France, les cotisations des actifs paient directement l’essentiel des retraites.',
    en: 'A low figure does not mean small pensions: in France, workers’ contributions pay most pensions directly.',
    es: 'Una cifra baja no significa pensiones pequeñas: en Francia, las cotizaciones de los trabajadores pagan directamente la mayor parte de las pensiones.',
  },
  life_satisfaction: {
    fr: 'Moyenne de trois années d’enquête. Chacun note l’ensemble de sa vie, pas son humeur du jour.',
    en: 'Average of three years of surveys. People rate their life as a whole, not their mood of the day.',
    es: 'Media de tres años de encuestas. Cada persona valora su vida en conjunto, no su estado de ánimo del día.',
  },
  working_hours: {
    fr: 'Temps partiel et temps plein sont comptés ensemble. Les sources diffèrent selon les pays : comparez surtout un pays à son passé.',
    en: 'Part-time and full-time work are counted together. Sources differ between countries: compare a country with its own past above all.',
    es: 'El tiempo parcial y el completo se cuentan juntos. Las fuentes difieren según el país: compare sobre todo un país con su pasado.',
  },
  social_support: {
    fr: 'L’estimation est refaite à chaque édition : elle ne se compare pas d’une année à l’autre.',
    en: 'The estimate is redone in each edition: it cannot be compared from one year to the next.',
    es: 'La estimación se rehace en cada edición: no se puede comparar de un año a otro.',
  },
  pisa_score: {
    fr: 'Les jeunes de 15 ans qui ont quitté l’école ne passent pas le test, ce qui peut embellir le score de certains pays.',
    en: '15-year-olds who have left school do not take the test, which can flatter the score of some countries.',
    es: 'Los jóvenes de 15 años que han dejado la escuela no hacen la prueba, lo que puede favorecer la puntuación de algunos países.',
  },
  higher_education_rate: {
    fr: 'Il compte les diplômes, pas leur niveau ni leur utilité au travail.',
    en: 'It counts degrees, not their quality or their use at work.',
    es: 'Cuenta los títulos, no su calidad ni su utilidad en el trabajo.',
  },
  r_and_d_gdp_share: {
    fr: 'Il mesure l’argent dépensé, public et privé, pas les découvertes. Certains pays publient rarement : leur chiffre peut avoir dix ans.',
    en: 'It measures the money spent, public and private, not the discoveries. Some countries rarely publish: their figure can be ten years old.',
    es: 'Mide el dinero gastado, público y privado, no los descubrimientos. Algunos países publican poco: su cifra puede tener diez años.',
  },
  literacy_rate: {
    fr: 'Beaucoup de pays riches suivent moins ce chiffre, car presque tout le monde y sait lire : ils restent souvent sans couleur sur la carte.',
    en: 'Many rich countries track this figure less, as almost everyone there can read: they often stay without colour on the map.',
    es: 'Muchos países ricos siguen menos esta cifra, porque casi todo el mundo sabe leer: a menudo quedan sin color en el mapa.',
  },
  fertility_rate: {
    fr: 'La note maximale commence à 2,1 enfants par femme, à peu près le seuil qui maintient une population. Une fécondité très élevée n’est pas pénalisée.',
    en: 'The top score starts at 2.1 children per woman, roughly the level that keeps a population stable. Very high fertility is not penalised.',
    es: 'La puntuación máxima empieza en 2,1 hijos por mujer, más o menos el nivel que mantiene una población. Una fecundidad muy alta no se penaliza.',
  },
  median_age: {
    fr: 'Barometr note mieux une population jeune : c’est un choix, qui ne dit rien du niveau de vie.',
    en: 'Barometr scores a young population higher: this is a choice, which says nothing about living standards.',
    es: 'Barometr puntúa mejor a una población joven: es una elección, que no dice nada del nivel de vida.',
  },
  urbanization_rate: {
    fr: 'Chaque pays définit lui-même ce qu’est une ville. Barometr note mieux les pays urbanisés : c’est un choix.',
    en: 'Each country decides for itself what a city is. Barometr scores urban countries higher: this is a choice.',
    es: 'Cada país define por sí mismo qué es una ciudad. Barometr puntúa mejor a los países urbanizados: es una elección.',
  },
  population_growth: {
    fr: 'L’immigration compte autant que les naissances. Une croissance très rapide n’est pas pénalisée.',
    en: 'Immigration counts as much as births. Very fast growth is not penalised.',
    es: 'La inmigración cuenta tanto como los nacimientos. Un crecimiento muy rápido no se penaliza.',
  },
  internet_access: {
    fr: 'Une seule connexion en trois mois suffit pour être compté. La qualité du réseau n’est pas mesurée.',
    en: 'Going online once in three months is enough to be counted. The quality of the network is not measured.',
    es: 'Basta con conectarse una vez en tres meses para ser contado. La calidad de la red no se mide.',
  },
  logistics_performance: {
    fr: 'C’est l’avis de professionnels du transport international. La dernière enquête date de fin 2022.',
    en: 'This is the opinion of international transport professionals. The last survey dates from late 2022.',
    es: 'Es la opinión de profesionales del transporte internacional. La última encuesta es de finales de 2022.',
  },
  electricity_access: {
    fr: 'Avoir l’électricité ne dit rien des coupures ni de son prix.',
    en: 'Having electricity says nothing about power cuts or its price.',
    es: 'Tener electricidad no dice nada de los cortes ni de su precio.',
  },
  road_deaths: {
    fr: 'Ce sont des estimations, car tous les décès ne sont pas déclarés. Les derniers chiffres de cette série datent de 2019.',
    en: 'These are estimates, as not all deaths are reported. The latest figures in this series date from 2019.',
    es: 'Son estimaciones, porque no todas las muertes se declaran. Las últimas cifras de esta serie son de 2019.',
  },
  gender_gap_index: {
    fr: 'Il mesure l’écart entre femmes et hommes, pas le niveau de vie des femmes : un pays pauvre peut être bien classé.',
    en: 'It measures the gap between women and men, not women’s living standards: a poor country can rank well.',
    es: 'Mide la brecha entre mujeres y hombres, no el nivel de vida de las mujeres: un país pobre puede estar bien clasificado.',
  },
  women_parliament: {
    fr: 'Dans certains pays, des sièges réservés aux femmes font monter ce chiffre.',
    en: 'In some countries, seats reserved for women raise this figure.',
    es: 'En algunos países, los escaños reservados a las mujeres elevan esta cifra.',
  },
  gender_wage_gap: {
    fr: 'Il compare tous les temps pleins, tous métiers confondus : ce n’est pas l’écart à poste égal.',
    en: 'It compares all full-time workers across all jobs: it is not the gap for the same job.',
    es: 'Compara a todos los trabajadores a tiempo completo, en todos los oficios: no es la brecha en un mismo puesto.',
  },
  gii_index: {
    fr: 'Il réunit la mortalité maternelle, les grossesses adolescentes, les sièges au parlement, les études et l’emploi.',
    en: 'It brings together maternal deaths, teenage pregnancies, seats in parliament, education and employment.',
    es: 'Reúne la mortalidad materna, los embarazos adolescentes, los escaños en el parlamento, los estudios y el empleo.',
  },
  egov_index: {
    fr: 'Il réunit les services en ligne, les réseaux et le niveau d’éducation. Il compare les pays entre eux : une note inchangée ne veut pas dire que rien n’a progressé.',
    en: 'It brings together online services, networks and education levels. It compares countries with each other: an unchanged score does not mean that nothing has improved.',
    es: 'Reúne los servicios en línea, las redes y el nivel educativo. Compara los países entre sí: una puntuación sin cambios no significa que nada haya mejorado.',
  },
  digital_skills: {
    fr: 'Déduit de ce que les gens disent avoir fait en ligne, pas d’un test.',
    en: 'Worked out from what people say they have done online, not from a test.',
    es: 'Se deduce de lo que la gente dice haber hecho en línea, no de una prueba.',
  },
  innovation_index: {
    fr: 'Il réunit des dizaines de mesures. Un pays peut changer de rang quand la méthode évolue, sans avoir changé lui-même.',
    en: 'It brings together dozens of measures. A country can move in the ranking when the method changes, without having changed itself.',
    es: 'Reúne decenas de medidas. Un país puede cambiar de puesto cuando cambia el método, sin haber cambiado él mismo.',
  },
  cci_index: {
    fr: '100 est la moyenne de long terme de chaque pays : le chiffre compare un pays à son passé plus qu’à ses voisins.',
    en: '100 is each country’s long-term average: the figure compares a country with its past more than with its neighbours.',
    es: '100 es la media a largo plazo de cada país: la cifra compara un país con su pasado más que con sus vecinos.',
  },
  consumer_spending_growth: {
    fr: 'La hausse des prix est retirée. Un rebond après une crise peut donner un chiffre très haut.',
    en: 'Price rises are taken out. A rebound after a crisis can give a very high figure.',
    es: 'Se descuenta la subida de precios. Un repunte tras una crisis puede dar una cifra muy alta.',
  },
  housing_cost_ratio: {
    fr: 'C’est la valeur du milieu : la moitié des habitants y consacre une part plus grande. Pour les propriétaires, elle compte les charges et les intérêts de l’emprunt.',
    en: 'This is the middle value: half of the people spend a larger share. For owners, it counts the charges and the interest on the mortgage.',
    es: 'Es el valor central: la mitad de la población dedica una parte mayor. Para los propietarios, cuenta los gastos y los intereses de la hipoteca.',
  },
  gini_coefficient: {
    fr: 'Selon les pays, l’enquête porte sur les revenus ou sur les dépenses, où les écarts paraissent plus faibles.',
    en: 'Depending on the country, the survey covers income or spending, where gaps look smaller.',
    es: 'Según el país, la encuesta mide los ingresos o los gastos, donde las diferencias parecen menores.',
  },
  median_income: {
    fr: 'La moitié de la population vit avec moins. Selon les pays, l’enquête porte sur les revenus ou sur les dépenses.',
    en: 'Half of the population lives on less. Depending on the country, the survey covers income or spending.',
    es: 'La mitad de la población vive con menos. Según el país, la encuesta mide los ingresos o los gastos.',
  },
  energy_poverty_rate: {
    fr: 'C’est la réponse des ménages à une question, pas une mesure de température.',
    en: 'This is what households answer to a question, not a temperature reading.',
    es: 'Es la respuesta de los hogares a una pregunta, no una medición de temperatura.',
  },
  public_debt_gdp: {
    fr: 'Dette brute : ce que l’État possède n’est pas déduit.',
    en: 'Gross debt: what the state owns is not deducted.',
    es: 'Deuda bruta: no se descuenta lo que posee el Estado.',
  },
  tax_burden_gdp: {
    fr: 'Barometr note mieux des prélèvements bas : c’est un choix, qui ignore les services payés en retour.',
    en: 'Barometr scores low taxes higher: this is a choice, which ignores the services they pay for.',
    es: 'Barometr puntúa mejor unos impuestos bajos: es una elección, que ignora los servicios que financian.',
  },
  public_expenditure_gdp: {
    fr: 'La couleur dit combien un pays dépense, pas s’il fait mieux. Un petit PIB gonfle le chiffre : la guerre en Ukraine, ou le pétrole du Timor oriental, que son PIB ne compte pas. Pour certains pays, la dernière année est encore une estimation du FMI.',
    en: 'The colour tells how much a country spends, not whether it does better. A small GDP inflates the figure: war in Ukraine, or oil in Timor-Leste, which its GDP leaves out. For some countries, the latest year is still an IMF estimate.',
    es: 'El color indica cuánto gasta un país, no si lo hace mejor. Un PIB pequeño infla la cifra: la guerra en Ucrania, o el petróleo de Timor Oriental, que su PIB no cuenta. Para algunos países, el último año es todavía una estimación del FMI.',
  },
  budget_balance_gdp: {
    fr: 'Une seule année peut tromper : une crise ou une recette exceptionnelle suffit à le faire bouger.',
    en: 'A single year can mislead: a crisis or a one-off revenue is enough to move it.',
    es: 'Un solo año puede engañar: una crisis o un ingreso excepcional basta para moverlo.',
  },
  fiscal_space_index: {
    fr: 'C’est un avis sur le risque de ne pas être remboursé, pas une mesure de la richesse du pays.',
    en: 'This is an opinion on the risk of not being repaid, not a measure of the country’s wealth.',
    es: 'Es una opinión sobre el riesgo de impago, no una medida de la riqueza del país.',
  },
  gdp_per_capita: {
    fr: 'C’est une moyenne, qui ne dit rien du partage. Les multinationales la gonflent dans certains pays, comme l’Irlande.',
    en: 'This is an average, which says nothing about how it is shared. Multinationals inflate it in some countries, such as Ireland.',
    es: 'Es una media, que no dice nada del reparto. Las multinacionales la inflan en algunos países, como Irlanda.',
  },
  employment_rate: {
    fr: 'Une petite activité agricole ou informelle compte comme un emploi : dans les pays pauvres, un taux haut veut souvent dire que personne ne peut se passer de travailler. Une population âgée le fait baisser.',
    en: 'Small-scale farming or informal work counts as a job: in poor countries, a high rate often means that nobody can afford not to work. An ageing population lowers it.',
    es: 'Una pequeña actividad agrícola o informal cuenta como empleo: en los países pobres, una tasa alta suele significar que nadie puede permitirse no trabajar. Una población envejecida la hace bajar.',
  },
  unemployment_rate: {
    fr: 'Ceux qui ne cherchent pas d’emploi ne sont pas comptés. Un chiffre bas ne dit rien des revenus ni du niveau de vie.',
    en: 'People who are not looking for a job are not counted. A low figure says nothing about income or living standards.',
    es: 'Quienes no buscan empleo no se cuentan. Una cifra baja no dice nada de los ingresos ni del nivel de vida.',
  },
  services_share: {
    fr: 'Barometr note mieux une économie tournée vers les services : c’est un choix, pas un jugement de la source.',
    en: 'Barometr scores an economy based on services higher: this is a choice, not a judgement by the source.',
    es: 'Barometr puntúa mejor una economía orientada a los servicios: es una elección, no un juicio de la fuente.',
  },
  national_savings_gdp: {
    fr: 'Ce n’est pas l’épargne des ménages seuls. Une épargne très haute peut venir du pétrole ou d’une consommation trop faible, et la Banque mondiale et le FMI divergent parfois : les trois pays où l’écart dépasse 20 points restent sans chiffre.',
    en: 'This is not household savings alone. Very high savings can come from oil or from consumption that is too low, and the World Bank and the IMF sometimes disagree: the three countries where the gap exceeds 20 points are left blank.',
    es: 'No es solo el ahorro de los hogares. Un ahorro muy alto puede venir del petróleo o de un consumo demasiado bajo, y el Banco Mundial y el FMI a veces discrepan: los tres países donde la diferencia supera 20 puntos quedan sin cifra.',
  },
  manufacturing_share: {
    fr: 'Barometr note mieux une industrie forte : c’est un choix, pas un jugement de la source.',
    en: 'Barometr scores a strong industry higher: this is a choice, not a judgement by the source.',
    es: 'Barometr puntúa mejor una industria fuerte: es una elección, no un juicio de la fuente.',
  },
  energy_import_dependence: {
    fr: 'Les pays qui exportent plus d’énergie qu’ils n’en importent sont ramenés à zéro.',
    en: 'Countries that export more energy than they import are set to zero.',
    es: 'Los países que exportan más energía de la que importan se fijan en cero.',
  },
  food_insecurity: {
    fr: 'Repose sur les réponses des habitants. « Modérée » veut dire que la qualité des repas baisse, faute de moyens.',
    en: 'Based on people’s answers. “Moderate” means that the quality of meals drops for lack of money.',
    es: 'Se basa en las respuestas de los habitantes. «Moderada» significa que la calidad de las comidas baja por falta de medios.',
  },
  critical_mineral_reserves: {
    fr: 'Une réserve est ce qu’il est rentable d’extraire aujourd’hui : elle change avec les prix et les découvertes.',
    en: 'A reserve is what is worth extracting today: it changes with prices and discoveries.',
    es: 'Una reserva es lo que hoy resulta rentable extraer: cambia con los precios y los descubrimientos.',
  },
  commodity_export_ratio: {
    fr: 'Barometr note mieux les pays qui en exportent beaucoup : c’est un choix, pas un jugement de la source.',
    en: 'Barometr scores countries that export a lot of them higher: this is a choice, not a judgement by the source.',
    es: 'Barometr puntúa mejor a los países que exportan muchas: es una elección, no un juicio de la fuente.',
  },
  epu_index: {
    fr: 'Il compte des articles de presse : il dit ce que les journaux écrivent, pas l’état réel de l’économie.',
    en: 'It counts press articles: it tells what newspapers write, not the real state of the economy.',
    es: 'Cuenta artículos de prensa: indica lo que escriben los periódicos, no el estado real de la economía.',
  },
  wui_index: {
    fr: 'Tous les rapports viennent d’un seul éditeur, et le mot compte autant quelle que soit la cause.',
    en: 'All the reports come from a single publisher, and the word counts the same whatever the cause.',
    es: 'Todos los informes proceden de una sola editorial, y la palabra cuenta igual sea cual sea la causa.',
  },
  pmi_manufacturing: PMI,
  pmi_services: PMI,
  cpi_annual: {
    fr: 'Le chiffre de l’année en cours est une estimation, qui sera révisée. Jusqu’à 2 %, la note est maximale, même quand les prix baissent.',
    en: 'The figure for the current year is an estimate, which will be revised. Up to 2%, the score is the highest, even when prices fall.',
    es: 'La cifra del año en curso es una estimación, que se revisará. Hasta el 2 %, la puntuación es máxima, incluso cuando los precios bajan.',
  },
  food_inflation: {
    fr: 'Quand ce chiffre baisse mais reste au-dessus de zéro, les prix ne reculent pas : ils montent moins vite.',
    en: 'When this figure falls but stays above zero, prices do not go down: they rise more slowly.',
    es: 'Cuando esta cifra baja pero sigue por encima de cero, los precios no retroceden: suben más despacio.',
  },
  cpi_score: {
    fr: 'Il mesure l’avis d’experts et de dirigeants d’entreprise, pas le nombre d’affaires de corruption.',
    en: 'It measures the opinion of experts and business leaders, not the number of corruption cases.',
    es: 'Mide la opinión de expertos y directivos de empresas, no el número de casos de corrupción.',
  },
  press_freedom: {
    fr: 'Il réunit un questionnaire à des spécialistes et le décompte des violences contre les journalistes.',
    en: 'It brings together a questionnaire to specialists and a count of abuses against journalists.',
    es: 'Reúne un cuestionario a especialistas y el recuento de abusos contra periodistas.',
  },
  budget_transparency: {
    fr: 'Il dit si les documents du budget sont publiés, à temps et complets, pas si l’argent est bien dépensé.',
    en: 'It tells whether budget documents are published, on time and complete, not whether the money is well spent.',
    es: 'Indica si los documentos del presupuesto se publican, a tiempo y completos, no si el dinero se gasta bien.',
  },
  homicide_rate: {
    fr: 'Les morts de la guerre n’y figurent pas. Les pays enregistrent les homicides avec plus ou moins de soin.',
    en: 'War deaths are not included. Some countries record homicides more carefully than others.',
    es: 'Las muertes de guerra no se incluyen. Unos países registran los homicidios con más cuidado que otros.',
  },
  rule_of_law: PERCENTILE,
  political_stability: PERCENTILE,
  global_peace_index: {
    fr: 'Il réunit 23 mesures, dont les dépenses militaires et les conflits à l’étranger : un pays sûr pour ses habitants peut y perdre des places.',
    en: 'It brings together 23 measures, including military spending and conflicts abroad: a country that is safe for its people can lose places.',
    es: 'Reúne 23 medidas, incluidos el gasto militar y los conflictos en el exterior: un país seguro para sus habitantes puede perder puestos.',
  },
  gpr_index: {
    fr: 'Il compte des articles, pas des événements : un conflit oublié des journaux y passe inaperçu.',
    en: 'It counts articles, not events: a conflict that newspapers overlook goes unnoticed.',
    es: 'Cuenta artículos, no hechos: un conflicto olvidado por los periódicos pasa desapercibido.',
  },
  conflict_death_rate: {
    fr: 'Les morts dues à la faim ou au manque de soins pendant une guerre ne sont pas comptées.',
    en: 'Deaths from hunger or lack of care during a war are not counted.',
    es: 'Las muertes por hambre o falta de atención médica durante una guerra no se cuentan.',
  },
  freedom_score: {
    fr: 'La note est donnée par des analystes, à partir de 25 questions. C’est un jugement argumenté, pas une mesure.',
    en: 'The score is given by analysts, from 25 questions. It is a reasoned judgement, not a measurement.',
    es: 'La puntuación la dan analistas, a partir de 25 preguntas. Es un juicio argumentado, no una medición.',
  },
  co2_per_capita: {
    fr: 'Il compte ce qui est émis dans le pays, pas ce que ses habitants consomment : les produits importés n’y sont pas.',
    en: 'It counts what is emitted in the country, not what its people consume: imported goods are left out.',
    es: 'Cuenta lo que se emite en el país, no lo que consumen sus habitantes: los productos importados no se incluyen.',
  },
  renewables_share: {
    fr: 'Il ne concerne que l’électricité, pas les transports ni le chauffage. Le nucléaire n’est pas compté comme renouvelable.',
    en: 'It covers electricity only, not transport or heating. Nuclear power is not counted as renewable.',
    es: 'Solo abarca la electricidad, no el transporte ni la calefacción. La energía nuclear no se cuenta como renovable.',
  },
  forest_coverage: {
    fr: 'Les plantations d’arbres pour le bois sont comptées, pas les vergers ni les parcs des villes.',
    en: 'Trees planted for timber are counted, but not orchards or city parks.',
    es: 'Se cuentan los árboles plantados para madera, pero no los huertos frutales ni los parques urbanos.',
  },
  pm25_exposure: {
    fr: 'Ce sont des estimations, plus précises là où il y a des capteurs. Le sable du désert compte aussi.',
    en: 'These are estimates, more precise where there are sensors. Desert dust counts too.',
    es: 'Son estimaciones, más precisas donde hay sensores. El polvo del desierto también cuenta.',
  },
  safe_water_access: {
    fr: 'C’est plus exigeant qu’un simple accès : l’eau doit être chez soi, disponible au besoin et sans contamination.',
    en: 'This is stricter than simple access: water must be at home, available when needed and free from contamination.',
    es: 'Es más exigente que el simple acceso: el agua debe estar en casa, disponible cuando se necesita y sin contaminación.',
  },
  water_stress: {
    fr: 'Au-delà de 100 %, un pays prélève plus que ce qui se renouvelle : il vide ses nappes ou réutilise une eau déjà prélevée.',
    en: 'Above 100%, a country withdraws more than what is renewed: it drains its groundwater or reuses water already withdrawn.',
    es: 'Por encima del 100 %, un país extrae más de lo que se renueva: vacía sus acuíferos o reutiliza agua ya extraída.',
  },
  red_list_index: {
    fr: 'Il ne suit que les groupes dont toutes les espèces ont été évaluées au moins deux fois, comme les oiseaux, les mammifères et les amphibiens.',
    en: 'It only follows groups in which every species has been assessed at least twice, such as birds, mammals and amphibians.',
    es: 'Solo sigue a los grupos en los que todas las especies se han evaluado al menos dos veces, como las aves, los mamíferos y los anfibios.',
  },
  protected_areas: {
    fr: 'Il dit ce que la loi protège, pas si la protection est réelle sur le terrain.',
    en: 'It tells what the law protects, not whether the protection is real on the ground.',
    es: 'Indica lo que protege la ley, no si la protección es real sobre el terreno.',
  },
  nd_gain_readiness: {
    fr: 'Il résume l’économie, les institutions et la société d’un pays, pas les travaux déjà engagés.',
    en: 'It sums up a country’s economy, institutions and society, not the work already under way.',
    es: 'Resume la economía, las instituciones y la sociedad de un país, no las obras ya iniciadas.',
  },
  climate_vulnerability: {
    fr: 'Le climat ne fait pas tout : l’alimentation, l’eau, la santé, l’habitat et les infrastructures comptent aussi.',
    en: 'Climate is not everything: food, water, health, housing and infrastructure count too.',
    es: 'El clima no lo es todo: también cuentan la alimentación, el agua, la salud, la vivienda y las infraestructuras.',
  },
  natural_disaster_deaths: {
    fr: 'Une seule grande catastrophe peut peser sur dix ans. Les derniers chiffres s’arrêtent en 2021.',
    en: 'A single major disaster can weigh on ten years. The latest figures stop in 2021.',
    es: 'Una sola gran catástrofe puede pesar durante diez años. Las últimas cifras llegan hasta 2021.',
  },
};

/** The estimates and forecasts carry the description of their year; this says what each row measures */
const GROWTH: Text = {
  fr: 'Variation de ce que le pays produit en un an, hausse des prix retirée.',
  en: 'Change over a year in what the country produces, with price rises taken out.',
  es: 'Variación en un año de lo que produce el país, descontada la subida de precios.',
};
const GROWTH_NOTE: Text = {
  fr: 'C’est la production de tout le pays : si la population augmente aussi, la part de chacun peut stagner.',
  en: 'This is the output of the whole country: if the population grows too, each person’s share can stand still.',
  es: 'Es la producción de todo el país: si la población también crece, la parte de cada persona puede estancarse.',
};
export const OUTLOOK_TEXTS = [GROWTH, GROWTH_NOTE];

/** Published indicator that measures the same thing as a row of the outlook */
const SAME_AS = { inflation: 'cpi_annual', unemployment: 'unemployment_rate', debt: 'public_debt_gdp', balance: 'budget_balance_gdp' } as const;

export function outlookTwin(indicatorId: string): string | undefined {
  const row = getOutlookRow(indicatorId);
  return row && row !== 'growth' ? SAME_AS[row] : undefined;
}

export const outlookMeasure = (indicatorId: string): Text | undefined => (getOutlookRow(indicatorId) === 'growth' ? GROWTH : undefined);

export function noteFor(indicatorId: string): Text | undefined {
  const row = getOutlookRow(indicatorId);
  if (row === 'growth') return GROWTH_NOTE;
  return INDICATOR_NOTES[outlookTwin(indicatorId) ?? indicatorId];
}

interface Publisher { name: Record<string, string>; url: string }

const OECD = { fr: 'OCDE', en: 'OECD', es: 'OCDE' };

/** Publisher of the indicators without a yearly series (the others: lib/data/history-index.json) */
const PUBLISHERS: Record<string, Publisher> = {
  replacement_rate: { name: OECD, url: 'https://www.oecd.org/pensions/pensionsat-a-glance.htm' },
  social_support: { name: { en: 'World Happiness Report' }, url: 'https://worldhappiness.report/' },
  gender_gap_index: { name: { en: 'World Economic Forum' }, url: 'https://www.weforum.org/reports/global-gender-gap-report/' },
  egov_index: { name: { fr: 'ONU', en: 'UN', es: 'ONU' }, url: 'https://publicadministration.un.org/egovkb/' },
  innovation_index: { name: { fr: 'OMPI', en: 'WIPO', es: 'OMPI' }, url: 'https://www.wipo.int/global_innovation_index/' },
  critical_mineral_reserves: { name: { en: 'USGS' }, url: 'https://www.usgs.gov/data/mineral-commodity-summaries-2026-data-release' },
  pmi_manufacturing: { name: { en: 'S&P Global, Trading Economics' }, url: 'https://tradingeconomics.com/country-list/manufacturing-pmi' },
  pmi_services: { name: { en: 'S&P Global, Trading Economics' }, url: 'https://tradingeconomics.com/country-list/services-pmi' },
  press_freedom: { name: { fr: 'RSF', en: 'Reporters Without Borders', es: 'RSF' }, url: 'https://rsf.org/en/index' },
  budget_transparency: { name: { en: 'International Budget Partnership' }, url: 'https://internationalbudget.org/open-budget-survey' },
  global_peace_index: { name: { en: 'Institute for Economics & Peace' }, url: 'https://www.visionofhumanity.org/maps/' },
};
const OUTLOOK_PUBLISHER: Publisher = { name: { fr: 'FMI', en: 'IMF', es: 'FMI' }, url: 'https://www.imf.org/external/datamapper/datasets/WEO' };
export const PUBLISHER_NAMES = Object.values(PUBLISHERS).map(({ name }) => name);

export function publisherOf(indicatorId: string): Publisher | undefined {
  if (getOutlookRow(indicatorId)) return OUTLOOK_PUBLISHER;
  const series = getSeriesInfo(indicatorId);
  return series ? { name: sourceRecord(series.source), url: series.url } : PUBLISHERS[indicatorId];
}
