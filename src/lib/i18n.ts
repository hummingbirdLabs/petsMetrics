import zhContent from '@/data/zh/content.json';
import zhSpeciesNames from '@/data/zh/species-names.json';
import zhSpeciesSummaries from '@/data/zh/species-summaries.json';
import type { City, FieldNotes, Park, Species, SpeciesGroup } from './types';
import { MONTHS, displayName } from './data';

export type Locale = 'en' | 'zh';

export const LOCALES: readonly Locale[] = ['en', 'zh'];
export const DEFAULT_LOCALE: Locale = 'en';

/** Prefix a root-relative path with the locale. English stays unprefixed. */
export function localePath(locale: Locale, path = '/'): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (locale === 'en') return clean;
  return clean === '/' ? '/zh/' : `/zh${clean}`;
}

export function stripLocale(pathname: string): { locale: Locale; path: string } {
  if (pathname === '/zh' || pathname.startsWith('/zh/')) {
    const rest = pathname.slice(3);
    return { locale: 'zh', path: rest.startsWith('/') ? rest : `/${rest}` };
  }
  return { locale: 'en', path: pathname || '/' };
}

/** hreflang map shared by every page's `alternates`. */
export function languageAlternates(path: string): Record<string, string> {
  return {
    en: path,
    'zh-CN': localePath('zh', path),
    'x-default': path,
  };
}

interface ContentCity {
  name: string;
  intro: string;
}

interface ContentPark {
  name: string;
  habitat: string;
  blurb: string;
}

const zhCities = zhContent.cities as Record<string, ContentCity>;
const zhParks = zhContent.parks as Record<string, ContentPark>;
const zhCountries = zhContent.countries as Record<string, string>;
const zhFieldNotes = zhContent.fieldNotes as Record<string, FieldNotes>;
const zhNames = zhSpeciesNames as Record<string, { chinese?: string }>;
const zhSummaries = zhSpeciesSummaries as Record<string, string>;

