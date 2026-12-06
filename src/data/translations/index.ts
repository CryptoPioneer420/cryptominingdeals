import { en } from './en';
import { de } from './de';

// Simplified translations for other languages (would be expanded in production)
const ru = {
  nav: { dashboard: 'Дашборд', miners: 'Майнеры', heatRecovery: 'Reusing Heat', categories: 'Категории', calculator: 'DCC', resources: 'Ресурсы', hosting: 'Хостинг', myFarm: 'Моя Ферма', admin: 'Админ', settings: 'Настройки' },
  dashboard: { title: 'Прибыльность майнинга', subtitle: '...', cta: 'Изучить', topMetrics: 'Метрики', topMiners: 'Топ 10', viewAll: 'Все', rank: '#', miner: 'Майнер', profit: 'Прибыль', roi: 'ROI' },
  miners: { title: 'База', found: 'Найдено {count}', searchPlaceholder: 'Поиск...', filterAlgo: 'Алгоритм', filterCoin: 'Монета', filterCooling: 'Охлаждение', reset: 'Сброс', efficiency: 'Эфф.', release: 'Дата', power: 'Вт', noise: 'Шум', all: 'Все', toggleHeat: 'Тепло?', historicalChart: 'История', hostingOptions: 'Хостинг', accessories: 'Аксессуары' },
  resources: { title: 'Ресурсы', subtitle: '...', pools: 'Пулы', wallets: 'Кошельки', tax: 'Налоги', events: 'События', faq: 'FAQ', repair: 'Ремонт ASIC' },
  footer: { about: 'Инфо', quickLinks: 'Ссылки', legal: 'Инфо', privacy: 'Приватность', terms: 'Условия', disclaimerText: '© 2025 Cryptominingdeals.com...' },
  hosting: en.hosting,
  portfolio: en.portfolio,
  categories: en.categories,
  calculator: en.calculator,
  compare: en.compare,
  dcc: en.dcc,
  settings: en.settings,
};

const es = {
  nav: en.nav,
  dashboard: en.dashboard,
  miners: { title: 'Base de Datos', found: '{count}', searchPlaceholder: 'Buscar...', filterAlgo: 'Algo', filterCoin: 'Moneda', filterCooling: 'Cooling', reset: 'Reset', efficiency: 'Efic.', release: 'Fecha', power: 'W', noise: 'Ruido', all: 'Todos', toggleHeat: 'Calor?', historicalChart: 'Histórico', hostingOptions: 'Opciones de Hosting', accessories: 'Accesorios' },
  resources: { title: 'Recursos', subtitle: '...', pools: 'Pools', wallets: 'Wallets', tax: 'Impuestos', events: 'Eventos', faq: 'FAQ', repair: 'Centros de Reparación' },
  footer: { about: 'Info', quickLinks: 'Links', legal: 'Legal', privacy: 'Privacidad', terms: 'Términos', disclaimerText: '© 2025 Cryptominingdeals.com...' },
  hosting: en.hosting,
  portfolio: en.portfolio,
  categories: en.categories,
  calculator: en.calculator,
  compare: en.compare,
  dcc: en.dcc,
  settings: en.settings,
};

const zh = {
  nav: en.nav,
  dashboard: en.dashboard,
  miners: { title: '数据库', found: '找到 {count}', searchPlaceholder: '搜索...', filterAlgo: '算法', filterCoin: '币种', filterCooling: '散热', reset: '重置', efficiency: '能效', release: '发布', power: '功耗', noise: '噪音', all: '全部', toggleHeat: '热回收?', historicalChart: '历史', hostingOptions: '托管选项', accessories: '配件' },
  resources: { title: '资源', subtitle: '...', pools: '矿池', wallets: '钱包', tax: '税务', events: '活动', faq: '问答', repair: '维修中心' },
  footer: { about: '关于', quickLinks: '链接', legal: '法律', privacy: '隐私', terms: '条款', disclaimerText: '© 2025 Cryptominingdeals.com...' },
  hosting: en.hosting,
  portfolio: en.portfolio,
  categories: en.categories,
  calculator: en.calculator,
  compare: en.compare,
  dcc: en.dcc,
  settings: en.settings,
};

export const TRANSLATIONS = {
  en,
  de,
  ru,
  es,
  zh,
};
