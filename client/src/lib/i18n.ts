import type { UiLanguage } from './types';

/**
 * Interface translation scaffolding. English is complete; Hausa and Arabic
 * cover the navigation surfaces and fall back to English for any missing key,
 * so new languages can be added by extending one dictionary.
 */

const en = {
  'brand.tagline': 'Knowledge, Intelligence and Beneficial Innovation',
  'nav.newChat': 'New chat',
  'nav.history': 'Conversations',
  'nav.settings': 'Settings',
  'nav.signOut': 'Sign out',
  'nav.signIn': 'Sign in',
  'nav.getStarted': 'Get started',
  'nav.backToChat': 'Back to chat',
  'nav.closeMenu': 'Close menu',
  'nav.openMenu': 'Open menu',

  'welcome.title': 'Welcome to Abumusa AI',
  'welcome.subtitle': 'Knowledge, Intelligence and Beneficial Innovation.',
  'welcome.prompt': 'What would you like to learn today?',

  'composer.placeholder': 'Ask about anything — studies, code, research or everyday questions…',
  'composer.send': 'Send message',
  'composer.stop': 'Stop generating',
  'composer.hint': 'Enter to send · Shift + Enter for a new line',

  'sidebar.empty': 'No conversations yet. Start a new chat to begin.',
  'sidebar.today': 'Today',
  'sidebar.earlier': 'Earlier',
  'sidebar.rename': 'Rename',
  'sidebar.delete': 'Delete',

  'settings.title': 'Settings',
  'settings.account': 'Account',
  'settings.preferences': 'Preferences',
  'settings.privacy': 'Privacy and data',
  'settings.danger': 'Danger zone',

  'chat.thinking': 'Abumusa AI is thinking…',
  'chat.newConversation': 'New conversation',
  'chat.untitled': 'Untitled conversation',
} as const;

export type TranslationKey = keyof typeof en;

const ha: Partial<Record<TranslationKey, string>> = {
  'brand.tagline': 'Ilimi, Hankali da Kirkire-kirken Amfani',
  'nav.newChat': 'Sabuwar tattaunawa',
  'nav.history': 'Tattaunawa',
  'nav.settings': 'Saituna',
  'nav.signOut': 'Fita',
  'nav.signIn': 'Shiga',
  'nav.getStarted': 'Fara',
  'nav.backToChat': 'Koma zuwa hira',
  'welcome.title': 'Barka da zuwa Abumusa AI',
  'welcome.subtitle': 'Ilimi, Hankali da Kirkire-kirken Amfani.',
  'welcome.prompt': 'Me kake so ka koya yau?',
  'composer.placeholder': 'Tambayi komai — karatu, code, bincike ko tambayoyin yau da kullum…',
  'composer.send': 'Aika sako',
  'sidebar.empty': 'Babu tattaunawa tukuna. Fara sabuwar hira.',
  'settings.title': 'Saituna',
  'settings.account': 'Asusu',
  'settings.preferences': 'Zabi',
  'settings.privacy': 'Sirri da bayanai',
  'settings.danger': 'Yankin hadari',
  'chat.thinking': 'Abumusa AI yana tunani…',
  'chat.newConversation': 'Sabuwar tattaunawa',
};

const ar: Partial<Record<TranslationKey, string>> = {
  'brand.tagline': 'المعرفة والذكاء والابتكار النافع',
  'nav.newChat': 'محادثة جديدة',
  'nav.history': 'المحادثات',
  'nav.settings': 'الإعدادات',
  'nav.signOut': 'تسجيل الخروج',
  'nav.signIn': 'تسجيل الدخول',
  'nav.getStarted': 'ابدأ الآن',
  'nav.backToChat': 'العودة إلى المحادثة',
  'welcome.title': 'مرحبًا بك في أبوموسى AI',
  'welcome.subtitle': 'المعرفة والذكاء والابتكار النافع.',
  'welcome.prompt': 'ماذا تريد أن تتعلم اليوم؟',
  'composer.placeholder': 'اسأل عن أي شيء — الدراسة أو البرمجة أو البحث أو الحياة اليومية…',
  'composer.send': 'إرسال',
  'sidebar.empty': 'لا توجد محادثات بعد. ابدأ محادثة جديدة.',
  'settings.title': 'الإعدادات',
  'settings.account': 'الحساب',
  'settings.preferences': 'التفضيلات',
  'settings.privacy': 'الخصوصية والبيانات',
  'settings.danger': 'منطقة الخطر',
  'chat.thinking': 'أبوموسى AI يفكر…',
  'chat.newConversation': 'محادثة جديدة',
};

const dictionaries: Record<UiLanguage, Partial<Record<TranslationKey, string>>> = { en, ha, ar };

export const uiLanguages: { code: UiLanguage; label: string; native: string; dir: 'ltr' | 'rtl' }[] = [
  { code: 'en', label: 'English', native: 'English', dir: 'ltr' },
  { code: 'ha', label: 'Hausa', native: 'Hausa', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', native: 'العربية', dir: 'rtl' },
];

export function translate(language: UiLanguage, key: TranslationKey): string {
  return dictionaries[language]?.[key] ?? en[key];
}

export function directionFor(language: UiLanguage): 'ltr' | 'rtl' {
  return uiLanguages.find((item) => item.code === language)?.dir ?? 'ltr';
}
