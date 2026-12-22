export type BookFormat = 'ebook' | 'audiobook' | 'bundle';

export interface Chapter {
  title: string;
  subtitle?: string;
  content: string[];
  /** Indexes into `content` that are section headings rather than paragraphs. */
  headings?: number[];
  /** Images shown before `content[at]`; `src` is an image name served by the reader API. */
  figures?: { at: number; src: string; alt: string }[];
}

export interface Highlight {
  id: string;
  text: string;
  note?: string;
  color: 'yellow' | 'green' | 'blue' | 'pink';
  chapterIndex: number;
  paragraphIndex: number;
  date: string;
}

export interface BookReview {
  id: string;
  authorName: string;
  avatar?: string;
  rating: number;
  date: string;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  upvotes: number;
}

export interface Book {
  id: string;
  publicationId?: string;
  /** The full prepared eBook is readable by signed-in readers (TASK-0003). */
  hasReaderContent?: boolean;
  /** A demo title kept on the storefront as an example; it has no book file and is not for sale. */
  isSample?: boolean;
  /** 'listed': from a distributor feed, shown but not sold until the distributor delivers the files. */
  availability?: 'listed' | 'elsewhere';
  /**
   * 'elsewhere' (2026-12-04): a book BooksAtlas recommends but does not sell. Its page links to where it can be
   * bought or read: Amazon, Lulu, a free online eBook. `edition` names the edition those links are for.
   */
  elsewhere?: { amazon?: string; lulu?: string; ebook?: string; ebookSource?: string; edition?: string; website?: string; websiteLabel?: string; publisherName?: string };
  /** Where to buy the printed book (TASK-0003): checked Amazon and Lulu product pages. */
  printLinks?: { amazon?: string; lulu?: string };
  title: string;
  subtitle?: string;
  author: string;
  authorBio: string;
  narrator?: string;
  coverImage: string;
  price: number;
  originalPrice: number;
  isBookatlasPlus?: boolean;
  isDeal: boolean;
  isBestseller: boolean;
  isNewRelease: boolean;
  isEditorPick?: boolean;
  rating: number;
  reviewCount: number;
  format: BookFormat;
  genres: string[];
  primaryGenre: string;
  pageCount: number;
  audioDurationMinutes?: number;
  publishDate: string;
  publisher: string;
  isbn: string;
  language: string;
  synopsis: string;
  editorialReview: string;
  sampleChapters: Chapter[];
  audioSampleUrl?: string;
  /**
   * The natural audiobook (cycle 9) as a paid add-on, VAT included. Unset or 0: the narration comes free with the eBook.
   * Sold as the product `<id>.audio`; `audioPricedAt` is when it went on sale (earlier eBook buyers keep listening).
   */
  audioPrice?: number;
  audioPricedAt?: string;
  superPointsEarned: number;
  tags: string[];
  reviews: BookReview[];
  awards?: string[];
  readingTimeHours?: number;
  aiVibe?: string;
}

export interface CartItem {
  book: Book;
  format: BookFormat;
  addedAt: number;
}

export interface UserLibraryItem {
  book: Book;
  format: BookFormat;
  progressPercent: number;
  currentChapterIndex: number;
  currentParagraphIndex: number;
  lastReadTimestamp: number;
  highlights: Highlight[];
  bookmarks: number[]; // chapter indices
  isFavorite?: boolean;
  finished?: boolean;
  notes?: string[];
}

export interface FilterOptions {
  searchQuery: string;
  genre: string;
  format: 'all' | 'ebook' | 'audiobook';
  priceCategory: 'all' | 'free' | 'under5' | 'under10' | 'deals';
  minRating: number;
  sortBy: 'featured' | 'bestseller' | 'rating' | 'priceAsc' | 'priceDesc' | 'newest';
  bookatlasPlusOnly: boolean; // BooksAtlas Plus
  language?: string;
}