const en = {
  nav: {
    cities: 'Cities',
    thisMonth: 'This month',
    search: 'Search',
    about: 'About',
    language: 'Language',
  },
  common: {
    cities: 'Cities',
    city: 'City',
    species: 'Species',
    records: 'Records',
    parks: 'Parks',
    bestMonths: 'Best months',
    greenSpaces: 'Green spaces',
    home: 'Home',
    month: 'Month',
    place: 'Place',
    inSeason: 'In season now',
    currentMonth: 'current month',
    siteName: 'City Nature Handbook',
  },
  months: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ],
  monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  groups: {
    Birds: 'Birds',
    Plants: 'Plants',
    Insects: 'Insects',
    Mammals: 'Mammals',
    'Other wildlife': 'Other wildlife',
  } as Record<SpeciesGroup, string>,
  seasons: {
    peak: 'Peak season',
    good: 'Good chance',
    possible: 'Possible',
    quiet: 'Quiet',
  },
  footer: {
    description:
      'Field guides to the wildlife of the world’s cities. Built from open observation data, so you can see what is living on your street.',
    dataRefreshed: 'Data refreshed {date}',
    explore: 'Explore',
    allCities: 'All cities',
    whatsInSeason: 'What’s in season',
    aboutProject: 'About the project',
    dataCredits: 'Data & credits',
    gbif: 'GBIF occurrence records',
    inat: 'iNaturalist photos & summaries',
    osm: 'OpenStreetMap',
    privacy: 'Privacy',
    terms: 'Terms',
    disclaimer:
      'Species names and descriptions are adapted from Wikipedia and iNaturalist contributors (CC BY-SA). Photos are used under the licence shown on each image. Occurrence records are provided by GBIF contributors. This guide is for observation only — never disturb wildlife or pick plants.',
  },
  home: {
    eyebrow: 'Urban field guides · {count} cities',
    title1: 'Know what you’re ',
    titleEm: 'walking past',
    title2: '.',
    body:
      'Every city has a wild side. These guides turn millions of public observations into something simple: what is in season this month, where to find it, and how to recognise it.',
    ctaCities: 'Explore the cities',
    ctaSeason: 'What’s in season',
    statSpecies: 'Species',
    statRecords: 'Records reviewed',
    statGreen: 'Green spaces',
    chooseCity: 'Choose a city',
    citiesTitle: 'Every city has its own wild.',
    allCities: 'All cities',
    cityMeta: '{species} species · best in {months}',
    howItWorks: 'How it works',
    howTitle: 'Pick a city. Check the month. Go outside.',
    step1Title: 'Choose where you are',
    step1Body:
      'Each guide covers a single city, so the species list reflects what actually lives around you — not a continent-sized field guide.',
    step2Title: 'See what’s active in {month}',
    step2Body:
      'Every species carries a month-by-month activity curve built from real observation records. No guesswork about timing.',
    step3Title: 'Go and look',
    step3Body:
      'Each entry points to the parks and habitats where the species is most often recorded, plus what to look for.',
    openDataEyebrow: 'Open data, real observations',
    openDataTitle: 'Built on {records} records from people who looked.',
    openDataBody:
      'Occurrence data comes from GBIF, the global biodiversity database. Photos and species summaries come from iNaturalist contributors. Every image carries the licence and credit of the person who made it.',
    readMethod: 'Read the method',
    startExploring: 'Start exploring',
  },
  cities: {
    eyebrow: 'The handbook',
    title: 'Pick the city you’re standing in.',
    body:
      'Each guide is built from local observation records, so the species list reflects what is actually recorded around you — not a continent-sized field guide.',
  },
  city: {
    seasonTitle: 'What to look for in {month}',
    fullMonth: 'Full {month} guide',
    handbook: 'The handbook',
    everything: 'Everything else you can meet here',
    allGroup: 'All {group} →',
    whereToGo: 'Where to go',
    greenSpaces: '{count} green spaces',
    speciesRecorded: '{count} species recorded nearby',
    monthByMonth: 'Month by month',
    speciesGroupsAria: 'Species groups',
  },
  month: {
    title: 'What to see in {city} in {month}',
    best: 'one of the best months',
    quieter: 'a quieter month',
    outdoors: '{month} is {which} to be outside in {city}.',
    tail:
      'These are the species most often recorded at this time of year, ranked by recent observation activity.',
    print: 'Print this checklist',
    whereThisMonth: 'Where to go this month',
    threePlaces: 'Three places worth the walk.',
    parksBody:
      'These parks and reserves hold the densest recent records for the species above. Check opening hours before you travel.',
    speciesCount: '{count} species',
    seeAll: 'See all {city} species',
  },
  species: {
    family: 'Family',
    order: 'Order',
    size: 'Size',
    status: 'Status',
    records: 'Records',
    peak: 'Peak',
    statusLine: '{means} in {place}',
    moreCity: 'More {city} wildlife',
    wikipedia: 'Read on Wikipedia',
    recogniseEyebrow: 'How to recognise',
    recogniseTitle: 'What you are looking at',
    typicalSize: 'Typical size: {size}',
    habitatEyebrow: 'Habitat & behaviour',
    habitatTitle: 'Where it lives',
    behaviourTitle: 'How it behaves',
    dietEyebrow: 'Diet & timing',
    dietTitle: 'What it eats',
    timeTitle: 'When to look',
    tipEyebrow: 'Field tip',
    seasonEyebrow: 'Seasonality',
    seasonTitle: 'When it shows up',
    seasonNow: '{month}: {label}',
    axisStart: 'Jan',
    axisEnd: 'Dec',
    whereEyebrow: 'Where to look',
    whereTitle: 'Places with recent records',
    sites: '{count} sites',
    noParks:
      'This species is recorded across {city}, but not consistently inside the parks we track. Try the nearest green space with similar habitat.',
    confuseEyebrow: 'Easy to confuse with',
    confuseTitle: 'Similar species in {city}',
    alsoEyebrow: 'Also recorded in',
    alsoTitle: 'The same species elsewhere',
    recordsPeak: '{records} records · peak {months}',
    sourcesEyebrow: 'Sources',
    sourcesBody:
      'Occurrence counts and seasonality are derived from GBIF records (2018–2026). Description adapted from Wikipedia via iNaturalist, licensed CC BY-SA. Photo credits appear under each image. Native or introduced status comes from iNaturalist regional checklists. Species pages are for observation only — never disturb wildlife.',
    summaryNote: '',
    zhWiki: '',
    faqEyebrow: 'Questions',
    faqWhereQ: 'Where can I see {name} in {city}?',
    faqWhereA: '{name} has recent records at {parks}. Check each park page for habitat notes and access.',
    faqWhereNoParkA:
      '{name} is recorded across {city}, but not consistently inside the parks tracked here. Try a green space with similar habitat.',
    faqWhenQ: 'When is the best time to see {name} in {city}?',
    faqWhenA: 'Records peak in {months}. In {month}, activity is rated “{label}”.',
  },
  park: {
    openOsm: 'Open in OpenStreetMap',
    backTo: 'Back to {city}',
    latitude: 'Latitude',
    longitude: 'Longitude',
    recordedHere: 'Recorded here',
    nearbyTitle: 'What people have seen nearby',
    nearbyBody:
      'Based on recent public observations within roughly {radius}. Use it as a starting point, not a checklist.',
    radius: '1–3 km',
    otherPlaces: 'Other places in {city}',
    allParks: 'All parks',
    mapOf: 'Map of {name}',
    mapCredit: 'Map data © OpenStreetMap contributors.',
  },
  group: {
    noneTitle: 'No {group} recorded yet',
    noneBody:
      'This group has not been added for {city}. The full city guide covers everything recorded so far.',
    backTo: 'Back to {city}',
    eyebrow: '{city} · {count} species',
    title: '{group} of {city}',
    intro:
      'Every species in this group, built from public observation records — ranked by how often they are seen, with the months that give you the best chance.',
    inMonth: 'In {month}',
    monthInCity: '{month} in {city}',
    fullCityGuide: 'Full city guide',
    seasonTitle: '{group} to look for in {month}',
    ranked: 'Ranked by observed activity this month, not by rarity.',
    quiet: 'A quiet month for this group. The list below covers the whole year.',
    fullList: 'The full list',
    allInCity: 'All {group} in {city}',
    otherGroups: 'Other groups',
    currentMonthNote: 'Current month: {month}. {count} species indexed for {city}.',
  },
  thisMonth: {
    eyebrow: 'Right now',
    title: 'What’s in season in {month}.',
    body:
      'A cross-city shortlist, ranked by how often each species is recorded in {month}. Pick your city for the full monthly guide.',
    fullGuide: 'Full guide',
    footnote: 'Month pages are built from real observation records, not a calendar.',
    browse: 'Browse all cities',
  },
  search: {
    eyebrow: 'Search',
    title: 'Find what you are looking for.',
    body:
      'Every species, park and monthly guide is indexed. Search by common name, scientific name, place or month.',
    label: 'Search species, places and months',
    placeholder: 'Try: robin, Central Park, April…',
    loading: 'Loading index…',
    error: 'Search index could not be loaded.',
    results: '{count}{plus} results',
    indexed: '{count} entries indexed',
    nothing:
      'Nothing matched “{query}”. Try a common name, a scientific name, a park or a month.',
    browseCities: 'Browse cities',
    season: 'What is in season',
    howData: 'How the data works',
    types: { city: 'City', month: 'Month', species: 'Species', park: 'Place' },
  },
  print: {
    back: '← Back to the {month} guide',
    print: 'Print this checklist',
    header: 'City Nature Handbook · Field checklist',
    subtitle: 'Species most often recorded at this time of year. Tick what you see.',
    dataUpdated: 'Data updated {date} · {count} species',
    whereToGo: 'Where to go',
    footer:
      'Occurrence data: GBIF (2018–2026). Species information and photos: iNaturalist contributors (CC BY-SA / CC0 / CC BY). For observation only — never disturb wildlife or pick plants.',
  },
};

