import { LoadStatus } from '../components/LoadStatus';
import { useSearchParams } from 'react-router-dom';
import { TrailPicker } from '../components/TrailPicker';
import { reviewFields, reviewOptions, type ReviewField } from '../components/reviewFields';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FeedbackCard } from '../components/FeedbackCard';
import { Star, Upload, X, MessageSquare, Plus } from 'lucide-react';
import { Label } from '../components/ui/label';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useTracks } from '../hooks/useTracks';
import { createReview, fetchReviews, uploadImage, type DifficultyCompared, type ReviewRecord } from '../api/reviews';
import { invalidateReviews, invalidateTrack, invalidateTracks } from '../lib/invalidate';

type ImageItem = { file: File; previewUrl: string };

function apiErrorKey(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error);
  const status = /^API (403|429|413|415|503):/.exec(message)?.[1];
  return status ? `feedback.${status}` : fallback;
}

export function FeedbackPage() {
  const { i18n, t } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'et';
  const { data: tracks, loading: tracksLoading, error: tracksError, reload: reloadTracks } = useTracks(lang);

  const [selectedTrackId, setSelectedTrackId] = useState<string>('');
  const [userName, setUserName] = useState('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyCompared>('As Expected');
  const [conditions, setConditions] = useState('');
  const [details, setDetails] = useState<Partial<Pick<ReviewRecord, ReviewField>>>({});
  const [attempted, setAttempted] = useState(false);
  const [sending, setSending] = useState(false);
  const submitting = useRef(false);
  const [submitError, setSubmitError] = useState('');
  const [rejections, setRejections] = useState<{ name: string; reason: string }[]>([]);
  const previews = useRef(new Set<string>());

  const [params] = useSearchParams();
  const linkedId = params.get('track');
  const linkedTrack = tracks.find(track => track.id === linkedId)?.id;
  const formCard = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!linkedTrack) return;
    setSelectedTrackId(linkedTrack);
    formCard.current?.scrollIntoView({ block: 'start' });
  }, [linkedTrack]);

  const [images, setImages] = useState<ImageItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [filterTrackId, setFilterTrackId] = useState<string>('all');
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  const latestLoad = useRef(0);
  const load = async () => {
    const request = ++latestLoad.current;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchReviews({ trackId: filterTrackId === 'all' ? undefined : filterTrackId, limit: 100 });
      if (request === latestLoad.current) setReviews(data);
    } catch (e) {
      if (request === latestLoad.current) setError(apiErrorKey(e, 'feedback.loadError'));
    } finally {
      if (request === latestLoad.current) setLoading(false);
    }
  };

  useEffect(() => {
    setReviews([]);
    load();
    const onInvalidate = () => load();
    window.addEventListener('rajad:reviews:invalidate', onInvalidate);
    return () => {
      latestLoad.current++;
      window.removeEventListener('rajad:reviews:invalidate', onInvalidate);
    };
  }, [filterTrackId]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = [...images];
    const rejected = [];
    for (const file of Array.from(e.target.files ?? [])) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        rejected.push({ name: file.name, reason: 'feedback.photoType' });
      } else if (file.size > 5 * 1024 * 1024) {
        rejected.push({ name: file.name, reason: 'feedback.photoSize' });
      } else if (next.length >= 5) {
        rejected.push({ name: file.name, reason: 'feedback.photoCount' });
      } else {
        const previewUrl = URL.createObjectURL(file);
        previews.current.add(previewUrl);
        next.push({ file, previewUrl });
      }
    }
    setRejections(rejected);
    setImages(next);
    e.target.value = '';
  };

  const revokePreview = ({ previewUrl }: ImageItem) => {
    if (previews.current.delete(previewUrl)) URL.revokeObjectURL(previewUrl);
  };

  const textError = (value: string, limit: number) => {
    if (!value.trim()) return t('feedback.required');
    return value.trim().length > limit ? t('feedback.tooLong', { limit }) : '';
  };
  const errors = {
    track: selectedTrackId ? '' : t('feedback.required'),
    userName: textError(userName, 80),
    rating: rating ? '' : t('feedback.required'),
    conditions: textError(conditions, 200),
    comment: textError(comment, 4000),
  };

  function validation(field: keyof typeof errors) {
    const invalid = attempted && !!errors[field];
    return { 'aria-invalid': invalid, 'aria-describedby': invalid ? `${field}-error` : undefined };
  }

  function fieldError(field: keyof typeof errors) {
    return attempted && errors[field] && (
      <p className="mt-1 text-sm text-red-700" id={`${field}-error`}>{errors[field]}</p>
    );
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting.current) return;
    setAttempted(true);
    setSubmitError('');
    const first = Object.entries(errors).find(([, message]) => message);
    if (first) {
      const field = e.currentTarget.querySelector<HTMLElement>(`#${first[0]}`);
      requestAnimationFrame(() => field?.focus());
      return;
    }

    submitting.current = true;
    setSending(true);
    const trackId = selectedTrackId;

    try {
      const website = String(new FormData(e.currentTarget).get('website') ?? '');
      const uploaded: string[] = [];
      for (const img of website ? [] : images) {
        const url = await uploadImage(img.file);
        uploaded.push(url);
      }

      const { status } = await createReview({
        website,
        track_id: trackId,
        user_name: userName.trim(),
        rating,
        comment: comment.trim(),
        difficulty,
        conditions: conditions.trim(),
        ...details,
        images: uploaded,
      });

      // Reset
      setSelectedTrackId('');
      setUserName('');
      setDetails({});
      setAttempted(false);
      setRejections([]);
      setRating(0);
      setComment('');
      setDifficulty('As Expected');
      setConditions('');
      images.forEach(revokePreview);
      setImages([]);

      // Live UI updates
      invalidateReviews();
      invalidateTracks();
      invalidateTrack(trackId);

      toast.success(t(status === 'pending' ? 'feedback.pending' : 'feedback.thanks'));
    } catch (err) {
      setSubmitError(apiErrorKey(err, 'feedback.submitError'));
    } finally {
      submitting.current = false;
      setSending(false);
    }
  };

  const trackById = useMemo(() => new Map(tracks.map((tr) => [tr.id, tr])), [tracks]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl mb-2">{t('feedback.title')}</h1>
          <p className="text-gray-600">{t('feedback.subtitle')}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Form */}
          <div className="lg:col-span-1">
            <div ref={formCard} className="scroll-mt-20 bg-white rounded-lg border p-6 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
              <h2 className="text-xl mb-6 flex items-center gap-2">
                <MessageSquare className="size-5" />
                {t('feedback.formTitle')}
              </h2>

              <form onSubmit={handleSubmit} aria-busy={sending}>
                <input hidden aria-hidden="true" tabIndex={-1} name="website" autoComplete="off" />
                <fieldset disabled={sending} className="min-w-0 space-y-4 [&_label]:mb-1.5">
                  <div>
                    <Label htmlFor="track">{t('feedback.trail')} *</Label>
                    <TrailPicker tracks={tracks} loading={tracksLoading} value={selectedTrackId}
                      onChange={setSelectedTrackId} invalid={attempted && !!errors.track} />
                    {fieldError('track')}
                    <LoadStatus loading={tracksLoading} error={tracksError} reload={reloadTracks}
                      initial={!tracks.length} message={t('feedback.tracksError')} />
                  </div>

                  <div>
                    <Label htmlFor="userName">{t('feedback.yourName')} *</Label>
                    <Input
                      id="userName"
                      {...validation('userName')}
                      maxLength={80}
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder={t('feedback.namePlaceholder')}
                    />
                    {fieldError('userName')}
                  </div>

                  <div>
                    <Label id="rating-label">{t('feedback.rating')} *</Label>
                    <div role="group" aria-labelledby="rating-label" className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          id={star === 1 ? 'rating' : undefined}
                          type="button"
                          {...validation('rating')}
                          aria-label={t('feedback.stars', { rating: star })}
                          aria-pressed={star === rating}
                          onClick={() => setRating(star)}
                          className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
                        >
                          <Star
                            className={`size-8 transition-colors ${
                              star <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    {fieldError('rating')}
                  </div>

                  <div>
                    <Label htmlFor="difficulty">{t('feedback.difficultyCompared')}</Label>
                    <Select value={difficulty} onValueChange={(v) => setDifficulty(v as DifficultyCompared)}>
                      <SelectTrigger id="difficulty">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Easier">{t('feedback.easier')}</SelectItem>
                        <SelectItem value="As Expected">{t('feedback.asExpected')}</SelectItem>
                        <SelectItem value="Harder">{t('feedback.harder')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="conditions">{t('feedback.conditions')} *</Label>
                    <Input
                      id="conditions"
                      {...validation('conditions')}
                      maxLength={200}
                      type="text"
                      value={conditions}
                      onChange={(e) => setConditions(e.target.value)}
                      placeholder={t('feedback.conditionsPlaceholder')}
                    />
                    {fieldError('conditions')}
                  </div>

                  {reviewFields.map(field => (
                    <div key={field}>
                      <Label htmlFor={field}>{t(`feedback.${field}.label`)}</Label>
                      <Select value={details[field] ?? ''} onValueChange={value => setDetails(prev => ({ ...prev, [field]: value }))}>
                        <SelectTrigger id={field}>
                          <SelectValue placeholder={t(`feedback.${field}.placeholder`)} />
                        </SelectTrigger>
                        <SelectContent>
                          {reviewOptions[field].map(value => (
                            <SelectItem key={value} value={value}>{t(`feedback.${field}.${value}`)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}

                  <div>
                    <Label htmlFor="comment">{t('feedback.review')} *</Label>
                    <Textarea
                      id="comment"
                      {...validation('comment')}
                      maxLength={4000}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder={t('feedback.reviewPlaceholder')}
                      rows={4}
                    />
                    {fieldError('comment')}
                  </div>

                  <div>
                    <Label htmlFor="images">{t('feedback.uploadPhotos')}</Label>
                    <div className="mt-2 space-y-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 border-2 border-dashed rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                      >
                        <Upload className="size-5 text-gray-400" />
                        <span className="text-sm text-gray-600">{t('feedback.clickToUpload')}</span>
                      </button>
                      <p className="text-xs text-gray-600">{t('feedback.photoHint')}</p>
                      <div role="alert" className="text-sm text-red-700 [overflow-wrap:anywhere]">
                        {rejections.map(({ name, reason }, index) => <p key={index}>{name}: {t(reason)}</p>)}
                      </div>

                      <input
                        id="images"
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={onFileChange}
                        className="hidden"
                      />

                      {images.length > 0 && images.length < 5 && (
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <Plus className="size-4 mr-2" />
                          {t('feedback.addMorePhotos')}
                        </Button>
                      )}

                      {images.length > 0 && (
                        <div>
                          <div className="text-xs text-gray-500 mb-2">{t('feedback.photoLimit', { count: images.length })}</div>
                          <div className="grid grid-cols-3 gap-2">
                            {images.map((img) => (
                              <div key={img.previewUrl} className="relative">
                                <img src={img.previewUrl} alt={img.file.name} className="w-full h-20 object-cover rounded" />
                                <button
                                  type="button"
                                  aria-label={t('feedback.removePhoto', { name: img.file.name })}
                                  onClick={() => {
                                    revokePreview(img);
                                    setImages(images.filter(item => item !== img));
                                  }}
                                  className="absolute -top-2 -right-2 size-6 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600"
                                >
                                  <X className="size-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {submitError && <p role="alert" className="text-sm text-red-700">{t(submitError)}</p>}
                  <Button type="submit" disabled={sending} className="w-full">
                    {t(sending ? 'feedback.sending' : 'feedback.submit')}
                  </Button>
                </fieldset>
              </form>
            </div>
          </div>

          {/* List */}
          <div className="lg:col-span-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <h2 className="text-xl">
                {t('feedback.communityReviews')} ({loading ? '…' : reviews.length})
              </h2>

              <TrailPicker filter tracks={tracks} loading={tracksLoading} value={filterTrackId} onChange={setFilterTrackId} />
            </div>

            <LoadStatus loading={loading} error={!!error} reload={load}
              initial={!reviews.length} message={error ? t(error) : undefined} />

            {!loading && !error && reviews.length === 0 ? (
              <div className="bg-white rounded-lg border p-12 text-center">
                <MessageSquare className="size-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-600">{t(filterTrackId === 'all' ? 'feedback.noFeedbackAll' : 'feedback.noFeedbackTitle')}</p>
                <p className="text-sm text-gray-500 mt-1">{t('feedback.noFeedbackSubtitle')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {reviews.map((feedback) => {
                  const track = trackById.get(feedback.track_id);
                  return (
                    <div key={feedback.id}>
                      {track && <div className="mb-2 text-sm text-green-700">{track.name}</div>}
                      <FeedbackCard feedback={feedback} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