export type ReaderTheme = 'day' | 'sepia' | 'night' | 'mint' | 'black' | 'custom';
export type ReaderFont = 'literata' | 'sans' | 'mono';

export interface ReaderSettings {
  fontSize: number; // 14 to 28
  lineHeight: number; // 1.4 to 2.2
  fontFamily: ReaderFont;
  theme: ReaderTheme;
  marginWidth: 'narrow' | 'normal' | 'wide';
}

export interface AIMatchResult {
  bookId: string;
  matchScore: number;
  rationale: string;
  keyThemes: string[];
  pacing: string;
  readerVibe: string;
}

export interface AIBookSummaryData {
  executiveSummary: string;
  coreTakeaways: string[];
  targetAudience: string;
  philosophicalQuestion: string;
  keyQuotes: string[];
  similarMasterpieces: string[];
}

export interface ManagerStats {
  totalBooks: number;
  totalCategories: number;
  totalAudiobooks: number;
  monthlyRevenue: number;
  totalOrders: number;
  plusSubscribersCount: number;
  superPointsDistributed: number;
  autopilotActive: boolean;
  pagesReadToday: number;
  aiGenerationsCount: number;
}

export interface AutomationLogEntry {
  id: string;
  timestamp: string;
  actionType: 'ai_generation' | 'price_optimization' | 'deal_rotation' | 'inventory_sync' | 'marketing_blast';
  title: string;
  description: string;
  badge: string;
}

export interface MarketingKit {
  bookTitle: string;
  emailNewsletterSubject: string;
  emailBody: string;
  socialMediaThread: string[];
  bookClubDiscussionQuestions: string[];
  tagline: string;
  targetAudienceAnalysis: string;
}

// AI Chatbot Types
export interface ChatMessage {
  id: string;
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: string;
  modelUsed?: string;
  citations?: Array<{ title: string; url: string; snippet?: string }>;
}

export type GeminiModelChoice = 'gemini-3.1-pro-preview' | 'gemini-3.5-flash' | 'gemini-3.1-flash-lite';

export interface ChatPersona {
  id: string;
  name: string;
  roleTitle: string;
  description: string;
  systemInstruction: string;
  recommendedModel: GeminiModelChoice;
  avatarIcon: string;
  badge: string;
  starterPrompts: string[];
}

// Search Grounding Types
export interface GroundingSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface SearchGroundingResult {
  query: string;
  answer: string;
  sources: GroundingSource[];
  searchQueries?: string[];
  timestamp: string;
  model: string;
}

// Veo Video Generation Types
export interface VeoGenerationRequest {
  imageUrl?: string;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  resolution: '720p' | '1080p';
  motionStyle: 'cinematic_zoom' | 'atmospheric_fog' | 'neon_glow' | 'page_flurry' | 'watercolor_reveal';
  bookTitle?: string;
}

export interface GeneratedVideoItem {
  id: string;
  title: string;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  videoUrl: string;
  coverThumbnail: string;
  createdAt: string;
  status: 'rendering' | 'ready' | 'failed';
  progress: number;
}

// Live Voice Types
export interface VoiceConversationMessage {
  id: string;
  speaker: 'user' | 'assistant';
  text: string;
  timestamp: string;
  audioDuration?: number;
}

// Admin Security & Access Control Types
export interface AdminSession {
  isAuthenticated: boolean;
  email: string;
  name: string;
  role: 'super_admin' | 'manager';
  loginTimestamp: number;
  lastActiveTimestamp: number;
  autoLockMinutes: number;
}

export interface SecurityAuditLog {
  id: string;
  timestamp: string;
  action: string;
  details: string;
  status: 'authorized' | 'denied' | 'security_event';
}

export type SubscriberTier = 'free_reader' | 'member_subscriber' | 'vip_patron';

