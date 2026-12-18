'use client';

import { useState } from 'react';
import { Loader2, Star, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { REVIEW_TAGS } from '@/lib/requestsAndReviews';

interface Props {
  open: boolean;
  orderId: string;
  orderLabel?: string;
  onClose: () => void;
  onSubmitted?: (rating: number) => void;
}

export function OrderReviewModal({ open, orderId, orderLabel, onClose, onSubmitted }: Props) {
  const { user } = useAuth();
  const toast = useToast();

  const [rating, setRating] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const needsComment = rating <= 3;
  const commentValid = !needsComment || comment.trim().length >= 10;

  function toggleTag(tag: string) {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!commentValid) {
      toast.error('Bantu kami perbaiki layanan dengan menulis kendalamu (min. 10 karakter).');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from('order_reviews').insert({
        order_id: orderId,
        user_id: user.id,
        rating,
        tags,
        comment: comment.trim() || null,
      });

      if (error) {
        if (error.code === '23505') {
          toast.error('Pesanan ini sudah pernah kamu ulas.');
          return;
        }
        throw error;
      }

      toast.success('Terima kasih! Ulasanmu berhasil dikirim.');
      onSubmitted?.(rating);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengirim ulasan');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-warung-ink">
              Beri Ulasan {orderLabel ? `#${orderLabel}` : 'Pesanan'}
            </h2>
            <p className="text-xs text-warung-gray">Bagaimana pengalaman belanjamu di warung?</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-warung-gray hover:bg-black/5"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Bintang */}
          <div className="flex justify-center gap-2 py-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="cursor-pointer transition hover:scale-110"
                aria-label={`${star} bintang`}
              >
                <Star
                  className={`size-9 ${
                    star <= rating ? 'fill-amber-400 text-amber-400' : 'text-line-strong'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Tag cepat */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {REVIEW_TAGS.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'border-warung-green bg-warung-green text-white'
                      : 'border-line bg-warung-paper/50 text-warung-ink hover:border-warung-green/50'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          {/* Komentar */}
          <div>
            <label htmlFor="review-comment" className="label text-xs">
              Komentar{' '}
              <span className="font-normal text-warung-gray">
                {needsComment ? '(wajib min. 10 karakter untuk rating ≤ 3★)' : '(opsional)'}
              </span>
            </label>
            <textarea
              id="review-comment"
              rows={3}
              maxLength={400}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                needsComment
                  ? 'Ceritakan kendala pesananmu agar bisa kami perbaiki...'
                  : 'Tulis pengalaman belanjamu di sini...'
              }
              className="input text-sm"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="btn-outline justify-center py-2! text-xs">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !commentValid}
              className="btn-primary justify-center py-2! text-xs disabled:opacity-45"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              Kirim Ulasan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}