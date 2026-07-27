# Background music

Drop the compressed background-music track here as:

    public/audio/music.ogg

- **Format:** Opus-in-Ogg (`.ogg`) at ~96–128 kbps is ideal for the CrazyGames
  target browsers (Chrome/Edge). MP3 128 kbps works as a universal fallback —
  if you use `.mp3`, update `MUSIC_SRC` in `src/ui/MusicPlayer.tsx`.
- **Do NOT ship FLAC/WAV** — lossless blows the < 5 MB build budget. Convert:

      ffmpeg -i track.flac -c:a libopus -b:a 96k music.ogg

- A well-looped 30–90 s segment keeps the file ~0.5–1.5 MB and loops seamlessly.
- Files in `public/` are served as-is (not bundled) and this track is fetched
  lazily on the first user interaction — it never blocks time-to-gameplay.

Playback is wired in `src/ui/MusicPlayer.tsx`: loops, starts on the first user
gesture, rides Master × Music volume, and is silenced by Mute and during ads.
