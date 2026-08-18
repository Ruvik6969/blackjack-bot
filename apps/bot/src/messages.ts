export type Language = 'ru' | 'en';

export function pickLanguage(code: string | undefined): Language {
  return code?.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

interface Copy {
  openButton: string;
  start: string;
  help: string;
  unknown: string;
  error: string;
  menuButton: string;
}

const copy: Record<Language, Copy> = {
  ru: {
    openButton: '🎰 Открыть Blackjack Assistant',
    menuButton: '🎰 Assistant',
    start: [
      '<b>Добро пожаловать в Blackjack Assistant.</b>',
      '',
      'Откройте приложение, чтобы получить статистику, вероятности и математический анализ текущей раздачи.',
      '',
      'Внутри вас ждут:',
      '• рекомендация действия с расчётом EV каждого варианта',
      '• точные вероятности выигрыша, проигрыша, push и перебора',
      '• трекер состава колоды и счёт (Hi-Lo, KO, Zen и другие)',
      '• таблицы базовой стратегии под ваши правила стола',
      '• симулятор на миллион раздач и статистика сессии',
      '',
      '<i>Это аналитический инструмент. Он считает математику игры и не обещает выигрыша.</i>',
    ].join('\n'),
    help: [
      '<b>Blackjack Assistant — справка</b>',
      '',
      '/start — открыть приложение',
      '/help — эта справка',
      '',
      'Вся работа происходит внутри Mini App:',
      '1. Задайте правила стола: колоды, S17/H17, выплата за блэкджек, double, split, surrender.',
      '2. Введите карты дилера и свои карты — по одному нажатию на карту.',
      '3. Получите рекомендацию и полный расчёт: EV каждого действия, вероятности, состав колоды.',
      '',
      'Все расчёты выполняются точным перебором по фактическому составу колоды. Там, где используется',
      'симуляция (например, в разделе Simulator), приложение прямо указывает количество раздач.',
      '',
      '<i>Инструмент считает вероятности и ожидание. Он не гарантирует результат конкретной раздачи.</i>',
    ].join('\n'),
    unknown: 'Не знаю такой команды. Нажмите /start, чтобы открыть приложение, или /help для справки.',
    error: 'Что-то пошло не так. Попробуйте ещё раз через минуту или нажмите /start.',
  },
  en: {
    openButton: '🎰 Open Blackjack Assistant',
    menuButton: '🎰 Assistant',
    start: [
      '<b>Welcome to Blackjack Assistant.</b>',
      '',
      'Open the app to get statistics, probabilities and a mathematical analysis of the hand in front of you.',
      '',
      'Inside you will find:',
      '• the recommended action, with the EV of every alternative',
      '• exact win, lose, push and bust probabilities',
      '• a deck composition tracker and card counting (Hi-Lo, KO, Zen and more)',
      '• basic strategy tables generated for your exact table rules',
      '• a million-hand simulator and full session statistics',
      '',
      '<i>This is an analysis tool. It computes the maths of the game; it does not promise winnings.</i>',
    ].join('\n'),
    help: [
      '<b>Blackjack Assistant — help</b>',
      '',
      '/start — open the app',
      '/help — this message',
      '',
      'Everything happens inside the Mini App:',
      '1. Set the table rules: decks, S17/H17, blackjack payout, double, split, surrender.',
      '2. Enter the dealer and player cards — one tap per card.',
      '3. Read the recommendation and the full breakdown: EV per action, probabilities, deck composition.',
      '',
      'Calculations are exact enumerations over the actual remaining shoe. Where simulation is used',
      '(the Simulator section), the app states how many hands were sampled.',
      '',
      '<i>The tool computes probability and expectation. It cannot guarantee the outcome of any hand.</i>',
    ].join('\n'),
    unknown: 'I do not know that command. Send /start to open the app, or /help for the guide.',
    error: 'Something went wrong. Please try again in a minute, or send /start.',
  },
};

export function t(language: Language): Copy {
  return copy[language];
}
