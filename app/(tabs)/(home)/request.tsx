import { api } from '@/api';
import { showErrorMessage, showSuccessMessage } from '@/api/helpers';
import { AuthHeader } from '@/components/auth-header';
import RequestUserCard from '@/components/home/request-user-card';
import { Layout } from '@/components/layout';
import { LoadingState } from '@/components/loading-state';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { Text } from '@/components/ui/text';
import { formatCurrency, formatRelativeTime } from '@/lib/utils';
import { filterCurrentRoundOffers } from '@/lib/offer-rounds';
import { useMarketplaceContext } from '@/providers/use-marketplace-context';
import { useAuthStore } from '@/store/auth-store';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OfferType } from '@/components/home/offers';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { CircleAlert, Play } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { SheetManager } from 'react-native-actions-sheet';
import { isVideoUri, VideoThumb } from '@/components/video-thumb';

function MediaThumbnail({ media }: { media: string }) {
  const isVideo = isVideoUri(media);

  return (
    <Pressable
      onPress={() => SheetManager.show('image-preview-sheet', { payload: { imgSource: media } })}
      className="relative aspect-square w-[47%] overflow-hidden rounded-[8px]">
      {isVideo ? (
        <VideoThumb uri={media} />
      ) : (
        <Image source={media} style={{ width: '100%', height: '100%' }} contentFit="cover" />
      )}
    </Pressable>
  );
}

