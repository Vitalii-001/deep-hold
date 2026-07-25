# find-beams.ps1 — measure the top edge of each painted cross-beam in the tiled
# shaft background, so src/ui/mine/mineScale.ts can anchor shaft workers on them.
#
# Run this whenever the shaft background art changes, then copy the reported
# rows into BEAM_ROWS_PX and the image height into TILE_H:
#
#   pwsh scripts/find-beams.ps1 -In src/assets/layers/mine_bg_v2.png
#
# Why it exists: the art was once swapped for a shorter tile while the constants
# kept the old height, and every repeat pushed the dwarves further off their
# beams — a drift invisible in tests and only catchable by eye.
#
# Beams are timber spanning the shaft over dark rock, so a row is "beam" when a
# large share of its middle pixels are mid-bright and warm (R clearly above B).
# Lanterns are brighter but narrow, which is why this counts share-of-row
# instead of thresholding mean brightness.
param([Parameter(Mandatory = $true)][string]$In)

Add-Type -AssemblyName System.Drawing
$bmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $In).Path)
$w = $bmp.Width
$h = $bmp.Height
$x0 = [int]($w * 0.15)
$x1 = [int]($w * 0.85)

function TimberPct([int]$y) {
  $t = 0; $n = 0
  for ($x = $x0; $x -lt $x1; $x += 3) {
    $c = $bmp.GetPixel($x, $y)
    $lum = $c.R * 0.299 + $c.G * 0.587 + $c.B * 0.114
    if ($lum -gt 45 -and $lum -lt 150 -and ($c.R - $c.B) -gt 25) { $t++ }
    $n++
  }
  return 100.0 * $t / $n
}

# Approximate tops from the bucketed profile; scan a window around each and
# report the first row where the timber share crosses 25%.
$approx = @(176, 408, 632, 856, 1088, 1320)
Write-Output "image ${w}x${h}"
foreach ($a in $approx) {
  $found = -1
  for ($y = [math]::Max(0, $a - 24); $y -lt [math]::Min($h, $a + 24); $y++) {
    if ((TimberPct $y) -ge 25) { $found = $y; break }
  }
  if ($found -ge 0) {
    Write-Output ("beam top row {0}  fraction(/{1}) = {2}" -f $found, $h, [math]::Round($found / $h, 5))
  }
  else {
    Write-Output ("beam near {0}: no row crossed 25%" -f $a)
  }
}
$bmp.Dispose()
