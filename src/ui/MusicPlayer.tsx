import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/store';
import { useUiSettings } from './uiSettings';
import { useUi } from './uiStore';

// Looping background music. Lives in public/audio/ so it is NOT bundled and is
// fetched lazily (preload='none' until the first user gesture), keeping it out
// of the initial download / time-to-gameplay. Volume rides Master × Music; the
// Mute toggle and ad playback both silence it (CrazyGames: mute during ads).
// Autoplay policy: browsers block audio until a user gesture, so playback only
// starts after the player's first interaction.
const MUSIC_SRC = `${import.meta.env.BASE_URL}audio/deep-hold-music-main.ogg`;

export function MusicPlayer() {
  const muted = useGame((s) => s.muted);
  const adPlaying = useUi((u) => u.adPlaying);
  const masterVolume = useUiSettings((s) => s.masterVolume);
  const musicVolume = useUiSettings((s) => s.musicVolume);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [started, setStarted] = useState(false);

  // Create the audio element once.
  useEffect(() => {
    const el = new Audio(MUSIC_SRC);
    el.loop = true;
    el.preload = 'none';
    audioRef.current = el;
    return () => {
      el.pause();
      audioRef.current = null;
    };
  }, []);

  // Start on the first user gesture (autoplay policy). One-shot listener.
  useEffect(() => {
    if (started) return;
    const onGesture = () => setStarted(true);
    const opts = { once: true, passive: true } as const;
    window.addEventListener('pointerdown', onGesture, opts);
    window.addEventListener('keydown', onGesture, opts);
    window.addEventListener('touchstart', onGesture, opts);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
      window.removeEventListener('touchstart', onGesture);
    };
  }, [started]);

  // Sync volume + play/pause with the current audio state.
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const gain = muted || adPlaying ? 0 : masterVolume * musicVolume;
    el.volume = gain;
    const shouldPlay = started && !muted && !adPlaying && gain > 0;
    if (shouldPlay) {
      // play() may reject (no file yet, autoplay race) — stay silent on failure.
      el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [started, muted, adPlaying, masterVolume, musicVolume]);

  return null;
}
