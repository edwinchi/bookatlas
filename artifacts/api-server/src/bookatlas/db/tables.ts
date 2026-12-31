/** Fixed namespace: never query or mutate the shared project's unprefixed tables. */
export const BOOKATLAS_TABLES = Object.freeze({
  books: 'bookatlas_books',
  categories: 'bookatlas_categories',
  registered_users: 'bookatlas_registered_users',
  subscribers: 'bookatlas_subscribers',
  campaigns: 'bookatlas_campaigns',
  publishing_jobs: 'bookatlas_publishing_jobs',
  publishing_messages: 'bookatlas_publishing_messages',
  publishing_test_books: 'bookatlas_publishing_test_books',
  ebook_submissions: 'bookatlas_ebook_submissions',
  prep_feedback: 'bookatlas_prep_feedback',
  purchases: 'bookatlas_purchases',
  invoices: 'bookatlas_invoices',
  narrations: 'bookatlas_narrations',
  reviews: 'bookatlas_reviews',
  follows: 'bookatlas_follows',
  crypto_orders: 'bookatlas_crypto_orders',
  mobile_money_orders: 'bookatlas_mobile_money_orders',
  author_payouts: 'bookatlas_author_payouts',
  payouts: 'bookatlas_payouts',
  reader_progress: 'bookatlas_reader_progress',
  reader_annotations: 'bookatlas_reader_annotations',
  reader_preferences: 'bookatlas_reader_preferences',
  reading_sessions: 'bookatlas_reading_sessions',
  reading_groups: 'bookatlas_reading_groups',
  reading_group_members: 'bookatlas_reading_group_members',
  reading_group_posts: 'bookatlas_reading_group_posts',
  reader_reports: 'bookatlas_reader_reports',
  reading_classes: 'bookatlas_reading_classes',
  reading_class_members: 'bookatlas_reading_class_members',
  social_visits: 'bookatlas_social_visits',
  inner_atlas: 'bookatlas_inner_atlas',
  inner_atlas_plus: 'bookatlas_inner_atlas_plus',
  memberships: 'bookatlas_memberships',
  study_items: 'bookatlas_study_items',
  study_posts: 'bookatlas_study_posts',
  study_reports: 'bookatlas_study_reports',
  study_checks: 'bookatlas_study_checks',
  study_usage: 'bookatlas_study_usage',
  invites: 'bookatlas_invites',
  referrals: 'bookatlas_referrals',
} as const);

export type BookatlasTable = keyof typeof BOOKATLAS_TABLES;

export function bookatlasTable(table: BookatlasTable): string {
  if (!Object.hasOwn(BOOKATLAS_TABLES, table)) throw new Error('Unknown BooksAtlas table');
  return BOOKATLAS_TABLES[table];
}
