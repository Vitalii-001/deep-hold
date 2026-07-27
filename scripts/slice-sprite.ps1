# slice-sprite.ps1 — turn a hand-painted multi-frame character sheet into an
# aligned horizontal sprite strip for CSS steps() animation.
#
# Why this exists: our animated characters (e.g. the mining dwarf) come as
# sheets like src/assets/characters/miner_v1.png — several frames laid out in a
# grid. AI-painted sheets are NOT a clean uniform grid and the figure drifts
# frame-to-frame, so a naive CSS sprite jitters. This script detects each
# frame, ALIGNS them by the TORSO centre of mass, and composes a uniform strip.
#
# Usage:
#   pwsh scripts/slice-sprite.ps1 -In src/assets/characters/miner_v1.png `
#        -Out src/assets/characters/miner_strip.png -Rows 2 -Cols 5 -FrameH 120
#
# Then wire it up like src/ui/mine/MinerSprite.tsx + the .miner-sprite CSS.
#
# Key decisions (learned the hard way — keep them):
#  * Check transparency first: sheets may look dark but be alpha-transparent
#    (corners A=0). If a real background is baked in, this pipeline won't help.
#  * Anchor by the TORSO centroid (a mid-height horizontal band), NOT the feet
#    or the whole bbox. Feet/bbox anchoring lets the pick-on-the-ground drag the
#    centre, so the body slides back-and-forth. The eye tracks the body mass, so
#    pinning it minimizes the perceived slide.
#  * No cwebp/ffmpeg on this machine → we emit a PNG strip via System.Drawing.
#    That's fine for our <5 MB budget (a downscaled strip is ~200 KB).

param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Rows = 2,
  [int]$Cols = 5,
  [int]$FrameH = 120,   # final per-frame height (≈2x display size); width follows the aspect
  [int]$Pad = 10
)

Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Bitmap][System.Drawing.Image]::FromFile((Resolve-Path $In))
$W = $src.Width; $H = $src.Height
$rowH = [int]($H / $Rows)
function A($x, $y) { $src.GetPixel($x, $y).A }

# --- detect the per-frame x-bands in each row from alpha coverage ------------
function XBands($y0, $y1) {
  $res = @(); $inBand = $false; $start = 0
  for ($x = 0; $x -lt $W; $x += 3) {
    $cnt = 0
    for ($y = $y0; $y -lt $y1; $y += 6) { if ((A $x $y) -gt 30) { $cnt++ } }
    $has = $cnt -gt 1
    if ($has -and -not $inBand) { $start = $x; $inBand = $true }
    if (-not $has -and $inBand) { $res += , @($start, $x); $inBand = $false }
  }
  if ($inBand) { $res += , @($start, $W) }
  # keep the widest $Cols bands (drops stray specks / pick tips)
  return ($res | Sort-Object { $_[1] - $_[0] } -Descending | Select-Object -First $Cols | Sort-Object { $_[0] })
}

$frames = @()
for ($r = 0; $r -lt $Rows; $r++) {
  $y0 = $r * $rowH; $y1 = $y0 + $rowH
  foreach ($b in (XBands $y0 $y1)) { $frames += , @($b[0], $b[1], $y0, $y1) }
}

# --- per-frame tight bbox + torso-centroid anchor ----------------------------
$info = @()
foreach ($f in $frames) {
  $x0 = $f[0]; $x1 = $f[1]; $ry0 = $f[2]; $ry1 = $f[3]
  $top = $ry1; $bot = $ry0
  for ($y = $ry0; $y -lt $ry1; $y += 2) { $has = $false; for ($x = $x0; $x -lt $x1; $x += 3) { if ((A $x $y) -gt 30) { $has = $true; break } }; if ($has) { if ($y -lt $top) { $top = $y }; if ($y -gt $bot) { $bot = $y } } }
  $lft = $x1; $rgt = $x0
  for ($x = $x0; $x -lt $x1; $x += 2) { $has = $false; for ($y = $top; $y -le $bot; $y += 3) { if ((A $x $y) -gt 30) { $has = $true; break } }; if ($has) { if ($x -lt $lft) { $lft = $x }; if ($x -gt $rgt) { $rgt = $x } } }
  # torso centroid over the 28%..68% height band (pick sits above/below it)
  $bandTop = [int]($top + ($bot - $top) * 0.28)
  $bandBot = [int]($top + ($bot - $top) * 0.68)
  $sum = 0; $cnt = 0
  for ($x = $lft; $x -le $rgt; $x += 2) { for ($y = $bandTop; $y -le $bandBot; $y += 2) { if ((A $x $y) -gt 40) { $sum += $x; $cnt++ } } }
  $cx = if ($cnt -gt 0) { [int]($sum / $cnt) } else { [int](($lft + $rgt) / 2) }
  $info += , @($lft, $top, $rgt, $bot, $cx)
}

# --- uniform canvas sized so every frame fits when aligned by ($cx, $bot) -----
$maxL = 0; $maxR = 0; $maxUp = 0
foreach ($i in $info) { $l = $i[4] - $i[0]; $r = $i[2] - $i[4]; $up = $i[3] - $i[1]; if ($l -gt $maxL) { $maxL = $l }; if ($r -gt $maxR) { $maxR = $r }; if ($up -gt $maxUp) { $maxUp = $up } }
$fw = $maxL + $maxR + 2 * $Pad
$fh = $maxUp + 2 * $Pad
$anchorX = $maxL + $Pad
$anchorBottom = $fh - $Pad
$n = $info.Count

$strip = New-Object System.Drawing.Bitmap (($fw * $n), $fh)
$g = [System.Drawing.Graphics]::FromImage($strip)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
for ($k = 0; $k -lt $n; $k++) {
  $i = $info[$k]; $lft = $i[0]; $top = $i[1]; $rgt = $i[2]; $bot = $i[3]; $cx = $i[4]
  $sw = $rgt - $lft + 1; $sh = $bot - $top + 1
  $sr = New-Object System.Drawing.Rectangle $lft, $top, $sw, $sh
  $dx = [int]($k * $fw + $anchorX - ($cx - $lft))
  $dy = [int]($anchorBottom - $sh)
  $dr = New-Object System.Drawing.Rectangle $dx, $dy, $sw, $sh
  $g.DrawImage($src, $dr, $sr, [System.Drawing.GraphicsUnit]::Pixel)
}
$g.Dispose()

# --- downscale to FrameH and save --------------------------------------------
$nw = [int]($fw * $FrameH / $fh) * $n
$final = New-Object System.Drawing.Bitmap $nw, $FrameH
$fg = [System.Drawing.Graphics]::FromImage($final)
$fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$fg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$fg.DrawImage($strip, (New-Object System.Drawing.Rectangle 0, 0, $nw, $FrameH))
$fg.Dispose()
$final.Save((Join-Path (Get-Location) $Out), [System.Drawing.Imaging.ImageFormat]::Png)

"frames=$n  nativeFrame=${fw}x${fh}  strip=${nw}x${FrameH}  out=$Out"
$src.Dispose(); $strip.Dispose(); $final.Dispose()
