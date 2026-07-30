import { Toasts } from '../Toasts';
import { OfflineModal } from '../OfflineModal';
import { CreditsModal } from '../CreditsModal';
import { SettingsModal } from '../SettingsModal';
import { ConfirmationModal } from '../ConfirmationModal';
import { DiscoveryModal } from '../modals/DiscoveryModal';
import { KingsHallModal } from '../modals/KingsHallModal';
import { TradingPostModal } from '../modals/TradingPostModal';
import { CollectionModal } from '../modals/CollectionModal';
import { IntroOverlay } from '../modals/IntroOverlay';
import { AwardCelebration } from '../AwardCelebration';
import { AdOverlay } from '../AdOverlay';
import { useGame } from '../../game/store';
import { useUi } from '../uiStore';

export function ModalLayer() {
  const adPlaying = useUi((u) => u.adPlaying);
  const confirmation = useUi((u) => u.confirmation);
  const introSeen = useGame((s) => s.onboarding.introSeen);
  const offlineSummary = useUi((u) => u.offlineSummary);
  const pendingDiscoveryId = useGame((s) => s.pendingDiscoveryId);
  const settingsOpen = useUi((u) => u.settingsOpen);
  const creditsOpen = useUi((u) => u.creditsOpen);
  const kingsHallOpen = useUi((u) => u.kingsHallOpen);
  const tradingPostOpen = useUi((u) => u.tradingPostOpen);
  const collectionOpen = useUi((u) => u.collectionOpen);

  const blockingModal = adPlaying ? (
    <AdOverlay />
  ) : confirmation ? (
    <ConfirmationModal />
  ) : !introSeen ? (
    <IntroOverlay />
  ) : offlineSummary ? (
    <OfflineModal />
  ) : pendingDiscoveryId ? (
    <DiscoveryModal />
  ) : settingsOpen ? (
    <SettingsModal />
  ) : creditsOpen ? (
    <CreditsModal />
  ) : kingsHallOpen ? (
    <KingsHallModal />
  ) : tradingPostOpen ? (
    <TradingPostModal />
  ) : collectionOpen ? (
    <CollectionModal />
  ) : null;

  return (
    <>
      <Toasts />
      <AwardCelebration />
      {blockingModal}
    </>
  );
}