type Dictionary = typeof en;

const zh: Dictionary = {
  nav: {
    cities: '城市',
    thisMonth: '本月',
    search: '搜索',
    about: '关于',
    language: '语言',
  },
  common: {
    cities: '城市',
    city: '城市',
    species: '物种',
    records: '观测记录',
    parks: '公园',
    bestMonths: '最佳月份',
    greenSpaces: '绿地',
    home: '首页',
    month: '月份',
    place: '地点',
    inSeason: '当季看点',
    currentMonth: '本月',
    siteName: '城市自然图鉴',
  },
  months: [
    '一月', '二月', '三月', '四月', '五月', '六月',
    '七月', '八月', '九月', '十月', '十一月', '十二月',
  ],
  monthsShort: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  groups: {
    Birds: '鸟类',
    Plants: '植物',
    Insects: '昆虫',
    Mammals: '哺乳动物',
    'Other wildlife': '其他野生动物',
  } as Record<SpeciesGroup, string>,
  seasons: {
    peak: '最佳季节',
    good: '较易见到',
    possible: '可能出现',
    quiet: '少见',
  },
  footer: {
    description:
      '写给世界各大城市的野生动物指南。基于公开观测数据，让你看见就在身边生活的物种。',
    dataRefreshed: '数据更新于 {date}',
    explore: '探索',
    allCities: '全部城市',
    whatsInSeason: '当季物种',
    aboutProject: '关于项目',
    dataCredits: '数据与来源',
    gbif: 'GBIF 观测记录',
    inat: 'iNaturalist 照片与简介',
    osm: 'OpenStreetMap',
    privacy: '隐私',
    terms: '使用条款',
    disclaimer:
      '物种名称与描述改编自维基百科和 iNaturalist 贡献者（CC BY-SA）。照片按每张图片标注的许可使用。观测记录由 GBIF 贡献者提供。本指南仅供观察——请勿打扰野生动物或采摘植物。',
  },
  home: {
    eyebrow: '城市野外指南 · {count} 座城市',
    title1: '认识你每天',
    titleEm: '路过的',
    title2: '野生动物。',
    body:
      '每座城市都有野性的一面。这些指南把数以百万计的公开观测，变成一件简单的事：这个月当季有什么、去哪里找、怎么认。',
    ctaCities: '浏览城市',
    ctaSeason: '当季看点',
    statSpecies: '物种',
    statRecords: '参考记录',
    statGreen: '绿地',
    chooseCity: '选择城市',
    citiesTitle: '每座城市都有自己的野性。',
    allCities: '全部城市',
    cityMeta: '{species} 个物种 · 最佳月份 {months}',
    howItWorks: '使用方法',
    howTitle: '选一座城市，看月份，然后出门。',
    step1Title: '先确定你在哪里',
    step1Body:
      '每份指南只覆盖一座城市，物种名单反映的是你身边真实生活的物种，而不是一本大陆尺度的野外手册。',
    step2Title: '看看{month}有什么活跃',
    step2Body:
      '每个物种都有一条基于真实观测记录的逐月活动曲线，什么时候能见到不靠猜。',
    step3Title: '出门去看',
    step3Body:
      '每个物种都标出了最常被记录到的公园和生境，以及该留意什么特征。',
    openDataEyebrow: '开放数据，真实观测',
    openDataTitle: '由 {records} 条来自观察者的记录构建。',
    openDataBody:
      '观测数据来自全球生物多样性数据库 GBIF。照片与物种简介来自 iNaturalist 贡献者。每张图片都标注了许可协议与拍摄者署名。',
    readMethod: '了解方法',
    startExploring: '开始探索',
  },
  cities: {
    eyebrow: '图鉴',
    title: '选择你脚下的城市。',
    body:
      '每份指南都由本地观测记录生成，物种名单反映的是你周围真实被记录到的物种，而不是一本大陆尺度的野外手册。',
  },
  city: {
    seasonTitle: '{month}值得留意的物种',
    fullMonth: '完整{month}指南',
    handbook: '图鉴',
    everything: '你还能在这里遇见的一切',
    allGroup: '全部{group} →',
    whereToGo: '去哪里',
    greenSpaces: '{count} 处绿地',
    speciesRecorded: '附近记录到 {count} 个物种',
    monthByMonth: '逐月指南',
    speciesGroupsAria: '物种分组',
  },
  month: {
    title: '{city}{month}能看到什么',
    best: '最适合出门的月份之一',
    quieter: '相对安静的月份',
    outdoors: '{month}是{city}{which}。',
    tail: '以下是这个时节最常被记录到的物种，按近期观测活跃度排序。',
    print: '打印这份清单',
    whereThisMonth: '本月去哪里',
    threePlaces: '三个值得走一趟的地方。',
    parksBody:
      '这些公园和保护区留下了上面物种最密集的近期记录。出发前请确认开放时间。',
    speciesCount: '{count} 个物种',
    seeAll: '查看{city}全部物种',
  },
  species: {
    family: '科',
    order: '目',
    size: '体型',
    status: '状态',
    records: '记录数',
    peak: '高峰',
    statusLine: '{place}{means}',
    moreCity: '更多{city}野生动物',
    wikipedia: '在维基百科阅读',
    recogniseEyebrow: '识别要点',
    recogniseTitle: '你看到的是什么',
    typicalSize: '典型体型：{size}',
    habitatEyebrow: '生境与行为',
    habitatTitle: '它住在哪里',
    behaviourTitle: '它如何活动',
    dietEyebrow: '食性与时机',
    dietTitle: '它吃什么',
    timeTitle: '什么时候找',
    tipEyebrow: '观察提示',
    seasonEyebrow: '季节性',
    seasonTitle: '它何时出现',
    seasonNow: '{month}：{label}',
    axisStart: '1月',
    axisEnd: '12月',
    whereEyebrow: '去哪里找',
    whereTitle: '近期有记录的地点',
    sites: '{count} 个地点',
    noParks:
      '这个物种在整个{city}都有记录，但不一定稳定出现在我们跟踪的公园里。可以试试生境相似的最近一片绿地。',
    confuseEyebrow: '容易混淆',
    confuseTitle: '{city}的相似物种',
    alsoEyebrow: '其他记录地',
    alsoTitle: '同一物种的其他城市',
    recordsPeak: '{records} 条记录 · 高峰 {months}',
    sourcesEyebrow: '数据来源',
    sourcesBody:
      '观测数量与季节性来自 GBIF 记录（2018–2026）。物种描述改编自维基百科（经 iNaturalist），遵循 CC BY-SA 许可。照片署名见每张图片。原生或引入状态来自 iNaturalist 地区名录。物种页面仅供观察——请勿打扰野生动物。',
    summaryNote: '简介原文为英文，来自维基百科。',
    zhWiki: '在中文维基百科检索',
    faqEyebrow: '常见问题',
    faqWhereQ: '在{city}哪里能看到{name}？',
    faqWhereA: '{name}近期在{parks}有记录。各公园页面有生境说明和到访信息。',
    faqWhereNoParkA:
      '{name}在{city}全境有记录，但不一定稳定出现在这里跟踪的公园中。可以试试生境相似的绿地。',
    faqWhenQ: '在{city}什么时候最容易看到{name}？',
    faqWhenA: '记录高峰在{months}。{month}的活跃度评级为“{label}”。',
  },
  park: {
    openOsm: '在 OpenStreetMap 中打开',
    backTo: '返回{city}',
    latitude: '纬度',
    longitude: '经度',
    recordedHere: '这里的记录',
    nearbyTitle: '人们在这附近看到过什么',
    nearbyBody:
      '基于{radius}范围内的近期公开观测。把它当作起点，而不是清单。',
    radius: '周边约 1–3 公里',
    otherPlaces: '{city}的其他地点',
    allParks: '全部公园',
    mapOf: '{name}地图',
    mapCredit: '地图数据 © OpenStreetMap 贡献者。',
  },
  group: {
    noneTitle: '还没有{group}记录',
    noneBody:
      '这个分组尚未为{city}补充。完整的城市指南涵盖目前所有记录。',
    backTo: '返回{city}',
    eyebrow: '{city} · {count} 个物种',
    title: '{city}的{group}',
    intro:
      '这个分组下的全部物种，基于公开观测记录——按被看到的频率排序，并标出最有机会遇见的月份。',
    inMonth: '{month}可看',
    monthInCity: '{city}的{month}',
    fullCityGuide: '完整城市指南',
    seasonTitle: '{month}值得留意的{group}',
    ranked: '按本月观测活跃度排序，而不是按稀有程度。',
    quiet: '这个分组本月比较安静。下面列出的是全年名单。',
    fullList: '完整名单',
    allInCity: '{city}的全部{group}',
    otherGroups: '其他分组',
    currentMonthNote: '当前月份：{month}。已为{city}索引 {count} 个物种。',
  },
  thisMonth: {
    eyebrow: '此刻',
    title: '{month}当季有什么。',
    body:
      '跨城市的当季短名单，按每个物种在{month}被记录的频率排序。选择你的城市查看完整月度指南。',
    fullGuide: '完整指南',
    footnote: '月份页面由真实观测记录生成，不是日历。',
    browse: '浏览全部城市',
  },
  search: {
    eyebrow: '搜索',
    title: '找到你想看的内容。',
    body: '每个物种、公园和月度指南都已建立索引。可以按俗名、学名、地点或月份搜索。',
    label: '搜索物种、地点和月份',
    placeholder: '试试：知更鸟、中央公园、四月……',
    loading: '正在加载索引……',
    error: '搜索索引加载失败。',
    results: '共 {count}{plus} 条结果',
    indexed: '已索引 {count} 条',
    nothing: '没有找到“{query}”。试试俗名、学名、公园或月份。',
    browseCities: '浏览城市',
    season: '当季物种',
    howData: '数据方法',
    types: { city: '城市', month: '月份', species: '物种', park: '地点' },
  },
  print: {
    back: '← 返回{month}指南',
    print: '打印这份清单',
    header: '城市自然图鉴 · 实地清单',
    subtitle: '这个时节最常被记录到的物种。看到就打个勾。',
    dataUpdated: '数据更新于 {date} · {count} 个物种',
    whereToGo: '去哪里',
    footer:
      '观测数据：GBIF（2018–2026）。物种信息与照片：iNaturalist 贡献者（CC BY-SA / CC0 / CC BY）。仅供观察——请勿打扰野生动物或采摘植物。',
  },
};

