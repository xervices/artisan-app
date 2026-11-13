import { Text } from '@/components/ui/text';
import * as React from 'react';
import { Keyboard, Linking, Pressable, View } from 'react-native';
import { Layout } from '@/components/layout';
import { AuthHeader } from '@/components/auth-header';
import { Image } from 'expo-image';
import { ChevronRight, ShieldCheck, IdCard, ScanFace, AlertCircle } from 'lucide-react-native';
import { router } from 'expo-router';
import { Button } from '@/components/ui/button';
import { SheetManager } from 'react-native-actions-sheet';
import { useAuthStore } from '@/store/auth-store';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCameraPermissions } from 'expo-camera';
import { api } from '@/api';
import { showErrorMessage } from '@/api/helpers';
import { Input } from '@/components/ui/input';
import { decideCameraPermissionAction, isValidNin, normalizeNin } from '@/lib/verification.utils';

export default function Screen() {
  const { user } = useAuthStore();

  const { refetch, isLoading, isRefetching } = useQuery(api.getCurrentArtisanProfile());

  const { mutate, isPending } = useMutation(api.toggleArtisanVerification());

  const { data: verificationConfig, isLoading: isConfigLoading } = useQuery(
    api.getVerificationConfig()
  );

  const { mutate: startVerification, isPending: isStarting } = useMutation(api.startVerification());

  const { mutate: abandonVerification } = useMutation(api.abandonVerification());

  // Smile ID needs the NIN before the hosted flow opens; Dojah collects it in its widget.
  const [showNinStep, setShowNinStep] = React.useState(false);
  const [nin, setNin] = React.useState('');

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const leaveScreen = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/(home)');
    }
  };

  // Nothing was submitted, so put the artisan back to pending (the server moved them to
  // in_progress when the link was created) and keep them here to retry.
  const resetUnfinishedVerification = () => {
    abandonVerification(undefined, { onSettled: () => refetch() });
  };

  const openSmileIdSheet = (url: string, redirectUrl: string) => {
    SheetManager.show('verification-profile-sheet', {
      payload: {
        smileId: {
          url,
          redirectUrl,
          onFinish(status) {
            if (status === 'success') {
              // The result arrives by webhook — just pick up the in_progress status.
              refetch().finally(leaveScreen);
              return;
            }

            resetUnfinishedVerification();
            if (status === 'fail') {
              showErrorMessage(
                "We couldn't complete the identity check. Please make sure camera access is allowed and try again."
              );
            }
          },
        },
        onClose() {
          resetUnfinishedVerification();
        },
      },
    });
  };

  const submitNin = () => {
    if (!isValidNin(nin)) {
      showErrorMessage('Please enter your 11-digit NIN.');
      return;
    }

    Keyboard.dismiss();

    startVerification(
      { idNumber: nin },
      {
        onSuccess: (result) => {
          if (result.provider === 'smileid' && result.url && result.redirectUrl) {
            openSmileIdSheet(result.url, result.redirectUrl);
          } else {
            // Provider was switched back to Dojah between loading the screen and submitting.
            openDojahSheet();
          }
        },
        onError: (err) => {
          showErrorMessage(err?.message);
        },
      }
    );
  };

  const beginVerification = () => {
    if (verificationConfig?.provider === 'smileid') {
      setShowNinStep(true);
    } else {
      openDojahSheet();
    }
  };

  const openDojahSheet = () => {
    SheetManager.show('verification-profile-sheet', {
      payload: {
        metadata: {
          userId: user?.id,
        },
        userData: {
          email: user?.email,
        },
        onSuccess(result) {
          mutate(
            {},
            {
              onSuccess: () => {
                refetch().finally(() => {
                  if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace('/(tabs)/(home)');
                  }
                });
              },
              onError: (err) => {
                showErrorMessage(err?.message);
              },
            }
          );
        },
        onError(result) {
          showErrorMessage(result.message || 'Verification failed. Please try again.');
        },
        onClose() {
          // The widget may have reported a result we don't auto-detect, or the
          // user may have completed it and backed out manually — refetch so the
          // banner on the home screen reflects whatever actually happened.
          refetch();
        },
      },
    });
  };

  const handleStartVerification = async () => {
    // Checked up front — see verification.utils.ts for why. A WebView camera
    // request has no good way to surface "permanently denied" to the user,
    // so the selfie step would otherwise just hang with no feedback.
    const action = decideCameraPermissionAction(cameraPermission);

    if (action.kind === 'proceed') {
      beginVerification();
      return;
    }

    if (action.kind === 'blocked') {
      showErrorMessage(
        'Camera access is required to verify your identity. Please enable it in Settings.'
      );
      Linking.openSettings();
      return;
    }

    const result = await requestCameraPermission();
    if (result.granted) {
      beginVerification();
    } else if (!result.canAskAgain) {
      showErrorMessage(
        'Camera access is required to verify your identity. Please enable it in Settings.'
      );
    } else {
      showErrorMessage('Camera access is required to verify your identity.');
    }
  };

  return (
    <Layout
      useBackground
      stickyHeader={
        <View className="pb-4">
          <AuthHeader
            title="Identity Verification"
            rightComponent={
              <Pressable
                onPress={() => {
                  if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace('/(tabs)/(home)');
                  }
                }}>
                <Text className="font-cabinet-medium text-sm text-muted-foreground">Skip</Text>
              </Pressable>
            }
          />
        </View>
      }>
      <View className="flex-1">
        <View className="flex-1 items-center justify-center py-8">
          <View className="mb-8 items-center justify-center rounded-full bg-[#0A0A0B]/10 p-6">
            <ShieldCheck size={64} color="#0A0A0B" strokeWidth={1.5} />
          </View>

          <Text className="mb-2 text-center font-cabinet-bold text-2xl text-foreground">
            Let's verify your identity
          </Text>

          <Text className="mb-10 text-center font-cabinet-medium text-base text-muted-foreground">
            To ensure a secure community for everyone, we need to verify your identity.
          </Text>

          <View className="mb-6 flex-row items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <AlertCircle size={20} color="#3B82F6" className="mt-0.5 flex-shrink-0" />
            <View className="flex-1">
              <Text className="font-cabinet-bold text-blue-900">Verification Timeline</Text>
              <Text className="mt-1 font-cabinet-medium text-sm text-blue-800">
                Once your profile is verified, you'll be notified. Please note that verification may
                take some time to process.
              </Text>
            </View>
          </View>

          {showNinStep ? (
            <View className="w-full gap-2">
              <Text className="font-cabinet-bold text-base text-foreground">
                National Identification Number (NIN)
              </Text>
              <Input
                value={nin}
                onChangeText={(value) => setNin(normalizeNin(value))}
                placeholder="Enter your 11-digit NIN"
                keyboardType="number-pad"
                maxLength={11}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={submitNin}
              />
              <Text className="font-cabinet-medium text-xs text-muted-foreground">
                Don't know your NIN? Dial *346# from the phone number linked to it. Next, you'll
                take a quick selfie to confirm it's you.
              </Text>
            </View>
          ) : (
            <View className="w-full gap-6">
              <View className="flex-row items-start gap-4 rounded-2xl border border-border bg-card p-4">
                <View className="rounded-full bg-[#0A0A0B]/10 p-2.5">
                  <IdCard size={24} color="#0A0A0B" />
                </View>
                <View className="flex-1 gap-1">
                  <Text className="font-cabinet-bold text-base text-foreground">Government ID</Text>
                  <Text className="font-cabinet-medium text-sm text-muted-foreground">
                    Government approved id BVN and NIN number
                  </Text>
                </View>
              </View>

              <View className="flex-row items-start gap-4 rounded-2xl border border-border bg-card p-4">
                <View className="rounded-full bg-[#0A0A0B]/10 p-2.5">
                  <ScanFace size={24} color="#0A0A0B" />
                </View>
                <View className="flex-1 gap-1">
                  <Text className="font-cabinet-bold text-base text-foreground">
                    Liveness Check
                  </Text>
                  <Text className="font-cabinet-medium text-sm text-muted-foreground">
                    Take a quick liveness check to prove you're a real person.
                  </Text>
                </View>
              </View>
            </View>
          )}
        </View>

        <View>
          <Button
            className="w-full"
            isLoading={isLoading || isRefetching || isPending || isConfigLoading || isStarting}
            disabled={
              isLoading ||
              isRefetching ||
              isPending ||
              isConfigLoading ||
              isStarting ||
              (showNinStep && !isValidNin(nin))
            }
            onPress={showNinStep ? submitNin : handleStartVerification}>
            {showNinStep ? 'Continue' : 'Start Verification'}
          </Button>
          <Text className="mt-4 text-center font-cabinet-medium text-xs text-muted-foreground">
            Your data is securely stored and never shared without your consent.
          </Text>
        </View>
      </View>
    </Layout>
  );
}
