import { Pressable, View } from 'react-native';
import { Text } from '../ui/text';
import { ArrowUpRight } from 'lucide-react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { getVerificationStuckTier } from './verify-account.utils';

export function VerifyAccount() {
  const { data, isLoading } = useQuery(api.getCurrentArtisanProfile());

  if (data?.verificationStatus === 'verified' || isLoading) return null;

  const stuckTier = getVerificationStuckTier(data?.verificationStatus, data?.updatedAt);

  const goToVerify = () => {
    if (data === undefined || !data?.previousJobUrls) {
      router.navigate('/verify/step-2');
    } else {
      router.navigate('/verification');
    }
  };

  return (
    <View className="flex gap-1 rounded-[8px] border border-[#DFDFE1] bg-[#F4F4F5] p-4">
      <Text className="font-cabinet-bold text-[#1B1B1E]">Hi There! 👋</Text>

      <View className="flex flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-sm text-[#737381]">
          {stuckTier === 'support'
            ? "Your verification is taking longer than expected. If this doesn't resolve soon, please contact support."
            : stuckTier === 'retry'
              ? 'Your verification is taking longer than expected. You can retry if needed.'
              : data?.verificationStatus === 'in_progress'
                ? "Your account verification is in progress. We'll notify you once it's complete."
                : data?.verificationStatus === 'rejected'
                  ? 'Your verification has been rejected. Please retry verification or contact support.'
                  : 'You need to verify your account to get started.'}
        </Text>

        {stuckTier === 'support' ? (
          <Pressable
            onPress={() => router.navigate('/profile/mail-support')}
            className="flex flex-row items-center gap-1">
            <Text className="font-cabinet-bold text-sm text-primary">Contact Support</Text>

            <ArrowUpRight size={14} color={'#FE6A00'} />
          </Pressable>
        ) : stuckTier === 'retry' ? (
          <Pressable onPress={goToVerify} className="flex flex-row items-center gap-1">
            <Text className="font-cabinet-bold text-sm text-primary">Retry</Text>

            <ArrowUpRight size={14} color={'#FE6A00'} />
          </Pressable>
        ) : data?.verificationStatus === 'in_progress' ? null : (
          <Pressable onPress={goToVerify} className="flex flex-row items-center gap-1">
            <Text className="font-cabinet-bold text-sm text-primary">Verify</Text>

            <ArrowUpRight size={14} color={'#FE6A00'} />
          </Pressable>
        )}
      </View>
    </View>
  );
}