export default function Screen() {
  const { id }: { id: string } = useLocalSearchParams();

  const [service, artisanOffers] = useQueries({
    queries: [api.getServiceRequest(id), api.getArtisanOffers()],
  });

  const queryClient = useQueryClient();
  const myArtisanId = useAuthStore((s) => s.user?.id);

  const userRating = useQuery(api.getCustomerStats(service?.data?.user?.id));
  const userReviews = useQuery(api.getCustomerReviews(service?.data?.user?.id));

  const sendOffer = useMutation(api.createNewOffer());
  const sendCounterOffer = useMutation(api.createCounterOffer());

  // Optimistically patches the cached offers list from a socket event's payload, instead of
  // round-tripping to the server via refetch() and waiting on the network before the UI can
  // show the correct state. This is what actually removes the "flash of stale negotiation"
  // on a slow connection - refetch() alone just makes the stale window SHORTER, not zero.
  // Still followed by a background refetch for eventual consistency (e.g. respondedAt, or
  // anything else this optimistic patch doesn't know about).
  const patchOfferStatus = (offerId: string, status: OfferType['status']) => {
    queryClient.setQueryData(api.getArtisanOffers().queryKey, (old?: OfferType[]) =>
      old?.map((offer) => (offer.id === offerId ? { ...offer, status } : offer))
    );
  };

  // Set right before a local accept/withdraw mutation succeeds, so the socket echo of that
  // same action (the server broadcasts to this room, including back to the actor) doesn't
  // show a second, redundant toast + navigation. Left null (or cleared) for events actually
  // initiated by the other party, which the socket handler still needs to surface.
  const justActedRef = useRef<'accept' | 'reject' | null>(null);

  // Tracks the latest offer's status (and which request it's for) across renders, so the
  // redirect below only fires on a LIVE transition into a terminal state (e.g. the customer
  // rejects while this screen is open), not on initial load. Without this, re-opening a
  // request after being re-notified (customer rejected, then "Keep Searching") would see the
  // artisan's own OLD rejected offer as offersMade[0] - since they haven't sent a fresh one
  // yet - and bounce straight back before anything rendered, making the "View offer" card
  // look unresponsive.
  const previousOfferStatusRef = useRef<{ requestId: string; status: string | undefined }>({
    requestId: '',
    status: undefined,
  });

  // Several paths can decide to leave this screen for the same event (the socket handler, the
  // offer-status effect, the request-status effect). Only the first one navigates, otherwise a
  // double router.back() pops the artisan past the screen they came from.
  const hasExitedRef = useRef(false);
  useEffect(() => {
    hasExitedRef.current = false;
  }, [id]);
  const exitScreen = (to: 'back' | 'jobs') => {
    if (hasExitedRef.current) return;
    hasExitedRef.current = true;
    if (to === 'jobs') {
      router.replace('/jobs');
    } else {
      router.back();
    }
  };

  // Every artisan who has opened this request shares one socket room, so offer events for
  // OTHER artisans' offers arrive here too. Only react to the ones about this artisan's offer.
  const isAboutMyOffer = (data?: { offerId?: string; artisanId?: string }) => {
    if (data?.artisanId) return data.artisanId === myArtisanId;
    // Older servers omit artisanId on offer:rejected - fall back to whether we own the offer.
    return !!artisanOffers?.data?.some((offer) => offer.id === data?.offerId);
  };

  const { offers } = useMarketplaceContext({
    onOfferEvent(eventType, data) {
      if (eventType === 'offer:accepted') {
        if (!isAboutMyOffer(data)) {
          // The customer went with another artisan. Say so right away: the server also
          // bulk-rejects this artisan's offer, and the offer-status effect would otherwise
          // leave the screen silently on that refetch before the request status catches up.
          artisanOffers?.refetch();
          service?.refetch();
          showErrorMessage('The customer went with another pro for this request.');
          exitScreen('back');
          return;
        }

        patchOfferStatus(data.offerId, 'accepted');
        artisanOffers?.refetch();

        if (justActedRef.current === 'accept') {
          justActedRef.current = null;
          return;
        }
        showSuccessMessage("Offer accepted! Waiting for the customer's payment to get started.");
        exitScreen('jobs');
        return;
      }

      if (eventType === 'offer:rejected' || eventType === 'offer:withdrawn') {
        if (!isAboutMyOffer(data)) {
          // Another artisan's offer changed - this artisan's negotiation is unaffected.
          artisanOffers?.refetch();
          return;
        }

        patchOfferStatus(data.offerId, eventType === 'offer:rejected' ? 'rejected' : 'withdrawn');
        artisanOffers?.refetch();

        if (justActedRef.current === 'reject') {
          justActedRef.current = null;
          return;
        }
        if (eventType === 'offer:rejected' && data?.rejectedBy !== 'artisan') {
          showErrorMessage('The customer declined your offer.');
        } else {
          showSuccessMessage('Your offer was withdrawn.');
        }
        exitScreen('back');
        return;
      }

      // Any other event (offer:counter, request:viewed, etc.) has no local patch target -
      // fall back to a plain refetch.
      artisanOffers?.refetch();
    },
  });

  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleOnRefresh = async () => {
    setIsRefreshing(true);

    try {
      await Promise.all([service.refetch(), artisanOffers?.refetch()]);
    } catch (error) {
    } finally {
      setIsRefreshing(false);
    }
  };

  // Scoped to the CURRENT negotiation round only (see lib/offer-rounds.ts) - a re-notified
  // artisan should see a fresh "Send Offer" screen, not round-1's history/counter count/
  // disabled actions on an offer that's already terminal.
  const offersMadeAllTime = artisanOffers?.data?.filter((i) => i.serviceRequestId === id);
  const offersMade = filterCurrentRoundOffers(offersMadeAllTime, service?.data);

  const artisanCounterOffersCount = offersMade?.filter(
    (i) => i.offeredBy === 'artisan' && i.parentOfferId
  )?.length;

  const lastOfferId = offersMade && offersMade.length > 0 ? offersMade[0]?.id : '';
  const respondToOffer = useMutation(api.respondToOffer(lastOfferId));
  const declineOffer = useMutation(api.respondToOffer(lastOfferId));
  const withdrawOffer = useMutation(api.withdrawOffer(lastOfferId));

  const latestOffer = offersMade?.[0];
  // The artisan's own offer can be withdrawn; a customer counter waiting on them is declined.
  const lastOfferIsMine = latestOffer?.offeredBy === 'artisan';
  // This round's negotiation is over for this artisan (declined, withdrawn or expired). The
  // server refuses counter/withdraw/accept on a non-pending offer, so show what happened
  // instead of buttons that can only fail. A "Keep Searching" republish starts a new round,
  // which filterCurrentRoundOffers turns back into a fresh "Send offer" screen.
  const isNegotiationClosed =
    latestOffer?.status === 'rejected' ||
    latestOffer?.status === 'withdrawn' ||
    latestOffer?.status === 'expired';

  useEffect(() => {
    offers.joinServiceRequest(id);
  }, [id]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        // App came to foreground
        // Reconnect socket if disconnected
        if (!offers?.isConnected) {
          offers?.joinServiceRequest(id);
        }

        // Refetch all data
        service?.refetch();
        artisanOffers?.refetch();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [offers?.isConnected, id]);

  useEffect(() => {
    if (service?.data?.status !== 'accepted') return;
    // Wait for fresh offers so a just-accepted offer isn't misread as someone else winning.
    if (!artisanOffers?.data || artisanOffers?.isFetching) return;

    const wonThisRequest = artisanOffers.data.some(
      (offer) => offer.serviceRequestId === id && offer.status === 'accepted'
    );
    if (wonThisRequest) {
      exitScreen('jobs');
      return;
    }

    showErrorMessage('The customer went with another pro for this request.');
    exitScreen('back');
  }, [service?.data?.status, artisanOffers?.data, artisanOffers?.isFetching, id]);

  useEffect(() => {
    const latestStatus = offersMade?.[0]?.status;
    const tracked = previousOfferStatusRef.current;
    // A different request (or first load of this one) has no comparable previous status -
    // record the baseline without treating an already-terminal status as a live transition.
    const previousStatus = tracked.requestId === id ? tracked.status : undefined;
    previousOfferStatusRef.current = { requestId: id, status: latestStatus };

    const isTerminal =
      latestStatus === 'expired' || latestStatus === 'rejected' || latestStatus === 'withdrawn';
    const justBecameTerminal =
      isTerminal && previousStatus !== undefined && previousStatus !== latestStatus;

    if (justBecameTerminal) {
      exitScreen('back');
    }
  }, [offersMade, id]);

  return (
    <Layout
      useBackground
      isRefreshing={isRefreshing}
      onRefresh={handleOnRefresh}
      stickyHeader={
        <View className="pb-4">
          <AuthHeader title="Requests" />
        </View>
      }>
      {service?.isLoading || artisanOffers?.isLoading ? (
        <LoadingState title="Loading Request..." />
      ) : (
        <View className="flex-1 gap-4">
          <RequestUserCard
            address={service?.data?.serviceAddress}
            avatarUrl={service?.data?.user?.profile?.avatarUrl}
            date={service?.data?.createdAt}
            name={service?.data?.user?.profile?.fullName}
            serviceLat={service?.data?.serviceLatitude || undefined}
            serviceLong={service?.data?.serviceLongitude || undefined}
            dropoffAddress={service?.data?.destinationAddress || undefined}
            dropOffLat={service?.data?.destinationLatitude || undefined}
            dropOffLong={service?.data?.destinationLongitude || undefined}
            customerRating={userRating?.data?.averageRating}
          />

          <View className="flex flex-row items-center justify-between rounded-[8px] bg-[#F4F4F5] p-4">
            <Text className="text-sm text-[#737381]">Service</Text>
            <Text className="font-cabinet-bold text-sm text-[#737381]">
              {service?.data?.category?.name}
            </Text>
          </View>

          <View className="flex gap-2">
            <Text className="font-cabinet-medium text-xs uppercase text-[#1B1B1E]">
              Customer recent reviews
            </Text>

            <View className="flex gap-4 rounded-[8px] bg-[#F4F4F5] p-4">
              {userReviews?.data?.reviews && userReviews.data.reviews.length > 0 ? (
                userReviews.data.reviews.slice(0, 5).map((review) => (
                  <View key={review?.id} className="flex gap-1">
                    <View className="flex flex-row items-center gap-2">
                      <Avatar
                        alt="User's Avatar"
                        className="h-8 w-8 rounded-sm border border-[#FFE6D6]">
                        <AvatarImage source={{ uri: review?.reviewer?.avatarUrl ?? undefined }} />
                        <AvatarFallback className="bg-primary">
                          <Text className="font-cabinet-bold text-xs uppercase leading-none">
                            {review?.reviewer?.fullName?.substring(0, 2)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>

                      <View>
                        <Text className="font-cabinet-bold text-sm leading-none text-[#737381]">
                          {review?.reviewer?.fullName}
                        </Text>

                        <Text className="text-xs text-[#FE6A00]">
                          {new Array(Math.floor(review.rating)).fill(0).map((_, index) => (
                            <Text key={index}>★</Text>
                          ))}{' '}
                          <Text className="text-xs text-[#B4B4BC]">
                            {formatRelativeTime(review?.createdAt)}
                          </Text>
                        </Text>
                      </View>
                    </View>

                    <Text className="text-sm text-[#737381]">{review?.comment}</Text>
                  </View>
                ))
              ) : (
                <Text className="text-sm text-[#B4B4BC]">No reviews yet</Text>
              )}
            </View>
          </View>

          <View className="flex gap-2">
            <Text className="font-cabinet-medium text-xs uppercase text-[#1B1B1E]">
              Description
            </Text>

            <View className="flex flex-row items-center justify-between rounded-[8px] bg-[#F4F4F5] p-4">
              <Text className="text-sm text-[#737381]">{service?.data?.description}</Text>
            </View>
          </View>

          <View className="flex gap-2">
            <Text className="font-cabinet-medium text-xs uppercase text-[#1B1B1E]">
              Images & Videos
            </Text>

            <View className="flex flex-row flex-wrap justify-between gap-4">
              {service?.data?.mediaUrls?.map((media) => (
                <MediaThumbnail key={media} media={media} />
              ))}
            </View>
          </View>

          <View className="flex flex-row gap-2 rounded-[8px] border border-[#0582F1] bg-[#EAF5FF] p-2">
            <CircleAlert size={20} color={'#0582F1'} />

            <Text className="flex-1 text-sm text-[#014178]">
              Prices cover service only. Materials, if needed, are handled between you and the
              client. Xervices does not provide or charge for them.
            </Text>
          </View>

          {offersMade && offersMade?.length > 0 && isNegotiationClosed ? (
            <View className="gap-2 rounded-[8px] border border-[#E9E9EB] p-4">
              <Text className="text-center font-cabinet-bold text-sm text-[#1B1B1E]">
                {latestOffer?.status === 'rejected'
                  ? 'Offer declined'
                  : latestOffer?.status === 'withdrawn'
                    ? 'Offer withdrawn'
                    : 'Offer expired'}
              </Text>
              <Text className="text-center text-xs text-[#737381]">
                {latestOffer?.status === 'rejected'
                  ? lastOfferIsMine
                    ? `The customer declined your offer of ${formatCurrency(latestOffer?.amount)}.`
                    : `You declined the customer's offer of ${formatCurrency(latestOffer?.amount)}.`
                  : latestOffer?.status === 'withdrawn'
                    ? 'This negotiation was withdrawn.'
                    : 'This offer expired before the customer responded.'}{' '}
                If the customer reopens this request, we'll notify you so you can send a new offer.
              </Text>
            </View>
          ) : offersMade && offersMade?.length > 0 ? (
            <>
              <View className="flex gap-2">
                <View className="flex flex-row items-center justify-between gap-4">
                  <Text className="font-cabinet-medium text-xs uppercase text-[#1B1B1E]">
                    Offers
                  </Text>

                  {offersMade && offersMade?.length === 0 ? null : withdrawOffer?.isPending ||
                    declineOffer?.isPending ? (
                    <LoadingIndicator size={14} />
                  ) : offersMade[0]?.status === 'accepted' ? null : (
                    <Pressable
                      onPress={() => {
                        const onSuccess = () => {
                          justActedRef.current = 'reject';
                          showSuccessMessage(
                            lastOfferIsMine ? 'Offer withdrawn' : 'Offer declined'
                          );
                          artisanOffers.refetch();
                          service.refetch();
                          exitScreen('back');
                        };
                        const onError = (err: Error) => {
                          showErrorMessage(err.message);
                        };

                        if (lastOfferIsMine) {
                          withdrawOffer?.mutate({}, { onSuccess, onError });
                        } else {
                          declineOffer?.mutate({ action: 'reject' }, { onSuccess, onError });
                        }
                      }}>
                      <Text className="font-cabinet-bold text-xs uppercase text-[#B3031E]">
                        {lastOfferIsMine ? 'WITHDRAW OFFER' : 'DECLINE OFFER'}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View className="gap-4 rounded-[8px] border border-[#E9E9EB] p-4">
                  {offersMade?.map((offer) => (
                    <View key={offer.id}>
                      {offer.offeredBy === 'artisan' ? (
                        <View className="flex aspect-[295/60] w-full items-center justify-center rounded-[6px] bg-[#F4F4F5]">
                          <Text className="text-center text-xs text-[#737381]">Your offer</Text>
                          <Text className="text-center font-cabinet-bold text-sm text-[#1B1B1E]">
                            {formatCurrency(offer.amount)}
                          </Text>
                        </View>
                      ) : (
                        <View className="flex aspect-[295/60] w-full items-center justify-center rounded-[6px] bg-[#0A0A0B]">
                          <Text className="text-center text-xs text-[#FFF4EA]">Customer offer</Text>
                          <Text className="text-center font-cabinet-bold text-sm text-[#FFB884]">
                            {formatCurrency(offer.amount)}
                          </Text>
                        </View>
                      )}
                    </View>
                  ))}

                  <Text className="text-center font-cabinet-medium text-xs text-primary">
                    You have {2 - (artisanCounterOffersCount ? artisanCounterOffersCount : 0)}{' '}
                    counter offers left.
                  </Text>
                </View>
              </View>

              <View className="flex flex-row gap-4">
                <Button
                  className="flex-1"
                  variant={'outline'}
                  isLoading={sendCounterOffer?.isPending}
                  disabled={sendCounterOffer?.isPending}
                  loadingIndicatorColor="#1B1B1E"
                  onPress={() => {
                    if ((artisanCounterOffersCount ? artisanCounterOffersCount : 0) > 1) {
                      return showErrorMessage("You've run out of counters for this job.");
                    }
                    SheetManager.show('counter-offer-sheet', {
                      payload: {
                        type: 'counter',
                        name: service.data?.user?.profile?.fullName,
                        profileImage: service.data?.user?.profile?.avatarUrl,
                        amount: offersMade && offersMade?.length > 0 ? offersMade[0]?.amount : 1000,
                        counterAmount:
                          offersMade && offersMade?.length > 0 ? offersMade[0]?.amount : 1000,
                        onConfirm: (amount) => {
                          sendCounterOffer.mutate(
                            // @ts-ignore
                            { amount, id: offersMade[0]?.id },
                            {
                              onSuccess: (res) => {
                                artisanOffers.refetch();
                                showSuccessMessage('Counter offer sent successfully!');
                              },
                              onError: (err) => {
                                showErrorMessage(err.message);
                              },
                            }
                          );
                        },
                      },
                    });
                  }}>
                  Counter
                </Button>

                <Button
                  isLoading={respondToOffer?.isPending}
                  disabled={
                    respondToOffer?.isPending ||
                    (offersMade && offersMade?.length > 0 && offersMade[0]?.offeredBy === 'artisan')
                  }
                  onPress={() => {
                    if (
                      offersMade &&
                      offersMade?.length > 0 &&
                      offersMade[0]?.offeredBy === 'artisan'
                    )
                      return showErrorMessage(
                        'You cannot accept your own offer. Wait for the user to send a counter offer'
                      );
                    respondToOffer?.mutate(
                      { action: 'accept' },
                      {
                        onSuccess: () => {
                          justActedRef.current = 'accept';
                          showSuccessMessage(
                            "Offer accepted! Waiting for the customer's payment to get started."
                          );
                          artisanOffers.refetch();
                          service.refetch();
                          exitScreen('jobs');
                        },
                        onError: (err) => {
                          showErrorMessage(err.message);
                        },
                      }
                    );
                  }}
                  className="flex-1">
                  Accept
                </Button>
              </View>
            </>
          ) : (
            <Button
              isLoading={sendOffer?.isPending}
              disabled={sendOffer?.isPending}
              onPress={() => {
                SheetManager.show('counter-offer-sheet', {
                  payload: {
                    type: 'offer',
                    name: service.data?.user?.profile?.fullName,
                    profileImage: service.data?.user?.profile?.avatarUrl,
                    onConfirm: (amount) => {
                      sendOffer.mutate(
                        { amount, serviceRequestId: id },
                        {
                          onSuccess: (res) => {
                            artisanOffers.refetch();
                          },
                          onError: (err) => {
                            showErrorMessage(err.message);
                          },
                        }
                      );
                    },
                  },
                });
              }}>
              Send offer
            </Button>
          )}
        </View>
      )}
    </Layout>
  );
}
