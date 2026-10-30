import * as React from 'react';
import { Platform, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { OtpInput } from 'react-native-otp-entry';
import { useMutation } from '@tanstack/react-query';
import { SheetManager } from 'react-native-actions-sheet';

import { Text } from '@/components/ui/text';
import { Layout } from '@/components/layout';
import { AuthHeader } from '@/components/auth-header';
import { useTimer } from '@/hooks/use-timer';
import { useAuthStore } from '@/store/auth-store';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

import { api } from '@/api';
import { showErrorMessage, showSuccessMessage } from '@/api/helpers';

export default function Screen() {
  const {
    email,
    phone,
    otpDeliveryFailed,
  }: { email: string; phone: string; otpDeliveryFailed?: string } = useLocalSearchParams();

  const { user } = useAuthStore();

  const [otpDisabled, setOTPDisabled] = React.useState(false);
  const [timer, setTimer] = React.useState(60);
  const [deliveryFailed, setDeliveryFailed] = React.useState(otpDeliveryFailed === '1');
  const { minute, seconds } = useTimer({ sec: timer });

  const verifyAccount = useMutation({
    ...api.verifyAccount(),
    onMutate: () => {
      setOTPDisabled(true);
    },
    onSuccess: (data) => {
      SheetManager.show('success-sheet', {
        payload: {
          title: 'Welcome',
          subtitle:
            'You have successfully signed up to Xervices. You will be redirected to the home page shortly.',
          onRedirect: () => {
            if (user?.isArtisan) {
              useAuthStore.getState().setLoginState(true);
              router.replace('/verify');
            } else {
              router.replace('/become-artisan');
            }
          },
        },
      });
    },
    onError: (err) => {
      showErrorMessage(err.message);
    },
    onSettled: () => [setOTPDisabled(false)],
  });

  const resendVerificationCode = useMutation({
    ...api.resendVerificationCode(),
    onSuccess: (data) => {
      if (data?.otpDeliveryFailed) {
        setDeliveryFailed(true);
        showErrorMessage("We couldn't send your code. Please try again in a moment.");
      } else {
        setDeliveryFailed(false);
        showSuccessMessage('Verification code sent to your email successfully.');
      }
    },
    onError: (err) => {
      showErrorMessage(err.message);
    },
  });

  const handleOnResendOTP = () => {
    if (Number(seconds) > 0) return;

    setTimer((prev) => prev + 30);

    resendVerificationCode.mutate({ type: 'email', email });
  };

  return (
    <Layout useBackground>
      <View className="flex-1 gap-6">
        <View className="flex gap-2">
          <AuthHeader title="Verify " />
          {deliveryFailed ? (
            <Text className="text-center text-red-500">
              We couldn't send a code to{' '}
              {email && <Text className="text-center leading-none text-primary">{email}</Text>}{' '}
              {phone && <Text className="text-center leading-none text-primary">{phone}</Text>}.
              Tap resend below to try again.
            </Text>
          ) : (
            <Text className="text-center text-[#737381]">
              A verification code has been sent to{' '}
              {email && <Text className="text-center leading-none text-primary">{email}</Text>}{' '}
              <Text className="text-center leading-none text-[#737381]">and</Text>{' '}
              {phone && <Text className="text-center leading-none text-primary">{phone}</Text>}{' '}
              <Text className="text-center leading-none text-[#737381]">
                Please check your email to retrieve the code and enter it here.
              </Text>
            </Text>
          )}
        </View>

        <View className="mt-16">
          <OtpInput
            numberOfDigits={6}
            theme={{
              pinCodeContainerStyle: {
                width: 45,
                aspectRatio: 1 / 1,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#C8C8CF',
              },
              focusStickStyle: {
                backgroundColor: '#FE6A00',
              },
              focusedPinCodeContainerStyle: {
                borderColor: '#FE6A00',
              },
              pinCodeTextStyle: {
                fontSize: 24,
                color: '#1B1B1E',
                fontFamily: 'CabinetGrotesk-Bold',
              },
            }}
            disabled={otpDisabled}
            onFilled={(value) => {
              verifyAccount.mutate({ code: value, email, type: 'account_verification' });
            }}
          />
        </View>

        <View className="flex flex-row items-center justify-center gap-1.5">
          {verifyAccount.isPending || resendVerificationCode.isPending ? (
            <LoadingIndicator size={24} />
          ) : Number(seconds) > 0 ? (
            <Text className="text-center text-[#737381]">
              Wait to request code in:{' '}
              <Text className="text-primary">
                {minute}:{seconds}
              </Text>
            </Text>
          ) : (
            <Text className="text-center text-[#737381]">
              Haven’t gotten any code?{' '}
              <Text onPress={handleOnResendOTP} className="text-primary">
                Resend
              </Text>
            </Text>
          )}
        </View>
      </View>
    </Layout>
  );
}
