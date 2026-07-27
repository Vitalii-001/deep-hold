# Deep Hold — «мова особливих моментів» (event frame) — дизайн

Дата: 2026-07-21. Статус: **напрям підтверджено власником** (чат, 2026-07-21).
Скоуп — тільки презентація сповіщень/подій. Баланс, механіки, save/load,
Zustand-логіку симуляції, числа нагород і суми discovery — **не чіпати**.

## Проблема

Усі сповіщення йдуть в один канал — маленький тост знизу (`pushToast`, 3.2с,
cap 4). Тому урочисті моменти (Charter goal / Chapter complete / Royal Order /
permanent boon / трофей) виглядають так само дешево, як «Hired a Miner», і тонуть
у шумі оперативних тостів. Discovery-модалка — така сама generic parchment-коробка,
як Settings; знахідка в шахті не має ні атмосфери, ні місця, ні ідентичності.

## Ідея: спільний «event frame»

Один візуальний стиль урочистих моментів на **двох поверхнях**:

1. **Discovery-модалка** (блокуючий вибір) — переробка наявної.
2. **Royal Proclamation banner** (неблокуюче святкування) — новий; замінює
   «honor»-тости.

Спільна мова: темна `--cave-surface` основа + mood-glow кільце кольором події +
золото/royal орнаментальна рамка + **намальований емблем** (SVG) + міні-портрет
**Royal Steward** як наскрізний голос-оповідач (він уже веде intro/offline/tutorial)
+ reveal-анімація. Портал-safe: неблокуюче для банера, без важких blur/shadow
(Chromebook), reduced-motion скрізь.

**Наскрізний поділ ролей:** Steward — спільний **голос** (портрет), емблем —
**подія-специфічне** мистецтво. Discovery = «звіт шахтарів» (cave-frame + емблем
події), Proclamation = «указ корони» (той самий frame, royal/gold настрій).

## Presentation-only мапінг (у UI, НЕ в config)

Правило репо: баланс — у `config/*`, презентація — в UI. Тож емблем+настрій
кожної discovery живуть у **UI-мапі** (keyed by discovery id) з fallback по кольору
шару (`layerAtDepth(d.depth).color`). Config `discoveries.ts` **не міняємо**.

`src/ui/events/eventPresentation.ts` (новий):
```ts
export type MoodId = 'spring' | 'fungus' | 'iron' | 'clan' | 'gold' | 'crystal' | 'gate' | 'strange' | 'royal';
export type EmblemKind = 'spring' | 'mushroom' | 'shrine' | 'banner' | 'door' | 'crystal' | 'gate' | 'vision' | 'decree';

interface EventPresentation { emblem: EmblemKind; mood: MoodId; }

// discovery id -> presentation (fallback: derive mood from layer color, emblem 'decree')
export const DISCOVERY_PRESENTATION: Record<string, EventPresentation> = {
  coldSpring:   { emblem: 'spring',   mood: 'spring'  },
  mushroomNook: { emblem: 'mushroom', mood: 'fungus'  },
  ironShrine:   { emblem: 'shrine',   mood: 'iron'    },
  clanBanner:   { emblem: 'banner',   mood: 'clan'    },
  goldenDoor:   { emblem: 'door',     mood: 'gold'    },
  crystalChoir: { emblem: 'crystal',  mood: 'crystal' },
  sealedGate:   { emblem: 'gate',     mood: 'gate'    },
  singingMold:  { emblem: 'vision',   mood: 'strange' },
  blueVisions:  { emblem: 'vision',   mood: 'strange' },
};

// MoodId -> CSS glow color (all from the palette tokens added 2026-07-21)
export const MOOD_COLOR: Record<MoodId, string> = {
  spring: 'var(--rare)', fungus: 'var(--grass)', iron: 'var(--warning)',
  clan: 'var(--royal)', gold: 'var(--gold)', crystal: 'var(--crystal)',
  gate: 'var(--danger)', strange: 'var(--quest-glow)', royal: 'var(--royal)',
};
```

## A. Royal Proclamation banner (нове, неблокуюче)

- Черга в `uiStore`: `proclamations: Proclamation[]`, `pushProclamation(p)`,
  `dismissProclamation(id)`. `Proclamation = { id, title, detail?, emblem, mood, icon? }`.
  Cap 3, показуємо по одному (перший у черзі), авто-дисміс ~3.2с.
- Компонент `src/ui/events/ProclamationBanner.tsx` — **top-center**, розгортається
  (unfurl: scaleX/opacity) як стрічка-указ; емблем ліворуч, Steward міні-портрет,
  title (gold), detail (light-on-dark). Клас `.proclamation` з `--mood` inline.
- Монтується в `ModalLayer` поряд із `Toasts` (обидва — не в блокуючому ланцюжку).
- **Джерела (honor-tier), переведені з тостів на банер** у `Watchers`/`AwardCelebration`:
  Charter goal complete, Chapter complete, Royal Order complete, permanent boon,
  King's Hall award (trophy/artifact/record — через `AwardCelebration`).
  Кожне передає `emblem: 'decree'` (або власну іконку для award) + `mood: 'royal'/'gold'`.

## B. Discovery-модалка (переробка наявної)

`DiscoveryModal.tsx` + CSS `.discovery-modal`:
- **Frame:** темний `--cave-surface`, золото/royal рамка, mood-glow кільце
  (`box-shadow`/`::before`) кольором `MOOD_COLOR[mood]`. Замість плоского parchment.
