import { Dimensions, Pressable, View } from 'react-native';
import ActionSheet, { SheetManager, SheetProps } from 'react-native-actions-sheet';
import { Text } from '../ui/text';
import { ArrowLeft } from 'lucide-react-native';
import { WebView, WebViewMessageEvent, WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import {
  VerificationMetadata,
  VerificationResult,
  VerificationUserData,
  SmileIdFlowStatus,
  buildVerificationUrl,
  classifyVerificationMessage,
  classifyVerificationUrl,
  getSmileIdFlowStatus,
} from './verification-profile-sheet.utils';

const screenHeight = Dimensions.get('window').height;

export type {
  VerificationUserData,
  VerificationMetadata,
  VerificationResult,
} from './verification-profile-sheet.utils';

export interface VerificationProfileSheetPayload {
  /** Dojah only: prefilled widget data. */
  userData?: VerificationUserData;
  /** Dojah only: echoed back on the webhook. */
  metadata?: VerificationMetadata;
  /** Smile ID: hosted link from POST /verification/start. When set, Dojah is not used. */
  smileId?: {
    url: string;
    redirectUrl: string;
    /** Called once when the hosted flow redirects back; the sheet closes itself. */
    onFinish: (status: SmileIdFlowStatus) => void;
  };
  onSuccess?: (result: VerificationResult) => void;
  onError?: (error: VerificationResult) => void;
  onClose?: () => void;
}

export function VerificationProfileSheet(props: SheetProps<'verification-profile-sheet'>) {
  const [isLoading, setIsLoading] = useState(true);
  // The redirect can be seen by both onShouldStartLoadWithRequest and
  // onNavigationStateChange, several times per URL.
  const finishedRef = useRef(false);

  const { userData, metadata, smileId, onSuccess, onError, onClose } = props.payload ?? {};

  const verificationUrl = smileId?.url ?? buildVerificationUrl(userData, metadata);

  const callbackUrl = 'https://example.com/';

  const handleWebViewMessage = (event: WebViewMessageEvent) => {
    // Only the Dojah widget talks to us over postMessage.
    if (smileId) return;

    const outcome = classifyVerificationMessage(event.nativeEvent.data);

    switch (outcome.kind) {
      case 'success':
        onSuccess?.(outcome.result);
        SheetManager.hide('verification-profile-sheet');
        break;
      case 'error':
        onError?.(outcome.result);
        break;
      case 'close':
        handleClose();
        break;
      case 'unrecognized':
        break;
    }
  };

  /** Returns true if the URL is the Smile Link redirect (handled here, don't load it). */
  const handleSmileIdRedirect = (url: string) => {
    if (!smileId) return false;
    const status = getSmileIdFlowStatus(url, smileId.redirectUrl);
    if (!status) return false;

    if (!finishedRef.current) {
      finishedRef.current = true;
      SheetManager.hide('verification-profile-sheet');
      smileId.onFinish(status);
    }
    return true;
  };

  const handleShouldStartLoad = (request: ShouldStartLoadRequest) =>
    !handleSmileIdRedirect(request.url);

  const handleNavigationStateChange = (navState: WebViewNavigation) => {
    if (smileId) {
      // Fallback in case the redirect wasn't caught before loading.
      handleSmileIdRedirect(navState.url);
      return;
    }

    const outcome = classifyVerificationUrl(navState.url, callbackUrl);

    if (outcome.kind === 'success') {
      onSuccess?.(outcome.result);
      SheetManager.hide('verification-profile-sheet');
    } else if (outcome.kind === 'error') {
      onError?.(outcome.result);
    }
  };

  const handleClose = () => {
    finishedRef.current = true;
    onClose?.();
    SheetManager.hide('verification-profile-sheet');
  };

  const handleWebViewError = (syntheticEvent: { nativeEvent: { description: string } }) => {
    const { description } = syntheticEvent.nativeEvent;
    console.error('WebView error:', description);

    if (smileId) {
      if (!finishedRef.current) {
        finishedRef.current = true;
        SheetManager.hide('verification-profile-sheet');
        smileId.onFinish('fail');
      }
      return;
    }

    onError?.({
      status: 'error',
      message: description || 'WebView failed to load',
    });

    // Unlike an in-widget error message (where Dojah's own UI may offer a retry),
    // a WebView load failure means nothing ever rendered — there's no UI left to
    // retry from, so close the sheet rather than leaving a dead view open.
    SheetManager.hide('verification-profile-sheet');
  };

  return (
    <ActionSheet
      gestureEnabled={false}
      closeOnTouchBackdrop={false}
      containerStyle={{
        backgroundColor: '#FFFFFF',
      }}
      indicatorStyle={{
        width: 38,
        height: 6,
        backgroundColor: '#FFF4EA',
      }}>
      <View style={{ height: screenHeight * 1 }} className="flex gap-4">
        <View className="flex w-full flex-row items-center gap-4 px-4 pt-4">
          <Pressable onPress={handleClose} className="h-8 w-8 justify-center">
            <ArrowLeft size={24} color={'#B4B4BC'} />
          </Pressable>
          <Text className="flex-1 font-cabinet-bold text-lg text-[#1B1B1E]">
            Identity Verification
          </Text>
        </View>

        <View className="relative flex-1 overflow-hidden rounded-lg">
          {isLoading && (
            <View className="absolute inset-0 z-10 flex items-center justify-center bg-white">
              <ActivityIndicator size="large" color="#FF7C1F" />
              <Text className="mt-2 text-sm text-[#737381]">Loading verification...</Text>
            </View>
          )}

          <WebView
            originWhitelist={['*']}
            source={{ uri: verificationUrl }}
            allowsInlineMediaPlayback={true}
            mediaPlaybackRequiresUserAction={false}
            // iOS: let the page use the camera without a second, per-site prompt. The app
            // already holds camera permission (checked before the sheet opens).
            mediaCapturePermissionGrantType="grant"
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            startInLoadingState={true}
            javaScriptEnabled
            domStorageEnabled
            onMessage={handleWebViewMessage}
            onNavigationStateChange={handleNavigationStateChange}
            onError={handleWebViewError}
            onLoadStart={() => setIsLoading(true)}
            onLoadEnd={() => setIsLoading(false)}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </ActionSheet>
  );
}