export interface SubscriberItem {
  email: string;
  name?: string;
  tier?: SubscriberTier;
  status: 'subscribed' | 'unsubscribed' | 'bounced';
  subscribedAt: number;
  unsubscribedAt?: number;
  tags?: string[];
  source?: string;
  unsubscribeToken: string;
  emailsReceivedCount: number;
  lastEmailSentAt?: number;
  lastOpenedAt?: number;
  lastClickedAt?: number;
  bounceReason?: string;
  readingInterests?: string[];
  userDiscountCode?: string;
  readingStreakDays?: number;
  pagesReadTotal?: number;
}

export interface ABCampaignVariant {
  id: 'A' | 'B';
  subject: string;
  previewText?: string;
  recipientsCount: number;
  opensCount: number;
  clicksCount: number;
  openRate: number;
  clickRate: number;
}

export interface CampaignAnalytics {
  totalDelivered: number;
  bouncedCount: number;
  bounceRate: number;
  uniqueOpens: number;
  openRate: number;
  uniqueClicks: number;
  clickRate: number;
  unsubscribesCount: number;
  unsubscribeRate: number;
  deviceBreakdown: {
    mobile: number; // percentage
    desktop: number;
    tablet: number;
  };
  hourlyTimeline: Array<{ hour: string; opens: number; clicks: number }>;
}

export interface SubscriberCampaign {
  id: string;
  title: string;
  subject: string;
  previewText?: string;
  senderName: string;
  content: string;
  bookTitle?: string;
  bookCoverUrl?: string;
  bookAuthor?: string;
  ctaText?: string;
  ctaUrl?: string;
  discountCode?: string;
  templatePreset?: 'new_release' | 'vip_discount' | 'weekly_digest' | 'reading_streak' | 'audiobook_premiere' | 'custom';
  targetFilter: 'all_active' | 'vip' | 'members_only' | 'free_tier' | 'custom_tags';
  targetTag?: string;
  totalRecipients: number;
  sentAt: number;
  status: 'sending' | 'completed' | 'draft';
  isABTest?: boolean;
  abSplitPercent?: number; // e.g. 50% or 20%
  variantA?: ABCampaignVariant;
  variantB?: ABCampaignVariant;
  winningVariant?: 'A' | 'B' | 'tied';
  openRate?: number;
  clickRate?: number;
  bounceRate?: number;
  unsubscribesCount?: number;
  analytics?: CampaignAnalytics;
}

export interface CSVColumnMapping {
  emailCol: string;
  nameCol?: string;
  tierCol?: string;
  tagsCol?: string;
  interestsCol?: string;
  notesCol?: string;
}

export interface CSVValidationError {
  rowNumber: number;
  rawEmail: string;
  reason: string;
  severity: 'error' | 'warning';
}

export interface CSVValidationPreview {
  totalRows: number;
  headers: string[];
  previewRows: Array<Record<string, string>>;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  unsubscribedCount: number;
  errors: CSVValidationError[];
  detectedDelimiter: string;
}

export interface CSVImportStats {
  totalRowsParsed: number;
  validEmailsProcessed: number;
  newSubscribersAdded: number;
  existingUpdated: number;
  invalidSkipped: number;
  unsubscribedPreserved: number;
  processingTimeMs: number;
}

export interface SubscriberCleanupCriteria {
  removeBounced: boolean;
  removeInactive90Days: boolean;
  removeUnsubscribed: boolean;
  removeDuplicateDomains: boolean;
  flagSyntaxErrors: boolean;
}

export interface SubscriberCleanupReport {
  scannedCount: number;
  bouncedRemoved: number;
  inactiveRemoved: number;
  unsubscribedRemoved: number;
  duplicatesRemoved: number;
  syntaxErrorsFixed: number;
  deliverabilityScoreBefore: number;
  deliverabilityScoreAfter: number;
  estimatedInboxPlacementBoost: string;
  timestamp: string;
}

export interface TierFeaturePermission {
  featureKey: string;
  title: string;
  description: string;
  minTierRequired: SubscriberTier;
  badgeLabel: string;
}


