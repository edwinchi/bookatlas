import { coverProps } from '../utils/coverImage';
import React, { useState } from 'react';
import { AppModal } from './ui/app-modal';
import {
  X,
  Trash2,
  ShoppingBag,
  Sparkles,
  ArrowRight,
  Check,
  ShieldCheck,
  Tag,
  BookOpen,
  Headphones,
  Bitcoin,
} from 'lucide-react';
import { CartItem } from '../types';
import {
  calculateCartSubtotal,
  calculateCartSuperPoints,
  applyPromoDiscount,
  DEMO_CHECKOUT_NOTICE,
} from '../utils/cart';
import { usePayments } from './checkout/usePayments';
import { MobileMoneyPay } from './checkout/MobileMoneyPay';

import { CheckBox } from './ui/select-box';
import { useT, rich } from '../i18n';
interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onRemoveItem: (index: number) => void;
  onCheckout: () => boolean;
  isAuthenticated: boolean;
  currencySymbol?: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  onRemoveItem,
  onCheckout,
  isAuthenticated,
}) => {
  const { t, formatPrice } = useT();
  const [promoCode, setPromoCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [promoError, setPromoError] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [demoResult, setDemoResult] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  // EU Consumer Rights Directive art. 16(m): immediate access needs express consent and acknowledgement.
  const [waiver, setWaiver] = useState(false);
  const [method, setMethod] = useState<'card' | 'crypto'>('card');
  // With Stripe connected the order is paid on Stripe's page, in euros with VAT included.
  const payments = usePayments();
  const live = payments.enabled || payments.crypto || payments.mobileMoney.length > 0;

  if (!isOpen) return null;

  const rawSubtotal = calculateCartSubtotal(cart);
  const discountAmount = Number(((rawSubtotal * discountPercent) / 100).toFixed(2));
  const total = Math.max(0, Number((rawSubtotal - discountAmount).toFixed(2)));
  const totalSuperPoints = calculateCartSuperPoints(cart);

  const applyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const result = applyPromoDiscount(rawSubtotal, promoCode);
    if (result.valid) {
      setDiscountPercent(result.discountPercent);
      setPromoApplied(true);
      setPromoError('');
    } else {
      setPromoError(result.error || t('Invalid promo code. Try "BOOKATLAS20" for 20% off.'));
    }
  };

  const handleCompleteOrder = async (via: 'card' | 'crypto' = 'card') => {
    if (!onCheckout()) return;
    setCheckoutError('');
    if (live) {
      setIsCheckingOut(true);
      setMethod(via);
      try {
        const ids = cart.map((item) => item.book.id);
        const { url } = via === 'crypto' ? await payments.startCryptoCheckout(ids, waiver) : await payments.startCheckout(ids, waiver);
        window.location.assign(url);
      } catch (error) {
        setCheckoutError(error instanceof Error ? error.message : t('Checkout could not start. Please retry.'));
        setIsCheckingOut(false);
      }
      return;
    }
    setDemoResult('');
    setIsCheckingOut(true);
    setTimeout(() => {
      setIsCheckingOut(false);
      setDemoResult(t(DEMO_CHECKOUT_NOTICE));
    }, 700);
  };

  return (
    <AppModal onClose={onClose} label={t('Shopping cart')} overlayClassName="z-50 overflow-hidden bg-black/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200">
      <div 
        aria-labelledby="cart-dialog-title"
        className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-250"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Cart Header */}
        <div className="p-5 border-b border-gray-200 flex items-center justify-between bg-gray-50/70">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#bf0000]" />
            <h2 id="cart-dialog-title" className="text-base font-bold text-gray-900">{t('Your Shopping Cart')}</h2>
            <span className="text-xs bg-[#bf0000]/10 text-[#bf0000] px-2 py-0.5 rounded-full font-bold">
              {cart.length}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label={t('Close shopping cart')}
            className="grid min-h-11 min-w-11 place-items-center rounded-lg text-gray-500 hover:bg-gray-200/60 hover:text-gray-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-16 h-16 bg-gray-100 text-gray-400 rounded-full flex items-center justify-center mx-auto">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-gray-900">{t('Your cart is empty')}</h3>
              <p className="text-xs text-gray-500 max-w-xs mx-auto">
                {t('Browse our curated eBook & Audiobook catalog to add titles to your digital cart.')}
              </p>
              <button
                onClick={onClose}
                className="mt-2 min-h-11 rounded-lg bg-[#bf0000] px-4 text-sm font-bold text-white hover:bg-[#a60000]"
              >
                {t('Browse Books')}
              </button>
            </div>
          ) : (
            cart.map((item, index) => (
              <div
                key={`${item.book.id}-${index}`}
                className="flex gap-3.5 p-3 rounded-xl border border-gray-200 bg-white shadow-2xs hover:border-gray-300 transition-colors"
              >
                <img
                  {...coverProps(item.book.coverImage, 80)}
                  alt={item.book.title}
                  className="w-16 aspect-[2/3] object-cover rounded-md shadow-xs border border-gray-200"
                  referrerPolicy="no-referrer"
                />

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1 text-[10px] text-gray-500 uppercase font-semibold">
                      {item.format === 'audiobook' ? (
                        <span className="flex items-center gap-0.5 text-indigo-700">
                          <Headphones className="w-2.5 h-2.5" /> {t('Audiobook')}
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 text-gray-700">
                          <BookOpen className="w-2.5 h-2.5" /> {t('eBook (EPUB)')}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-xs text-gray-900 line-clamp-1 leading-tight mt-0.5">
                      {item.book.title}
                    </h3>
                    <p className="text-[11px] text-gray-500 truncate">{item.book.author}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-sm font-extrabold text-gray-950">
                      {item.book.price === 0 ? t('Free') : formatPrice(item.book.price)}
                    </span>
                    <button
                      onClick={() => onRemoveItem(index)}
                      aria-label={t('Remove {title} from cart', { title: item.book.title })}
                      className="grid min-h-11 min-w-11 place-items-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-red-600"
                      title={t('Remove from cart')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Summary & Checkout Footer */}
        {cart.length > 0 && (
          <div className="p-5 border-t border-gray-200 bg-gray-50/80 space-y-4">
            {demoResult && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950">{demoResult}</p>}
            {checkoutError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{checkoutError}</p>}
            {!live && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-950">
              {t('Demo checkout only — no payment is taken and this demo does not verify a digital license.')}
            </p>
            )}
            
            {live && <p className="flex items-center gap-1.5 text-[11px] text-gray-500"><Tag className="h-3 w-3" aria-hidden />{t('Have a promo code? Pay by card and enter it on the secure payment page.')}</p>}
            {/* Promo Code Form (demo only; with Stripe, promotion codes are entered on the payment page) */}
            {!live && (
            <form onSubmit={applyPromo} className="space-y-1.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder={t('Promo code (e.g. BOOKATLAS20)')}
                    disabled={promoApplied}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white rounded-lg border border-gray-300 focus:outline-hidden focus:ring-1 focus:ring-[#bf0000] focus:border-[#bf0000] uppercase font-mono"
                  />
                  <Tag className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                </div>
                <button
                  type="submit"
                  disabled={promoApplied || !promoCode}
                  className="px-3 py-1.5 bg-gray-900 hover:bg-black text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {promoApplied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : t('Apply')}
                </button>
              </div>

              {promoApplied && (
                <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                  <Check className="w-3 h-3" /> {t('20% discount coupon applied!')}
                </p>
              )}
              {promoError && <p className="text-[11px] text-red-600">{promoError}</p>}
            </form>
            )}

            {/* Price Calculations */}
            <div className="space-y-1.5 text-xs text-gray-600">
              <div className="flex justify-between">
                <span>{t('Subtotal')}</span>
                <span className="font-semibold text-gray-900">{formatPrice(rawSubtotal)}</span>
              </div>

              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>{t('Coupon Discount (20%)')}</span>
                  <span>-{formatPrice(discountAmount)}</span>
                </div>
              )}

              <div className="flex justify-between">
                <span>{t('Digital Delivery')}</span>
                <span className="text-emerald-700 font-medium">{t('Free (Instant)')}</span>
              </div>

              <div className="pt-2 border-t border-gray-200 flex justify-between items-baseline text-sm">
                <span className="font-bold text-gray-900">{t('Total')}</span>
                <span className="text-lg font-black text-gray-950">
                  {formatPrice(total)}
                </span>
              </div>

              {totalSuperPoints > 0 && (
                <div className="bg-emerald-50 text-emerald-800 p-2 rounded-lg text-[11px] flex items-center justify-between font-medium">
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-600" /> {t('BooksAtlas Reader Club Points')}
                  </span>
                  <span className="font-bold">{t('+{points} points earned', { points: totalSuperPoints })}</span>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
              {live && !payments.enabled
                ? t('You pay in crypto on CoinGate (Bitcoin, Ethereum, USDC, USDT and more). The price is in euros, VAT included; CoinGate shows the amount in your coin. Your books open once the network confirms the payment, usually within minutes.')
                : live
                ? t('You pay securely on Stripe: card, iDEAL, Bancontact, Apple Pay, Google Pay, Klarna and more, depending on your country. Charged in euros, VAT included. Your books open as soon as the payment is confirmed.')
                : t('No payment provider is connected. This demo will not submit an order or add books to your library.')}
            </div>

            {live && isAuthenticated && (
              <label className="flex items-start gap-2 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 text-xs leading-relaxed text-slate-800 cursor-pointer">
                <CheckBox checked={waiver} onChange={(e) => setWaiver(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600" />
                <span>{rich(t('I want my eBooks to open immediately after payment, and I understand that I then lose my 14-day right of withdrawal. Faulty books are always refunded; see the <0>Refund Policy</0>.'), [(c) => <a href={`${import.meta.env.BASE_URL}refunds`} target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 underline">{c}</a>])}</span>
              </label>
            )}

            {/* Checkout Action */}
            {(payments.enabled || !live) && <button
              onClick={() => void handleCompleteOrder('card')}
              disabled={isCheckingOut || (live && isAuthenticated && !waiver)}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-75"
            >
              {isCheckingOut ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  {live ? (method === 'crypto' ? t('Opening CoinGate…') : t('Opening secure payment…')) : t('Running a checkout demo…')}
                </span>
              ) : (
                <>
                  <span>{!isAuthenticated ? t('Sign in to review checkout') : live ? t('Pay {price} securely', { price: formatPrice(total) }) : t('Run demo checkout')}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>}

            {payments.crypto && isAuthenticated && (
              <button
                type="button"
                onClick={() => void handleCompleteOrder('crypto')}
                disabled={isCheckingOut || !waiver}
                className="w-full py-2.5 px-4 bg-white hover:bg-amber-50 text-slate-900 font-bold text-sm rounded-xl ring-1 ring-amber-300 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                {isCheckingOut && method === 'crypto'
                  ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></span>{t('Opening CoinGate…')}</span>
                  : <><Bitcoin className="w-4 h-4 text-amber-600" aria-hidden /><span>{t('Pay {price} with crypto', { price: formatPrice(total) })}</span></>}
              </button>
            )}
            {payments.mobileMoney.length > 0 && isAuthenticated && (
              <MobileMoneyPay payments={payments} bookIds={cart.map((item) => item.book.id)} cents={Math.round(rawSubtotal * 100)} waiver={waiver}
                disabled={isCheckingOut} onStart={() => { if (!onCheckout()) return false; setCheckoutError(''); setIsCheckingOut(true); return true; }}
                onError={(message) => { setCheckoutError(message); setIsCheckingOut(false); }} />
            )}
            {payments.crypto && isAuthenticated && payments.enabled && (
              <p className="text-center text-[10px] text-gray-500">{t('Crypto: Bitcoin, Ethereum, USDC, USDT and more through CoinGate (EU-licensed). Price in euros, VAT included.')}</p>
            )}

            <div className="flex items-center justify-center gap-1.5 text-[10px] text-gray-500">
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              <span>{live ? (payments.enabled ? (payments.crypto ? t('Card payments by Stripe, crypto by CoinGate; BooksAtlas never sees your card or wallet') : t('Payments by Stripe; BooksAtlas never sees your card or bank details')) : t('Crypto payments are processed by CoinGate; BooksAtlas never holds your coins')) : t('Review your order before simulated checkout')}</span>
            </div>

          </div>
        )}

      </div>
    </AppModal>
  );
};