const dictionaries: Record<Locale, Dictionary> = { en, zh: zh as unknown as Dictionary };

export function getDict(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** Replace `{name}` placeholders. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));
}

export function monthName(slug: string, locale: Locale): string {
  const index = MONTHS.findIndex((month) => month.slug === slug);
  if (index < 0) return slug;
  return getDict(locale).months[index];
}

export function monthShort(slug: string, locale: Locale): string {
  const index = MONTHS.findIndex((month) => month.slug === slug);
  if (index < 0) return slug;
  return getDict(locale).monthsShort[index];
}

export function monthLabel(name: string, locale: Locale): string {
  if (locale === 'en') return name.slice(0, 3);
  const index = getDict('en').months.indexOf(name);
  return index >= 0 ? getDict(locale).monthsShort[index] : name;
}

export function groupLabel(group: string, locale: Locale): string {
  return getDict(locale).groups[group as SpeciesGroup] || group;
}

export function seasonLabel(index: number, locale: Locale): string {
  const seasons = getDict(locale).seasons;
  if (index >= 70) return seasons.peak;
  if (index >= 40) return seasons.good;
  if (index >= 15) return seasons.possible;
  return seasons.quiet;
}

export function cityName(city: City, locale: Locale): string {
  if (locale === 'zh') return zhCities[city.slug]?.name || city.name;
  return city.name;
}