- **Хедер:** намальований емблем (~64px, SVG) + Steward міні-портрет у кутку +
  eyebrow «Your miners report — {depth} m» + `<h2>` назва.
- **Тіло:** flavor-текст (italic, `--text-on-dark`).
- **Опції:** дві кнопки. Ризикова (`option.caveInChance` є) — `--warning` тінт +
  маркер ризику (⚠ + «cave-in risk»); безпечна — нейтральна. Вибір читається як
  рішення, не як порівняння чисел. Числа/нагороди — **не міняємо**.
- Поведінка: без dismiss по backdrop (лишається — треба обрати), як зараз.
- **Reveal-анімація:** `discoveryReveal` — scale-in + пил біля основи; reduced-motion
  → без анімації. Пил — реюз патерну `.mine-dust`/`chipFly`.

## Шум оперативних тостів (прибрати/лишити)

У `Watchers.tsx`:
- **Прибрати** (чистий шум, панелі й так оновлюються): тост найму (`🧔 Hired a…`),
  тост апгрейду (`⭐ …`).
- **Лишити малими info-тостами:** побудова будівлі (має власну surface-анімацію),
  cave-in, strike/back-to-work (застереження безпеки), milestone-и (часті
  production-нудж; не робимо їх банерами, щоб не спамити на старті на 20 м).
- **Перевести на banner (honor):** charter goal, chapter complete, royal order,
  permanent boon, award-и.

## Графіка — що і де малювати (SVG, БЕЗ растру)

Усе — inline-SVG у стилі `RockChunkIcon`/`FindIcon` (єдина товста темна обводка
`#26170a`, cartoon-заливки, viewBox 0 0 40 40), щоб лягало в наявну мову. **Я малюю
все це сам** у цьому проході; растрові WebP — пізніше за `ART_CONTRACT.md`, якщо
захочемо.

Новий `src/ui/events/EventEmblem.tsx` — один компонент, проп `kind: EmblemKind`,
малює 9 емблемів:

| kind | Для чого | Опис малюнка (SVG) |
|---|---|---|
| `spring` | Cold Spring | синя крапля/струмок по камені, відблиск |
| `mushroom` | Mushroom Nook | гриб зі світним капелюшком (grass-glow) |
| `shrine` | Iron Shrine | камінь із викарбуваним молотом |
| `banner` | Clan Banner | подертий прапор на держаку, клан-мітка |
| `door` | Golden Door | золоті двері з тонкою щілиною світла |
| `crystal` | Crystal Choir | кластер кристалів, що «дзвенять» (лінії-ноти) |
| `gate` | Sealed Gate | масивні кам'яні ворота з рунним замком |
| `vision` | strange (mold/visions) | око/спора зі світним ореолом |
| `decree` | Proclamation banner (charter/chapter/order/boon) | сувій-указ із золотою печаткою |

**Стиль/розміри:** 64px у хедері discovery; ~34px у банері (поряд з title).
Кольори емблема — власна тематична заливка (не токенізуємо кожен hex; це «арт»,
як RockChunkIcon), АЛЕ mood-glow навколо — через `MOOD_COLOR` токен. Обводка
спільна. Емблем `decree` для award-ів може підмінятися власною іконкою нагороди
(трофей/артефакт мають свої в атласі) — банер приймає опційний `icon`, інакше
малює `decree`.

**Steward-портрет** — реюз наявного `AssistantPortrait` (є `assistang-icon.webp`),
менший розмір; НЕ малюю новий.

## Файли

| Файл | Дія |
|---|---|
| `src/ui/events/eventPresentation.ts` | новий — мапи emblem/mood/color |
| `src/ui/events/EventEmblem.tsx` | новий — 9 намальованих SVG-емблемів |
| `src/ui/events/ProclamationBanner.tsx` | новий — банер указу |
| `src/ui/uiStore.ts` | + `proclamations`, `pushProclamation`, `dismissProclamation` |
| `src/ui/Watchers.tsx` | honor-події → `pushProclamation`; прибрати hire/upgrade тости |
| `src/ui/AwardCelebration.tsx` | award-и → `pushProclamation` (замість honor-тоста) |
| `src/ui/modals/DiscoveryModal.tsx` | емблем + Steward + eyebrow + характер опцій |
| `src/ui/layout/ModalLayer.tsx` | змонтувати `<ProclamationBanner/>` |
| `src/styles.css` | `.proclamation*`, переробка `.discovery-modal*`, reveal/unfurl keyframes, mood-glow; reduced-motion + high-contrast |
| `src/ui/uiStore.test.ts` | + тест черги proclamations (enqueue/cap/dismiss) |

## Тестування

- `uiStore`: proclamation-черга — enqueue, cap 3, dismiss по id (юніт).
- Решта — UI: build/typecheck + screenshot-верифікація власника (discovery-модалка
  на 2-3 настроях, банер charter/chapter/award, high-contrast, 800×450, mobile).
- Логічні тести (charter/awards/discoveries) не змінюються — ми не чіпаємо логіку.

## Поза скоупом

Зміни сум/шансів discovery та нагород; нові механіки подій; растрові WebP-емблеми;
звук (можемо додати наявний `sfx.coin`/`pick` на банер/reveal, але не новий звук);
переробка milestone-логіки.
