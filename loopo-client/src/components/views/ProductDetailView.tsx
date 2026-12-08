'use client';

import React, { useState, useEffect } from 'react';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronRight,
  MapPin,
  Clock,
  Eye,
  Share2,
  Heart,
  Star,
  ShieldCheck,
  MessageSquare,
  Tag,
  ArrowLeft,
  Flag,
  Image as ImageIcon,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { setActiveTab } from '@/redux/slices/navigationSlice';
import { toggleFavoriteThunk, fetchProductByIdThunk } from '@/redux/slices/productsSlice';
import {
  setOfferModalOpen,
  openReportModal,
  openReviewModal,
  setAuthModalOpen,
  showToast,
} from '@/redux/slices/uiSlice';
import { fetchPendingRatingsThunk } from '@/redux/slices/ratingsSlice';
import { ROUTES } from '@/routes/routes';

import { setActiveConversation } from '@/redux/slices/chatSlice';
import ProductCard from '../ui/ProductCard';

import { chatApi } from '@/services/chatApi';
import { userIdFromToken } from '@/services/apiClient';

export default function ProductDetailView() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const profileUserId = useAppSelector((state) => state.auth.user?.id);
  const currentUserId = profileUserId || (isAuthenticated ? userIdFromToken() : undefined);
  const selectedProductId = useAppSelector((state) => state.navigation.selectedProductId);
  const products = useAppSelector((state) => state.products.items);
  const allProducts = products;
  const favorites = useAppSelector((state) => state.products.favorites);
  const pendingRatings = useAppSelector((state) => state.ratings.pendingRatings);

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cheap, idempotent - lets the "Rate Seller" CTA below know whether a
  // real, server-issued eligibility exists for THIS buyer+seller+product
  // combination, instead of blindly opening a rating form with no backing
  // transaction (which the backend would reject anyway).
  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchPendingRatingsThunk());
    }
  }, [isAuthenticated, dispatch]);

  const localProduct = products.find((p) => p?.id === selectedProductId);
  // Used to fall back to `products[0]` - so while the real listing was
  // still loading (or if it failed to load) the page showed a completely
  // different listing than the one that was clicked.
  const product = localProduct;

  // Reuses the same thunk/normaliser the rest of the app already uses
  // (fetchProductsThunk's normaliseProduct) instead of a second, duplicate,
  // out-of-sync inline mapping that used to live here - that duplicate
  // never carried `status` at all, so there was no way for this page to
  // know a listing was sold.
  // Always re-fetch, even when a copy is cached: a cached copy can predate
  // the photo upload or lack the seller/category.
  useEffect(() => {
    if (!selectedProductId) return;
    setLoading(!localProduct);
    setLoadError(null);
    dispatch(fetchProductByIdThunk(selectedProductId))
      .unwrap()
      .catch((err) => setLoadError(typeof err === 'string' ? err : 'This listing could not be found.'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProductId, dispatch]);

  const isFavorite = favorites.includes(product?.id || '');
  const myAcceptedOffer = useAppSelector((state) => state.offers.myAcceptedOffers[product?.id || '']);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // Reset the gallery when navigating between listings.
  useEffect(() => {
    setActiveImageIndex(0);
  }, [selectedProductId]);

  if (loadError && !product) {
    return (
      <div className="p-12 text-center bg-white rounded-3xl border border-slate-100 space-y-3">
        <h2 className="font-extrabold text-slate-900">Listing unavailable</h2>
        <p className="text-xs text-slate-500">{loadError}</p>
        <button onClick={() => router.push(ROUTES.HOME)} className="text-xs font-bold text-emerald-600 hover:underline">
          Back to Home
        </button>
      </div>
    );
  }

  if (loading || !product) {
    return (
      <div className="p-12 text-center text-slate-500 font-medium bg-white rounded-3xl border border-slate-100 animate-pulse">
        Loading listing details...
      </div>
    );
  }

  const listingPriceNum = typeof product.price === 'number' ? product.price : Number(product.price) || 0;
  // Once this buyer's own offer on this listing was accepted, that's the
  // real agreed price - the seller's original listing price would
  // contradict what Offers and the chat with the seller already show them.
  const priceNum = myAcceptedOffer ?? listingPriceNum;
  const formatCurrency = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  const formattedPrice = formatCurrency(priceNum);

  const handleStartChat = async () => {
    if (isOwnListing) return;
    if (!isAuthenticated) {
      dispatch(setAuthModalOpen(true));
      dispatch(showToast('Please log in to chat with the seller'));
      return;
    }
    if (!product.id) return;
    const res = await chatApi.startConversationForProduct(product.id);
    if (!res.success || !res.data?.id) {
      dispatch(showToast(res.error || 'Could not start a conversation with this seller'));
      return;
    }
    dispatch(setActiveConversation(res.data.id));
    dispatch(setActiveTab('messages'));
    router.push('/chats');
  };

  const handleToggleFavorite = () => {
    if (!isAuthenticated) {
      dispatch(setAuthModalOpen(true));
      dispatch(showToast('Please log in to save favorites'));
      return;
    }
    if (product.id) dispatch(toggleFavoriteThunk({ productId: product.id, isFavorited: isFavorite }));
  };

  // A sold listing stays fully visible (existing enquiries/history must
  // remain reachable) but can no longer be offered/purchased on - the
  // backend already enforces this (OffersService.createOffer rejects any
  // listing whose status isn't APPROVED), this just reflects it in the UI
  // instead of letting the buyer click into a request that always 400s.
  // Chat intentionally stays available either way: a buyer who already
  // negotiated a sold item may still need to arrange pickup/delivery, and
  // the seller may still want to field other enquiries about it.
  const isSold = product.status === 'SOLD';
  const isOwnListing = Boolean(currentUserId) && product.seller?.id === currentUserId;

  const handleMakeOffer = () => {
    if (isOwnListing) return;
    if (isSold) {
      dispatch(showToast('This listing has already been sold and can no longer accept offers.'));
      return;
    }
    if (!isAuthenticated) {
      dispatch(setAuthModalOpen(true));
      dispatch(showToast('Please log in to make an offer'));
      return;
    }
    dispatch(setOfferModalOpen(true));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Back Button & Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
        <button
          onClick={() => {
            dispatch(setActiveTab('home'));
            router.push(ROUTES.HOME);
          }}
          className="hover:text-emerald-600 flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </button>
        <ChevronRight className="w-3 h-3 text-slate-300" />
        <span
          onClick={() => {
            dispatch(setActiveTab('categories'));
            router.push(ROUTES.CATEGORIES);
          }}
          className="hover:text-emerald-600 cursor-pointer"
        >
          {product.category}
        </span>
        <ChevronRight className="w-3 h-3 text-slate-300" />
        <span className="text-slate-900 font-bold line-clamp-1">{product.title}</span>
      </div>

      {isOwnListing && (product.status === 'PENDING' || product.status === 'REJECTED') && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold p-4 rounded-2xl">
          {product.status === 'PENDING'
            ? 'Awaiting review. Buyers will see this listing in search and categories once it is approved.'
            : 'This listing was rejected and is not shown to buyers.'}
        </div>
      )}

      {/* Main Grid: Gallery Left, Details Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Image Gallery */}
        <div className="lg:col-span-6 space-y-3">
          {/* Main Large Image */}
          <div className="relative aspect-[4/3] rounded-3xl bg-slate-100 overflow-hidden border border-slate-100 shadow-sm">
            {product.images[activeImageIndex] || product.images[0] ? (
              <img
                src={product.images[activeImageIndex] || product.images[0]}
                alt={product.title}
                className={`w-full h-full object-cover ${isSold ? 'grayscale-[40%] opacity-80' : ''}`}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                <ImageIcon className="w-10 h-10" />
                <span className="text-xs font-bold">No photos</span>
              </div>
            )}
            {isSold && (
              <div className="absolute top-4 left-4 bg-slate-900/90 backdrop-blur-sm text-white text-xs font-extrabold px-4 py-1.5 rounded-full tracking-wide">
                SOLD
              </div>
            )}
            <button
              onClick={handleToggleFavorite}
              className={`absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md transition-all ${
                isFavorite ? 'bg-red-500 text-white shadow-lg shadow-red-500/30' : 'bg-white/80 text-slate-700'
              }`}
            >
              <Heart className={`w-5 h-5 ${isFavorite ? 'fill-white' : ''}`} />
            </button>
          </div>

          {/* Thumbnails Row */}
          {product.images.length > 1 && (
            <div className="flex items-center gap-3">
              {product.images.map((img: string, idx: number) => (
                <button
                  key={idx}
                  onClick={() => setActiveImageIndex(idx)}
                  className={`w-20 h-20 rounded-2xl overflow-hidden border-2 transition-all ${
                    activeImageIndex === idx
                      ? 'border-emerald-600 ring-2 ring-emerald-500/30 scale-105'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt={`Thumb ${idx}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Info & Actions */}
        <div className="lg:col-span-6 space-y-6">
          {/* Title & Price Header */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl lg:text-3xl font-black text-slate-900 leading-tight">
                {product.title}
              </h1>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(window.location.href).catch(() => {});
                    }
                    dispatch(showToast('Share link copied!'));
                  }}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 transition-colors"
                  title="Share"
                >
                  <Share2 className="w-5 h-5" />
                </button>

                {!isOwnListing && <button
                  onClick={() => {
                    if (!isAuthenticated) {
                      dispatch(setAuthModalOpen(true));
                      dispatch(showToast('Please log in to report a listing'));
                      return;
                    }
                    dispatch(openReportModal({ targetType: 'LISTING', targetId: product.id, label: product.title }));
                  }}
                  className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                  title="Report Listing"
                >
                  <Flag className="w-5 h-5" />
                </button>}
              </div>
            </div>

            <div className="flex items-baseline gap-3 flex-wrap">
              <span className={`text-3xl font-black ${isSold ? 'text-slate-400 line-through' : 'text-emerald-600'}`}>{formattedPrice}</span>
              {myAcceptedOffer != null && (
                <span className="text-sm text-slate-400 line-through">{formatCurrency(listingPriceNum)}</span>
              )}
              <span className="bg-emerald-50 text-emerald-700 text-xs font-extrabold px-3 py-1 rounded-full border border-emerald-200">
                {product.condition}
              </span>
              {isSold && (
                <span className="bg-slate-900 text-white text-xs font-extrabold px-3 py-1 rounded-full">
                  Sold
                </span>
              )}
              {myAcceptedOffer != null && (
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-3 py-1 rounded-full">
                  Your offer accepted
                </span>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs font-medium text-slate-500 pt-1">
              <div className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>{product.location}</span>
              </div>
              <div className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{product.postedDate}</span>
              </div>
              <div className="flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                <span>{product.viewsCount} views</span>
              </div>
            </div>
          </div>

          {/* Seller Info Card */}
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative">
                {product.seller.avatar ? (
                  <img
                    src={product.seller.avatar}
                    alt={product.seller.name}
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-emerald-500/20"
                  />
                ) : (
                  <div
                    className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 ring-2 ring-emerald-500/20 flex items-center justify-center text-sm font-bold"
                    aria-label={product.seller.name}
                  >
                    {(product.seller.name || '?').trim().charAt(0).toUpperCase()}
                  </div>
                )}
                {product.seller.isVerified && (
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center ring-2 ring-white">
                    <ShieldCheck className="w-3 h-3" />
                  </div>
                )}
              </div>

              <div>
                <div className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                  {product.seller.name}
                  {product.seller.isVerified && (
                    <span className="bg-emerald-100 text-emerald-800 text-[9px] font-extrabold px-2 py-0.5 rounded-full">
                      Verified Seller
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 font-medium">
                  Member since {product.seller.memberSince} •{' '}
                  <Link
                    href={ROUTES.SELLER_REVIEWS(product.seller.id)}
                    className="inline-flex items-center text-amber-500 font-bold hover:underline"
                  >
                    <Star className="w-3 h-3 fill-amber-400 inline mr-0.5" />
                    {product.seller.rating} ({product.seller.reviewCount} reviews)
                    {product.seller.reviewCount > 0 && ` • ${Math.round(product.seller.positivePercent)}% positive`}
                  </Link>
                </div>
              </div>
            </div>

            {/* A seller can't rate themselves - show a link to edit instead. */}
            {isOwnListing ? (
              <Link
                href={ROUTES.LISTING_EDIT(product.id)}
                className="text-xs font-bold text-emerald-600 hover:underline"
              >
                Edit listing
              </Link>
            ) : (() => {
              const pendingMatch = pendingRatings.find(
                (p) => p.sellerId === product.seller.id && p.productId === product.id,
              );
              return (
                <button
                  onClick={() => {
                    if (!isAuthenticated) {
                      dispatch(setAuthModalOpen(true));
                      dispatch(showToast('Please log in to rate seller'));
                      return;
                    }
                    if (!pendingMatch) {
                      dispatch(showToast('You can rate this seller once they mark this transaction as sold to you.'));
                      return;
                    }
                    dispatch(openReviewModal({
                      eligibilityId: pendingMatch.id,
                      sellerName: product.seller.name,
                      productTitle: product.title,
                      productImage: product.images[0],
                    }));
                  }}
                  className="text-xs font-bold text-emerald-600 hover:underline"
                >
                  Rate Seller
                </button>
              );
            })()}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 text-sm">Description</h3>
            <p className="text-xs text-slate-600 leading-relaxed font-medium bg-slate-50 p-4 rounded-2xl border border-slate-100">
              {product.description}
            </p>
          </div>

          {/* Specifications Grid */}
          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 text-sm">Specifications</h3>
            <div className="grid grid-cols-2 gap-2 bg-white rounded-2xl p-4 border border-slate-100 text-xs">
              {Object.entries(product.specs || {}).map(([key, val]) => (
                <div key={key} className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    {key}
                  </span>
                  <span className="font-semibold text-slate-800">{String(val)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons: Chat & Make Offer. Chat stays available even
              when sold (a buyer/seller may still need to arrange handover,
              or the seller may want to field other enquiries); Make Offer
              is disabled once sold since the item is no longer for sale -
              the backend rejects it either way, this just surfaces that
              up front instead of after a failed request. Both are hidden
              entirely on your own listing - you can't chat with or offer
              on yourself. */}
          {isOwnListing && (
            <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-xs font-semibold text-slate-600 flex items-center justify-between gap-3">
              <span>This is your listing. Buyers can chat with you and make offers here.</span>
              <Link href={ROUTES.MY_LISTINGS} className="text-emerald-600 font-bold hover:underline shrink-0">
                My Listings
              </Link>
            </div>
          )}
          {!isOwnListing && (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={handleStartChat}
                className="flex items-center justify-center gap-2 bg-white hover:bg-slate-50 border-2 border-emerald-600 text-emerald-600 font-bold text-sm py-3.5 rounded-2xl transition-all"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{isSold ? 'Chat about this item' : 'Chat with Seller'}</span>
              </button>

              <button
                onClick={handleMakeOffer}
                disabled={isSold}
                title={isSold ? 'This listing has already been sold' : undefined}
                className={`flex items-center justify-center gap-2 font-bold text-sm py-3.5 rounded-2xl transition-all ${
                  isSold
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20'
                }`}
              >
                <Tag className="w-4 h-4" />
                <span>{isSold ? 'Sold' : 'Make Offer'}</span>
              </button>
            </div>
          )}

          {/* Recommended / Similar Items Section */}

          <div className="pt-6 border-t border-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 text-base">Recommended & Similar Listings</h3>
              <span className="text-xs font-bold text-emerald-600">Verified Nearby</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {allProducts
                .filter((p) => p && p.id !== product.id)
                .slice(0, 4)
                .map((rec) => (
                  <ProductCard key={rec.id} product={rec} />
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