export function cityIntro(city: City, locale: Locale): string {
  if (locale === 'zh') return zhCities[city.slug]?.intro || city.intro;
  return city.intro;
}

export function countryName(country: string, locale: Locale): string {
  if (locale === 'zh') return zhCountries[country] || country;
  return country;
}

export function parkText(park: Park, locale: Locale): ContentPark {
  if (locale === 'zh') {
    return zhParks[park.slug] || { name: park.name, habitat: park.habitat, blurb: park.blurb };
  }
  return { name: park.name, habitat: park.habitat, blurb: park.blurb };
}

export function speciesName(species: Species, locale: Locale): string {
  if (locale === 'zh') {
    return zhNames[species.scientificName]?.chinese || displayName(species.commonName);
  }
  return displayName(species.commonName);
}

export function speciesFieldNotes(species: Species, locale: Locale): FieldNotes | undefined {
  if (locale === 'zh') {
    return zhFieldNotes[species.scientificName] || species.fieldNotes;
  }
  return species.fieldNotes;
}

/** Wikipedia description, translated for Chinese pages. */
export function speciesSummary(
  species: Species,
  locale: Locale
): { text: string; translated: boolean } {
  if (locale === 'zh') {
    const translated = zhSummaries[species.scientificName];
    if (translated) return { text: translated, translated: true };
    return { text: species.summary, translated: false };
  }
  return { text: species.summary, translated: true };
}

export function establishmentLabel(species: Species, locale: Locale): string | null {
  if (!species.establishment) return null;
  const { means, place } = species.establishment;
  if (locale === 'zh') {
    const meansZh: Record<string, string> = {
      native: '原生',
      introduced: '外来',
      endemic: '特有',
      vagrant: '迷鸟',
    };
    const translated = meansZh[means.toLowerCase()] || means;
    return fmt(getDict('zh').species.statusLine, { means: translated, place: countryName(place, 'zh') });
  }
  const capitalised = means.charAt(0).toUpperCase() + means.slice(1);
  return `${capitalised} in ${place}`;
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US').format(value);
}

export function compactNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDataMonth(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
