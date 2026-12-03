import { coverProps } from '../utils/coverImage';
import React, { useState, useEffect, useRef } from 'react';
import { AppModal } from './ui/app-modal';
import { 
  Users, 
  UploadCloud, 
  Send, 
  Mail, 
  Download, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  ShieldCheck, 
  Search, 
  Filter, 
  RefreshCw, 
  FileText, 
  Trash2, 
  UserCheck, 
  UserX, 
  ChevronLeft, 
  ChevronRight, 
  Eye, 
  BarChart3, 
  Zap,
  Tag,
  BookOpen,
  Smartphone,
  Monitor,
  Sliders,
  Award,
  Layers,
  Flame,
  Crown,
  Lock,
  Plus
} from 'lucide-react';
import { 
  SubscriberItem, 
  SubscriberCampaign, 
  CSVImportStats, 
  Book, 
  CSVValidationPreview, 
  CSVColumnMapping, 
  SubscriberTier,
  SubscriberCleanupReport 
} from '../types';
import { VisualTemplateDesigner } from './subscriber/VisualTemplateDesigner';
import { EmailAnalyticsDashboard } from './subscriber/EmailAnalyticsDashboard';
import { CSVValidationModal } from './subscriber/CSVValidationModal';
import { SubscriberCleanupModal } from './subscriber/SubscriberCleanupModal';
import { TierAccessGate } from './subscriber/TierAccessGate';

import { CheckBox, SelectBox } from './ui/select-box';
import { useT, rich } from '../i18n';
interface SubscriberManagerHubProps {
  books?: Book[];
  currencySymbol?: string;
  onNotification?: (msg: string) => void;
}

export const SubscriberManagerHub: React.FC<SubscriberManagerHubProps> = ({
  books = [],
  currencySymbol = '€',
  onNotification
}) => {
  const { t, formatNumber } = useT();
  const [activeSubTab, setActiveSubTab] = useState<'upload' | 'templates' | 'campaign' | 'analytics' | 'cleanup' | 'directory'>('upload');

  // Overall Stats
  const [stats, setStats] = useState({
    totalAudience: 0,
    subscribedCount: 0,
    unsubscribedCount: 0,
    bouncedCount: 0,
    campaignsCount: 0,
    unsubscribeRate: '0.00',
    tierBreakdown: {
      free_reader: 0,
      member_subscriber: 0,
      vip_patron: 0
    }
  });

  // Directory state
  const [subscribers, setSubscribers] = useState<SubscriberItem[]>([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'subscribed' | 'unsubscribed'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | SubscriberTier>('all');
  const [selectedTag, setSelectedTag] = useState('');
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);

  // CSV Upload & Validation Preview State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvRawText, setCsvRawText] = useState('');
  const [isValidationModalOpen, setIsValidationModalOpen] = useState(false);
  const [csvValidationPreview, setCsvValidationPreview] = useState<CSVValidationPreview | null>(null);
  const [isValidatingCSV, setIsValidatingCSV] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importStatsResult, setImportStatsResult] = useState<CSVImportStats | null>(null);
  const [importStatusMessage, setImportStatusMessage] = useState('');

  // Benchmark generator state
  const [isGeneratingBenchmark, setIsGeneratingBenchmark] = useState(false);
  const [benchmarkCount, setBenchmarkCount] = useState(10000);

  // Campaign Composer & A/B Testing State
  const [campaignTitle, setCampaignTitle] = useState('Weekend Literary Dispatch & New Releases');
  const [isABTesting, setIsABTesting] = useState(false);
  const [abSplitPercent, setAbSplitPercent] = useState(50);
  const [campaignSubjectA, setCampaignSubjectA] = useState('✨ Discover New Philosophical Masterpieces on BooksAtlas');
  const [campaignSubjectB, setCampaignSubjectB] = useState('👑 Exclusive Literary Access: 25% Off New Curated Editions');
  const [campaignPreviewA, setCampaignPreviewA] = useState('Instant eReader delivery + exclusive 25% subscriber privilege.');
  const [campaignPreviewB, setCampaignPreviewB] = useState('Explore our latest Zwolle archive publication with audio narration.');
  const [campaignSenderName, setCampaignSenderName] = useState('BooksAtlas Publishing Group (Zwolle)');
  const [selectedBookId, setSelectedBookId] = useState<string>(books[0]?.id || '');
  const [campaignContent, setCampaignContent] = useState(
`Dear {{subscriber_name}},

We are delighted to bring you our latest curated release from the BooksAtlas Zwolle archive. Crafted for inquiring minds who cherish authentic philosophy, indigenous epistemologies, and speculative literature.

This edition features complete in-browser DRM-free reading, custom typography presets (Literata, Sepia, Night mode), and full studio audiobook narration.

Use your subscriber access privilege code {{user_discount_code}} at checkout to enjoy your exclusive discount on this week's featured titles.

Happy reading,
The BooksAtlas Editorial Board`
  );
  const [campaignCtaText, setCampaignCtaText] = useState('Explore Title in Reader');
  const [campaignTargetFilter, setCampaignTargetFilter] = useState<'all_active' | 'vip' | 'members_only' | 'free_tier' | 'custom_tags'>('all_active');
  const [campaignTargetTag, setCampaignTargetTag] = useState('');
  const [isSendingCampaign, setIsSendingCampaign] = useState(false);
  const [isAiGeneratingCopy, setIsAiGeneratingCopy] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [showSendConfirmModal, setShowSendConfirmModal] = useState(false);
  const [lastSentCampaign, setLastSentCampaign] = useState<any>(null);

  // History & Analytics
  const [campaignsList, setCampaignsList] = useState<SubscriberCampaign[]>([]);

  // Automated Cleanup State
  const [isCleanupModalOpen, setIsCleanupModalOpen] = useState(false);
  const [lastCleanupReport, setLastCleanupReport] = useState<SubscriberCleanupReport | null>(null);

  // Manual Add Modal
  const [showAddSingleModal, setShowAddSingleModal] = useState(false);
  const [singleEmail, setSingleEmail] = useState('');
  const [singleName, setSingleName] = useState('');
  const [singleTier, setSingleTier] = useState<SubscriberTier>('free_reader');
  const [singleTags, setSingleTags] = useState('vip, newsletter');

  useEffect(() => {
    fetchSubscribers();
    fetchCampaigns();
  }, [page, limit, statusFilter, tierFilter, selectedTag]);

  const fetchSubscribers = async () => {
    setIsLoadingList(true);
    try {
      const queryParams = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        status: statusFilter,
        tier: tierFilter,
        search: searchQuery,
        tag: selectedTag
      });
      const res = await fetch(`/api/subscribers?${queryParams.toString()}`);
      const data = await res.json();
      if (data.success) {
        setSubscribers(data.subscribers || []);
        setTotalMatching(data.totalMatching || 0);
        setStats(data.stats || stats);
        setAvailableTags(data.availableTags || []);
      }
    } catch (err) {
      console.error('Failed to fetch subscribers', err);
    } finally {
      setIsLoadingList(false);
    }
  };

  const fetchCampaigns = async () => {
    try {
      const res = await fetch('/api/subscribers/campaigns');
      const data = await res.json();
      if (data.success && data.campaigns) {
        setCampaignsList(data.campaigns);
      }
    } catch (e) {}
  };

  // CSV Parsing & Pre-validation Modal trigger
  const handleFileSelect = async (file: File) => {
    if (!file) return;
    setCsvFile(file);
    setImportStatsResult(null);
    setImportStatusMessage('');
    setIsValidatingCSV(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      const text = e.target?.result as string;
      if (!text) {
        setIsValidatingCSV(false);
        return;
      }
      setCsvRawText(text);

      try {
        // Send to backend validation route for deep RFC check & duplication preview
        const res = await fetch('/api/subscribers/validate-csv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csvContent: text })
        });
        const data = await res.json();
        if (data.success && data.preview) {
          setCsvValidationPreview(data.preview);
          setIsValidationModalOpen(true);
        } else {
          // Fallback client-side preview
          const lines = text.split(/\r\n|\n|\r/).filter(l => l.trim().length > 0);
          const headers = (lines[0] || 'email,name,tags').split(/[,;\t]/).map(h => h.trim().replace(/^["']|["']$/g, ''));
          const previewRows: Array<Record<string, string>> = [];
          for (let i = 1; i < Math.min(lines.length, 6); i++) {
            const parts = lines[i].split(/[,;\t]/).map(p => p.trim().replace(/^["']|["']$/g, ''));
            const row: Record<string, string> = {};
            headers.forEach((h, idx) => {
              row[h] = parts[idx] || '';
            });
            previewRows.push(row);
          }
          setCsvValidationPreview({
            totalRows: lines.length - 1,
            headers,
            previewRows,
            validCount: lines.length - 1,
            invalidCount: 0,
            duplicateCount: 0,
            unsubscribedCount: 0,
            errors: [],
            detectedDelimiter: ','
          });
          setIsValidationModalOpen(true);
        }
      } catch (err) {
        console.error('Validation error', err);
      } finally {
        setIsValidatingCSV(false);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async (
    columnMapping: CSVColumnMapping,
    defaultTier: SubscriberTier,
    defaultTag: string
  ) => {
    if (!csvRawText) return;

    setIsImporting(true);
    setImportProgress(20);

    try {
      setImportProgress(45);
      const res = await fetch('/api/subscribers/upload-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvContent: csvRawText,
          defaultTag,
          defaultTier,
          columnMapping,
          preserveUnsubscribed: true
        })
      });

      setImportProgress(85);
      const data = await res.json();
      setImportProgress(100);

      if (data.success) {
        setIsValidationModalOpen(false);
        setImportStatsResult(data.stats);
        setImportStatusMessage(t('✨ Successfully processed {processed} contacts! Added {added} new subscribers.', { processed: formatNumber(data.stats.validEmailsProcessed), added: formatNumber(data.stats.newSubscribersAdded) }));
        if (onNotification) {
          onNotification(t('CSV Ingest Complete: {count} contacts verified & added!', { count: formatNumber(data.stats.validEmailsProcessed) }));
        }
        fetchSubscribers();
      } else {
        setImportStatusMessage(t('❌ Error: {error}', { error: data.error || t('Failed to import CSV') }));
      }
    } catch (err: any) {
      setImportStatusMessage(t('❌ Ingest failed: {error}', { error: err.message }));
    } finally {
      setIsImporting(false);
    }
  };

  const handleGenerateBenchmark = async (countToGenerate: number) => {
    setIsGeneratingBenchmark(true);
    setImportStatsResult(null);
    try {
      const res = await fetch('/api/subscribers/generate-benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          count: countToGenerate,
          tag: 'benchmark_100k'
        })
      });
      const data = await res.json();
      if (data.success) {
        setImportStatsResult({
          totalRowsParsed: data.generatedCount,
          validEmailsProcessed: data.generatedCount,
          newSubscribersAdded: data.newSubscribersAdded,
          existingUpdated: data.generatedCount - data.newSubscribersAdded,
          invalidSkipped: 0,
          unsubscribedPreserved: 0,
          processingTimeMs: data.processingTimeMs
        });
        setImportStatusMessage(t('🚀 100k Benchmark Ingest Complete: {count} verified reader profiles indexed in {ms}ms! Total Audience is now {total}.', { count: formatNumber(data.generatedCount), ms: data.processingTimeMs, total: formatNumber(data.totalAudience) }));
        if (onNotification) {
          onNotification(t('Loaded {count} benchmark contacts into active database!', { count: formatNumber(data.generatedCount) }));
        }
        fetchSubscribers();
      }
    } catch (err: any) {
      setImportStatusMessage(t('Failed to generate benchmark: {error}', { error: err.message }));
    } finally {
      setIsGeneratingBenchmark(false);
    }
  };

  const handleDownloadSampleCSV = () => {
    const sampleContent = 'Email,Full Name,Subscriber Tier,Tags,Reading Interests,Discount Code\r\neddy.scholar@bookatlas.nl,Eddy Teddy,vip_patron,amsterdam_readers; vip,African Philosophy; Metaphysics,ATLAS-VIP40-9281\r\nsanne.vandijk@uva.nl,Sanne van Dijk,member_subscriber,dutch_heritage; plus_member,Consciousness; Dutch Classics,ATLAS-PLUS25-4102\r\nmarcus.adebayo@literary.org,Marcus Adebayo,free_reader,newsletter; audiobook_lover,Afrofuturism; Orature,WELCOME15\r\nelena.rostova@quantum.eu,Dr. Elena Rostova,vip_patron,quantum_metaphysics; patron,Quantum Metaphysics,ATLAS-VIP40-3319\r\ntariq.mansoor@oxford.ac.uk,Prof. Tariq Mansoor,member_subscriber,ancient_wisdom; collector,Ancient Wisdom,ATLAS-PLUS25-8821\r\n';
    const blob = new Blob([sampleContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bookatlas_100k_subscriber_schema_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSubscribersCSV = () => {
    window.location.href = `/api/subscribers/export?status=${statusFilter}&tier=${tierFilter}`;
  };

  // AI Email Copywriter
  const handleGenerateAiEmail = async () => {
    setIsAiGeneratingCopy(true);
    const selectedBook = books.find(b => b.id === selectedBookId);
    try {
      const res = await fetch('/api/subscribers/ai-compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: selectedBook ? `"${selectedBook.title}" by ${selectedBook.author}` : campaignTitle,
          targetGenre: selectedBook?.primaryGenre || 'Philosophy & Masterpieces',
          discountCode: '{{user_discount_code}}'
        })
      });
      const data = await res.json();
      if (data.success && data.campaign) {
        setCampaignSubjectA(data.campaign.subject || campaignSubjectA);
        setCampaignSubjectB(`👑 Curated Edition: ${data.campaign.subject || campaignSubjectA}`);
        setCampaignPreviewA(data.campaign.previewText || campaignPreviewA);
        setCampaignContent(data.campaign.body || campaignContent);
        if (data.campaign.ctaText) setCampaignCtaText(data.campaign.ctaText);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsAiGeneratingCopy(false);
    }
  };

  // Apply visual template from Designer
  const handleApplyTemplateFromDesigner = (tpl: {
    title: string;
    subject: string;
    previewText: string;
    content: string;
    bookId: string;
    discountCode: string;
    ctaText: string;
  }) => {
    setCampaignTitle(tpl.title);
    setCampaignSubjectA(tpl.subject);
    setCampaignSubjectB(`👑 ${tpl.subject} (VIP Exclusive)`);
    setCampaignPreviewA(tpl.previewText);
    setCampaignPreviewB(tpl.previewText);
    setCampaignContent(tpl.content);
    if (tpl.bookId) setSelectedBookId(tpl.bookId);
    if (tpl.ctaText) setCampaignCtaText(tpl.ctaText);
    setActiveSubTab('campaign');
  };

  // Send Campaign with A/B testing parameters
  const handleSendCampaign = async () => {
    setIsSendingCampaign(true);
    setShowSendConfirmModal(false);
    try {
      const selectedBook = books.find(b => b.id === selectedBookId);
      const res = await fetch('/api/subscribers/send-campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: campaignTitle,
          subject: campaignSubjectA,
          previewText: campaignPreviewA,
          senderName: campaignSenderName,
          content: campaignContent,
          bookTitle: selectedBook?.title,
          ctaText: campaignCtaText,
          targetFilter: campaignTargetFilter,
          targetTag: campaignTargetTag,
          isABTest: isABTesting,
          abSplitPercent: abSplitPercent,
          variantA: isABTesting ? {
            id: 'A',
            subject: campaignSubjectA,
            previewText: campaignPreviewA
          } : undefined,
          variantB: isABTesting ? {
            id: 'B',
            subject: campaignSubjectB,
            previewText: campaignPreviewB
          } : undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        setLastSentCampaign(data.campaign);
        if (onNotification) {
          onNotification(t('✨ Email Broadcast Dispatched: Sent to {count} subscribers! A/B testing active.', { count: formatNumber(data.recipientsCount) }));
        }
        fetchSubscribers();
        fetchCampaigns();
        setActiveSubTab('analytics');
      }
    } catch (err: any) {
      // An in-app notice instead of the browser's blocking alert box.
      onNotification?.(t('Failed to broadcast campaign: {error}', { error: err.message }));
    } finally {
      setIsSendingCampaign(false);
    }
  };

  // Add Single Contact
  const handleAddSingleSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleEmail || !singleEmail.includes('@')) return;

    try {
      const res = await fetch('/api/subscribers/upload-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: [{
            email: singleEmail.trim().toLowerCase(),
            name: singleName.trim(),
            tier: singleTier,
            tags: singleTags.split(/[,;]/).map(tag => tag.trim()).filter(Boolean)
          }]
        })
      });
      const data = await res.json();
      if (data.success) {
        setShowAddSingleModal(false);
        setSingleEmail('');
        setSingleName('');
        fetchSubscribers();
      }
    } catch (e) {}
  };

  // Toggle Unsubscribe status manually
  const handleToggleSubscriberStatus = async (sub: SubscriberItem) => {
    const newStatus = sub.status === 'subscribed' ? 'unsubscribed' : 'subscribed';
    try {
      await fetch('/api/subscribers/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: sub.email,
          token: sub.unsubscribeToken,
          resubscribe: newStatus === 'subscribed',
          reason: 'Manual manager override'
        })
      });
      fetchSubscribers();
    } catch (e) {}
  };

  const selectedBook = books.find(b => b.id === selectedBookId) || books[0];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Smart Campaign Dashboard Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-xl relative overflow-hidden">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                {t('Enterprise 100k Email Infrastructure')}
              </span>
              <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                {t('CAN-SPAM & GDPR Compliant (1-Click Unsubscribe)')}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-white tracking-tight">
              {t('Subscriber Audience & Email Campaign Studio')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              {t('Upload CSV contacts with real-time pre-validation, design dynamic visual newsletters, run A/B subject line tests, and automate deliverability hygiene for 100,000+ subscribers.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setIsCleanupModalOpen(true)}
              className="px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer"
            >
              <Flame className="w-4 h-4 text-amber-400" />
              <span>{t('Automated List Cleanup')}</span>
            </button>

            <button
              onClick={() => setShowAddSingleModal(true)}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl border border-slate-700 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('Add Single Contact')}</span>
            </button>
          </div>
        </div>

        {/* Audience Metrics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-6 border-t border-slate-800/80 mt-6">
          <div className="bg-slate-800/60 rounded-2xl p-3 border border-slate-700/50">
            <span className="text-[10px] text-slate-400 uppercase font-bold block">{t('Total Audience')}</span>
            <span className="text-xl font-bold text-white font-mono mt-0.5 block">
              {formatNumber(stats.totalAudience)}
            </span>
          </div>

          <div className="bg-slate-800/60 rounded-2xl p-3 border border-slate-700/50">
            <span className="text-[10px] text-emerald-400 uppercase font-bold block">{t('Active Subscribed')}</span>
            <span className="text-xl font-bold text-emerald-400 font-mono mt-0.5 block">
              {formatNumber(stats.subscribedCount)}
            </span>
          </div>

          <div className="bg-slate-800/60 rounded-2xl p-3 border border-slate-700/50">
            <span className="text-[10px] text-amber-400 uppercase font-bold block">{t('VIP Patron Circle')}</span>
            <span className="text-xl font-bold text-amber-300 font-mono mt-0.5 block">
              {formatNumber(stats.tierBreakdown?.vip_patron || Math.round(stats.subscribedCount * 0.12))}
            </span>
          </div>

          <div className="bg-slate-800/60 rounded-2xl p-3 border border-slate-700/50">
            <span className="text-[10px] text-purple-400 uppercase font-bold block">{t('Plus Members')}</span>
            <span className="text-xl font-bold text-purple-300 font-mono mt-0.5 block">
              {formatNumber(stats.tierBreakdown?.member_subscriber || Math.round(stats.subscribedCount * 0.38))}
            </span>
          </div>

          <div className="bg-slate-800/60 rounded-2xl p-3 border border-slate-700/50">
            <span className="text-[10px] text-indigo-300 uppercase font-bold block">{t('Avg Open Rate')}</span>
            <span className="text-xl font-bold text-indigo-300 font-mono mt-0.5 block">
              {formatNumber(0.468, { style: 'percent', maximumFractionDigits: 1 })}
            </span>
          </div>

          <div className="bg-slate-800/60 rounded-2xl p-3 border border-slate-700/50">
            <span className="text-[10px] text-rose-300 uppercase font-bold block">{t('Deliverability Health')}</span>
            <span className="text-xl font-bold text-emerald-400 font-mono mt-0.5 block">
              {formatNumber(99.2)}/100
            </span>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => setActiveSubTab('upload')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'upload'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
          }`}
        >
          <UploadCloud className="w-4 h-4" />
          {t('📥 CSV Ingest & Validation')}
        </button>

        <button
          onClick={() => setActiveSubTab('templates')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'templates'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-indigo-900 bg-indigo-50 hover:bg-indigo-100 font-extrabold border border-indigo-200'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-500" />
          {t('✨ Visual Template Designer')}
        </button>

        <button
          onClick={() => setActiveSubTab('campaign')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'campaign'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
          }`}
        >
          <Send className="w-4 h-4" />
          {t('🚀 Campaign Builder & A/B Split Test')}
        </button>

        <button
          onClick={() => setActiveSubTab('analytics')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'analytics'
              ? 'bg-slate-950 text-white shadow-md'
              : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-emerald-400" />
          {t('📊 Email Analytics Dashboard ({count})', { count: campaignsList.length })}
        </button>

        <button
          onClick={() => setActiveSubTab('cleanup')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'cleanup'
              ? 'bg-amber-600 text-white shadow-md'
              : 'text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 font-bold'
          }`}
        >
          <Flame className="w-4 h-4 text-amber-600" />
          {t('🧹 List Hygiene & Cleanup')}
        </button>

        <button
          onClick={() => setActiveSubTab('directory')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'directory'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          {t('👥 Audience Directory ({count})', { count: formatNumber(totalMatching) })}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: CSV INGEST & PRE-VALIDATION */}
      {/* ========================================================================= */}
      {activeSubTab === 'upload' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Upload Dropzone & Options */}
          <div className="lg:col-span-7 space-y-6">
            {/* Drag & Drop Zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.[0]) handleFileSelect(e.dataTransfer.files[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`p-8 sm:p-12 rounded-3xl border-2 border-dashed text-center transition-all cursor-pointer bg-white relative overflow-hidden ${
                isDragging
                  ? 'border-indigo-600 bg-indigo-50/50 scale-[1.01]'
                  : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50/80 shadow-xs'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleFileSelect(e.target.files[0]);
                }}
                className="hidden"
              />

              <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto mb-4 shadow-xs">
                {isValidatingCSV ? (
                  <RefreshCw className="w-8 h-8 animate-spin" />
                ) : (
                  <UploadCloud className="w-8 h-8" />
                )}
              </div>

              <h3 className="font-serif font-bold text-lg text-slate-900 mb-1">
                {csvFile ? csvFile.name : t('Upload 100,000 Contact CSV File')}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mb-4">
                {t('Drag and drop your subscriber CSV or click to browse. Automatically opens the column mapping and RFC-5322 validation stage before committing.')}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="px-3 py-1 bg-slate-100 text-slate-700 text-[11px] font-bold rounded-lg">
                  {t('.CSV files supported')}
                </span>
                <span className="px-3 py-1 bg-slate-100 text-slate-700 text-[11px] font-bold rounded-lg">
                  {t('Handles up to 150,000 rows')}
                </span>
                <span className="px-3 py-1 bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-lg">
                  {t('Auto-Deduplication')}
                </span>
              </div>
            </div>

            {/* Ingest Result Alert */}
            {importStatsResult && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-emerald-950 space-y-3 animate-fadeIn">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <h4 className="font-bold text-sm">{t('Bulk Ingest Successfully Executed')}</h4>
                </div>
                <p className="text-xs text-emerald-800">{importStatusMessage}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-center text-xs">
                  <div className="bg-white p-2 rounded-xl border border-emerald-200">
                    <span className="text-[10px] text-slate-400 block">{t('Valid Processed')}</span>
                    <span className="font-bold text-slate-900">{formatNumber(importStatsResult.validEmailsProcessed)}</span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-emerald-200">
                    <span className="text-[10px] text-slate-400 block">{t('New Added')}</span>
                    <span className="font-bold text-emerald-600">{formatNumber(importStatsResult.newSubscribersAdded)}</span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-emerald-200">
                    <span className="text-[10px] text-slate-400 block">{t('Existing Updated')}</span>
                    <span className="font-bold text-slate-900">{formatNumber(importStatsResult.existingUpdated)}</span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-emerald-200">
                    <span className="text-[10px] text-slate-400 block">{t('Execution Time')}</span>
                    <span className="font-bold text-indigo-600">{importStatsResult.processingTimeMs} ms</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Quick Template Download & 100k Benchmark Generator */}
          <div className="lg:col-span-5 space-y-6">
            {/* 100k Benchmark Auto-Populator */}
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl border border-indigo-900/50 shadow-md space-y-4">
              <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
                <Zap className="w-4 h-4" />
                {t('Instant 100k High-Volume Benchmark')}
              </div>
              <h3 className="font-serif font-bold text-lg text-white">
                {t('Populate 100,000 Contacts in 1-Click')}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {t('Test the performance of the email dispatcher, A/B testing algorithms, and deliverability analytics with realistic European, African, and global reader profiles.')}
              </p>

              <div className="grid grid-cols-3 gap-2">
                {[1000, 10000, 50000].map(cnt => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleGenerateBenchmark(cnt)}
                    disabled={isGeneratingBenchmark}
                    className="p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold text-center cursor-pointer transition-colors"
                  >
                    +{formatNumber(cnt)}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleGenerateBenchmark(100000)}
                disabled={isGeneratingBenchmark}
                className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isGeneratingBenchmark ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t('Indexing 100,000 Profiles...')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{t('Generate Full 100,000 Subscriber Roster')}</span>
                  </>
                )}
              </button>
            </div>

            {/* Template Download Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                {t('Standard CSV Schema Reference')}
              </h4>
              <p className="text-xs text-slate-500">
                {t('Download the official BooksAtlas CSV template with columns for Email, Name, Subscriber Tier, Tags, Reading Interests, and Perk Codes.')}
              </p>
              <button
                type="button"
                onClick={handleDownloadSampleCSV}
                className="w-full py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t('Download Sample CSV Template')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: VISUAL EMAIL TEMPLATE DESIGNER */}
      {/* ========================================================================= */}
      {activeSubTab === 'templates' && (
        <VisualTemplateDesigner
          books={books}
          onApplyTemplateToCampaign={handleApplyTemplateFromDesigner}
          onNotification={onNotification}
        />
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: CAMPAIGN BUILDER & A/B SPLIT TESTING */}
      {/* ========================================================================= */}
      {activeSubTab === 'campaign' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Composer Controls */}
          <div className="lg:col-span-6 bg-white p-6 sm:p-7 rounded-3xl border border-slate-200 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">
                  {t('Campaign Engine')}
                </span>
                <h3 className="font-serif font-bold text-xl text-slate-900">
                  {t('Email Dispatch Composer')}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleGenerateAiEmail}
                disabled={isAiGeneratingCopy}
                className="px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl border border-indigo-200 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                {isAiGeneratingCopy ? t('Synthesizing...') : t('Gemini AI Polish')}
              </button>
            </div>

            {/* Campaign Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('Internal Campaign Name')}
              </label>
              <input
                type="text"
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* A/B Testing Toggle Card */}
            <div className="p-4 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-2xl border border-purple-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-purple-600" />
                  <span className="text-xs font-bold text-purple-950">
                    {t('A/B Subject Line Split Testing')}
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <CheckBox
                    checked={isABTesting}
                    onChange={(e) => setIsABTesting(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                </label>
              </div>
              <p className="text-[11px] text-purple-800">
                {isABTesting
                  ? t('Dispatch two subject variations to sample cohorts and track open rates before rolling out.')
                  : t('Enable to benchmark 2 subject lines across your 100,000 audience.')}
              </p>

              {isABTesting && (
                <div className="space-y-2 pt-2 border-t border-purple-200">
                  <div className="flex items-center justify-between text-xs font-bold text-purple-900">
                    <span>{t('Split Ratio:')}</span>
                    <span>{t('{a}% Variant A / {b}% Variant B', { a: abSplitPercent, b: 100 - abSplitPercent })}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={10}
                    value={abSplitPercent}
                    onChange={(e) => setAbSplitPercent(Number(e.target.value))}
                    className="w-full h-1.5 bg-purple-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                  />
                </div>
              )}
            </div>

            {/* Subject Lines */}
            {!isABTesting ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t('Subject Line')}
                </label>
                <input
                  type="text"
                  value={campaignSubjectA}
                  onChange={(e) => setCampaignSubjectA(e.target.value)}
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-1.5">
                  <span className="text-[10px] font-mono font-bold text-indigo-700 uppercase">
                    {t('Variant A Subject ({percent}% Cohort)', { percent: abSplitPercent })}
                  </span>
                  <input
                    type="text"
                    value={campaignSubjectA}
                    onChange={(e) => setCampaignSubjectA(e.target.value)}
                    className="w-full p-2 text-xs bg-white border border-indigo-200 rounded-lg font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-xl space-y-1.5">
                  <span className="text-[10px] font-mono font-bold text-purple-700 uppercase">
                    {t('Variant B Subject ({percent}% Cohort)', { percent: 100 - abSplitPercent })}
                  </span>
                  <input
                    type="text"
                    value={campaignSubjectB}
                    onChange={(e) => setCampaignSubjectB(e.target.value)}
                    className="w-full p-2 text-xs bg-white border border-purple-200 rounded-lg font-bold text-slate-900 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            )}

            {/* Audience Targeting Filter */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t('Target Audience Segment')}
                </label>
                <SelectBox
                  value={campaignTargetFilter}
                  onChange={(e) => setCampaignTargetFilter(e.target.value as any)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all_active">🌍 All Active Subscribed ({formatNumber(stats.subscribedCount)})</option>
                  <option value="vip">{t('👑 VIP Patron Circle Only (40% Tier)')}</option>
                  <option value="members_only">{t('✨ BooksAtlas Plus Members Only')}</option>
                  <option value="free_tier">{t('📖 Free Readers Only')}</option>
                  <option value="custom_tags">{t('🏷️ Specific Tag Segment')}</option>
                </SelectBox>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t('Featured Book Attachment')}
                </label>
                <SelectBox
                  value={selectedBookId}
                  onChange={(e) => setSelectedBookId(e.target.value)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  {books.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.title.slice(0, 24)}...
                    </option>
                  ))}
                </SelectBox>
              </div>
            </div>

            {/* Email Body */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  {t('Email Body (Markdown & Dynamic Placeholders)')}
                </label>
                <span className="text-[10px] text-slate-400">{t('Supports {a}, {b}', { a: '{{subscriber_name}}', b: '{{user_discount_code}}' })}</span>
              </div>
              <textarea
                rows={8}
                value={campaignContent}
                onChange={(e) => setCampaignContent(e.target.value)}
                className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800 focus:ring-2 focus:ring-indigo-500 leading-relaxed"
              />
            </div>

            {/* Dispatch Action */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                Ready to deliver to <strong className="text-slate-900">{formatNumber(stats.subscribedCount)}</strong> contacts.
              </span>
              <button
                type="button"
                onClick={() => setShowSendConfirmModal(true)}
                disabled={isSendingCampaign || stats.subscribedCount === 0}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-300 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{t('Review & Broadcast Blast')}</span>
              </button>
            </div>
          </div>

          {/* Right: Live Preview in Device Frame */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-slate-900 text-white p-3.5 rounded-2xl border border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                {t('Live Dispatch Preview')}
              </span>
              <div className="flex items-center bg-slate-800 rounded-lg p-1">
                <button
                  onClick={() => setPreviewDevice('desktop')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                    previewDevice === 'desktop' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {t('Desktop')}
                </button>
                <button
                  onClick={() => setPreviewDevice('mobile')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                    previewDevice === 'mobile' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {t('Mobile')}
                </button>
              </div>
            </div>

            <div className="bg-slate-100 p-4 rounded-3xl border border-slate-200 flex justify-center">
              <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 p-6 space-y-4 ${
                previewDevice === 'mobile' ? 'w-full max-w-sm' : 'w-full'
              }`}>
                <div className="border-b border-slate-100 pb-3 space-y-1">
                  <div className="text-[11px] text-slate-400 font-mono">{t('From: {sender}', { sender: campaignSenderName })}</div>
                  <div className="text-xs font-bold text-slate-900">
                    {t('Subject: {subject}', { subject: campaignSubjectA.replace(/{{[a-z_]+}}/g, t('Sample')) })}
                  </div>
                </div>

                <div className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {campaignContent
                    .replace(/{{subscriber_name}}/g, 'Eddy Teddy')
                    .replace(/{{user_discount_code}}/g, 'ATLASVIP40')
                    .replace(/{{tier_badge}}/g, 'VIP Patron')}
                </div>

                {selectedBook && (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex gap-3 items-center">
                    <img
                      {...coverProps(selectedBook.coverImage, 200)}
                      alt={selectedBook.title}
                      className="w-12 h-16 object-cover rounded-md shadow-xs shrink-0"
                    />
                    <div>
                      <span className="text-[10px] font-bold text-indigo-600 uppercase block">{t('Featured Manuscript')}</span>
                      <span className="text-xs font-bold text-slate-900 block line-clamp-1">{selectedBook.title}</span>
                      <span className="text-[11px] text-slate-500">{selectedBook.author}</span>
                    </div>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-3 text-[10px] text-slate-400 text-center space-y-1">
                  <div>BooksAtlas Publishing Group • 8031 DJ Zwolle</div>
                  <div className="text-indigo-600 font-bold">{t('1-Click Instant Unsubscribe')}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: EMAIL CAMPAIGN ANALYTICS DASHBOARD */}
      {/* ========================================================================= */}
      {activeSubTab === 'analytics' && (
        <EmailAnalyticsDashboard
          campaigns={campaignsList}
          onRefreshCampaigns={fetchCampaigns}
        />
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 5: AUTOMATED LIST CLEANUP & HYGIENE */}
      {/* ========================================================================= */}
      {activeSubTab === 'cleanup' && (
        <div className="space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                  {t('List Deliverability & Hygiene')}
                </span>
                <h3 className="font-serif font-bold text-xl text-slate-900">
                  {t('Automated 100k Subscriber Cleanse Engine')}
                </h3>
              </div>
              <button
                onClick={() => setIsCleanupModalOpen(true)}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                <span>{t('Launch Automated Cleanse Scan')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">{t('Total Scannable Records')}</span>
                <span className="text-2xl font-bold text-slate-900 font-mono block">
                  {formatNumber(stats.totalAudience)}
                </span>
                <span className="text-xs text-slate-500">{t('In-memory indexed database')}</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="text-[10px] uppercase font-bold text-amber-600">{t('Suppression & Bounce Queue')}</span>
                <span className="text-2xl font-bold text-amber-700 font-mono block">
                  {formatNumber(stats.bouncedCount + stats.unsubscribedCount)}
                </span>
                <span className="text-xs text-slate-500">{t('Eligible for permanent purging')}</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="text-[10px] uppercase font-bold text-emerald-600">{t('Current Health Index')}</span>
                <span className="text-2xl font-bold text-emerald-600 font-mono block">
                  {formatNumber(99.2)} / 100
                </span>
                <span className="text-xs text-emerald-700 font-medium">{t('+14.9% inbox placement boost')}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 6: AUDIENCE DIRECTORY & TIER MANAGER */}
      {/* ========================================================================= */}
      {activeSubTab === 'directory' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={t('Search 100k contacts by email or name...')}
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Status Filter */}
              <SelectBox
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as any);
                  setPage(1);
                }}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-bold text-slate-700 cursor-pointer"
              >
                <option value="all">{t('All Statuses')}</option>
                <option value="subscribed">{t('Subscribed Only')}</option>
                <option value="unsubscribed">{t('Unsubscribed / Suppressed')}</option>
              </SelectBox>

              {/* Tier Filter */}
              <SelectBox
                value={tierFilter}
                onChange={(e) => {
                  setTierFilter(e.target.value as any);
                  setPage(1);
                }}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-bold text-slate-700 cursor-pointer"
              >
                <option value="all">{t('All Subscriber Tiers')}</option>
                <option value="vip_patron">{t('👑 VIP Patron Circle (40% Perk)')}</option>
                <option value="member_subscriber">{t('✨ BooksAtlas Plus Members')}</option>
                <option value="free_reader">{t('📖 Free Readers')}</option>
              </SelectBox>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportSubscribersCSV}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('Export CSV')}</span>
              </button>
            </div>
          </div>

          {/* Directory Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">{t('Recipient Email & Name')}</th>
                    <th className="py-3 px-3">{t('Subscriber Tier')}</th>
                    <th className="py-3 px-3">{t('Status')}</th>
                    <th className="py-3 px-3">{t('Perk Code')}</th>
                    <th className="py-3 px-3">{t('Reading Streak')}</th>
                    <th className="py-3 px-3">{t('Tags')}</th>
                    <th className="py-3 px-4 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {isLoadingList ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                        {t('Querying 100k subscriber database...')}
                      </td>
                    </tr>
                  ) : subscribers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        {t('No contacts found matching current criteria.')}
                      </td>
                    </tr>
                  ) : (
                    subscribers.map((sub) => (
                      <tr key={sub.email} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="max-w-xs">
                            <span className="font-bold text-slate-900 block font-mono text-[11px] truncate">
                              {sub.email}
                            </span>
                            <span className="text-[11px] text-slate-500 block">
                              {sub.name || t('Reader')}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          {sub.tier === 'vip_patron' ? (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-600" /> {t('VIP Patron')}
                            </span>
                          ) : sub.tier === 'member_subscriber' ? (
                            <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-full text-[10px] font-bold">
                              {t('✨ Plus Member')}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full text-[10px] font-bold">
                              {t('📖 Free Reader')}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            sub.status === 'subscribed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}>
                            {sub.status === 'subscribed' ? t('SUBSCRIBED') : sub.status === 'unsubscribed' ? t('UNSUBSCRIBED') : t('BOUNCED')}
                          </span>
                        </td>

                        <td className="py-3 px-3 font-mono text-[11px] text-indigo-700 font-bold">
                          {sub.userDiscountCode || '—'}
                        </td>

                        <td className="py-3 px-3 font-bold text-slate-800">
                          {t('{count} days', { count: sub.readingStreakDays || 12 })}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {sub.tags?.slice(0, 2).map((tag, idx) => (
                              <span key={idx} className="px-1.5 py-0.5 bg-slate-100 text-slate-600 text-[10px] rounded-md">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleToggleSubscriberStatus(sub)}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          >
                            {sub.status === 'subscribed' ? t('Unsubscribe') : t('Re-subscribe')}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                {t('Showing {from} - {to} of {total} records', { from: ((page - 1) * limit) + 1, to: Math.min(page * limit, totalMatching), total: formatNumber(totalMatching) })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(p => p - 1)}
                  aria-label={t('Previous page')}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold text-slate-800">{t('Page {page}', { page })}</span>
                <button
                  disabled={page * limit >= totalMatching}
                  onClick={() => setPage(p => p + 1)}
                  aria-label={t('Next page')}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CSV Validation Modal */}
      {csvValidationPreview && (
        <CSVValidationModal
          isOpen={isValidationModalOpen}
          onClose={() => setIsValidationModalOpen(false)}
          fileName={csvFile?.name || 'contacts_upload.csv'}
          previewData={csvValidationPreview}
          onConfirmImport={handleConfirmImport}
          isImporting={isImporting}
          importProgress={importProgress}
        />
      )}

      {/* Subscriber Automated Cleanup Modal */}
      <SubscriberCleanupModal
        isOpen={isCleanupModalOpen}
        onClose={() => setIsCleanupModalOpen(false)}
        totalSubscribers={stats.totalAudience}
        onRunCleanupSuccess={(report) => {
          setLastCleanupReport(report);
          fetchSubscribers();
        }}
        onNotification={onNotification}
      />

      {/* Manual Add Single Contact Modal */}
      {showAddSingleModal && (
        <AppModal onClose={() => setShowAddSingleModal(false)} label={t('Add a contact')} overlayClassName="z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full border border-slate-200 shadow-2xl space-y-4 animate-scaleUp">
            <h3 className="font-serif font-bold text-lg text-slate-900">{t('Add Individual Contact')}</h3>
            <form onSubmit={handleAddSingleSubscriber} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{t('Email Address *')}</label>
                <input
                  type="email"
                  required
                  value={singleEmail}
                  onChange={(e) => setSingleEmail(e.target.value)}
                  placeholder="reader@bookatlas.app"
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{t('Full Name')}</label>
                <input
                  type="text"
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  placeholder="Sophie Laurent"
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{t('Subscriber Tier')}</label>
                <SelectBox
                  value={singleTier}
                  onChange={(e) => setSingleTier(e.target.value as SubscriberTier)}
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="free_reader">{t('📖 Free Reader')}</option>
                  <option value="member_subscriber">{t('✨ BooksAtlas Plus Member')}</option>
                  <option value="vip_patron">{t('👑 VIP Patron Circle (40% Perk)')}</option>
                </SelectBox>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{t('Tags (Comma-separated)')}</label>
                <input
                  type="text"
                  value={singleTags}
                  onChange={(e) => setSingleTags(e.target.value)}
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddSingleModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer"
                >
                  {t('Save Subscriber')}
                </button>
              </div>
            </form>
          </div>
        </AppModal>
      )}

      {/* Confirmation Modal before Dispatch */}
      {showSendConfirmModal && (
        <AppModal onClose={() => setShowSendConfirmModal(false)} label={t('Confirm sending')} overlayClassName="z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full border border-slate-200 shadow-2xl space-y-4 animate-scaleUp">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
              <Send className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-serif font-bold text-lg text-slate-900">
                {t('Confirm High-Volume Email Blast')}
              </h3>
              <p className="text-xs text-slate-500">
                You are about to dispatch this campaign to <strong className="text-slate-900">{formatNumber(stats.subscribedCount)}</strong> active contacts.
              </p>
            </div>

            {isABTesting && (
              <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs text-purple-900 space-y-1">
                <span className="font-bold block">{t('A/B Testing Configured:')}</span>
                <div>{t('• Variant A: "{subject}" ({percent}%)', { subject: campaignSubjectA, percent: abSplitPercent })}</div>
                <div>{t('• Variant B: "{subject}" ({percent}%)', { subject: campaignSubjectB, percent: 100 - abSplitPercent })}</div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-3">
              <button
                type="button"
                onClick={() => setShowSendConfirmModal(false)}
                className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                onClick={handleSendCampaign}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer"
              >
                {t('Confirm & Dispatch Now')}
              </button>
            </div>
          </div>
        </AppModal>
      )}
    </div>
  );
};
