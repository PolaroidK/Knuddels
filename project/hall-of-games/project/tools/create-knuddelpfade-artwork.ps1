Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $root 'src/client'
$catalogPath = Join-Path $assets 'games/knuddelpfade/assets/knuddelpfade-catalog-card-v1.png'
$nicklistPath = Join-Path $assets 'assets/nicklist/knuddelpfade.png'
$redPath = Join-Path $assets 'assets/figures/full/knuddel-red.png'
$bluePath = Join-Path $assets 'assets/figures/full/knuddel-blue.png'

function New-Path([System.Drawing.RectangleF]$rect, [single]$radius) {
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $size = $radius * 2
  $path.AddArc($rect.X, $rect.Y, $size, $size, 180, 90)
  $path.AddArc($rect.Right - $size, $rect.Y, $size, $size, 270, 90)
  $path.AddArc($rect.Right - $size, $rect.Bottom - $size, $size, $size, 0, 90)
  $path.AddArc($rect.X, $rect.Bottom - $size, $size, $size, 90, 90)
  $path.CloseFigure()
  return $path
}

function Paint-Rounded([System.Drawing.Graphics]$graphics, [System.Drawing.RectangleF]$rect, [single]$radius, [System.Drawing.Brush]$fill, [System.Drawing.Pen]$line) {
  $path = New-Path $rect $radius
  $graphics.FillPath($fill, $path)
  if ($line) { $graphics.DrawPath($line, $path) }
  $path.Dispose()
}

function Configure-Graphics([System.Drawing.Graphics]$graphics) {
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
}

function Paint-Board([System.Drawing.Graphics]$graphics, [int]$x, [int]$y, [int]$tile, [int]$gap) {
  $size = (6 * $tile) + (5 * $gap)
  $frame = [System.Drawing.RectangleF]::new($x - 12, $y - 12, $size + 24, $size + 24)
  Paint-Rounded $graphics $frame 18 ([System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(236, 23, 35, 54))) ([System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 222, 170, 67), 4))
  $centers = @{}
  for ($row = 0; $row -lt 6; $row++) {
    for ($column = 0; $column -lt 6; $column++) {
      $left = $x + ($column * ($tile + $gap)); $top = $y + ($row * ($tile + $gap))
      $rect = [System.Drawing.RectangleF]::new($left, $top, $tile, $tile)
      $fill = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect, [System.Drawing.Color]::FromArgb(255, 33, 72, 111), [System.Drawing.Color]::FromArgb(255, 12, 37, 65), 45)
      Paint-Rounded $graphics $rect 8 $fill ([System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 79, 121, 156), 1.5))
      $fill.Dispose()
      $centers["$column,$row"] = [System.Drawing.PointF]::new($left + ($tile / 2), $top + ($tile / 2))
    }
  }
  $route = @('0,5', '1,5', '1,4', '2,4', '2,3', '3,3', '3,2', '4,2', '4,1', '5,1')
  $glow = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(92, 255, 187, 48), 26); $glow.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $gold = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 247, 203, 85), 12); $gold.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $light = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 255, 239, 163), 3); $light.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $routePath = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $points = [System.Collections.Generic.List[System.Drawing.PointF]]::new()
  foreach ($step in $route) { $points.Add($centers[$step]) }
  $routePath.AddLines($points.ToArray())
  $graphics.DrawPath($glow, $routePath); $graphics.DrawPath($gold, $routePath); $graphics.DrawPath($light, $routePath)
  $routePath.Dispose(); $glow.Dispose(); $gold.Dispose(); $light.Dispose()
  return $centers
}

$red = [System.Drawing.Image]::FromFile($redPath)
$blue = [System.Drawing.Image]::FromFile($bluePath)

[System.IO.Directory]::CreateDirectory((Split-Path -Parent $catalogPath)) | Out-Null
$catalog = [System.Drawing.Bitmap]::new(660, 480)
$graphics = [System.Drawing.Graphics]::FromImage($catalog); Configure-Graphics $graphics
$backdrop = [System.Drawing.Drawing2D.LinearGradientBrush]::new([System.Drawing.Rectangle]::new(0, 0, 660, 480), [System.Drawing.Color]::FromArgb(255, 7, 22, 44), [System.Drawing.Color]::FromArgb(255, 25, 57, 88), 35)
$graphics.FillRectangle($backdrop, 0, 0, 660, 480); $backdrop.Dispose()
for ($i = 0; $i -lt 34; $i++) {
  $spark = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(100 + (($i % 3) * 30), 250, 194, 78))
  $diameter = 2 + (($i % 3) * 2); $graphics.FillEllipse($spark, 20 + (($i * 97) % 620), 18 + (($i * 61) % 430), $diameter, $diameter); $spark.Dispose()
}
Paint-Board $graphics 134 64 58 7 | Out-Null
$graphics.DrawImage($red, [System.Drawing.Rectangle]::new(8, 266, 205, 182))
$graphics.DrawImage($blue, [System.Drawing.Rectangle]::new(486, 7, 164, 140))
$graphics.Dispose(); $catalog.Save($catalogPath, [System.Drawing.Imaging.ImageFormat]::Png); $catalog.Dispose()

$icon = [System.Drawing.Bitmap]::new(64, 64)
$graphics = [System.Drawing.Graphics]::FromImage($icon); Configure-Graphics $graphics
Paint-Rounded $graphics ([System.Drawing.RectangleF]::new(1, 1, 62, 62)) 12 ([System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 11, 33, 62))) ([System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 225, 178, 65), 2))
Paint-Board $graphics 13 15 6 1 | Out-Null
$graphics.DrawImage($red, [System.Drawing.Rectangle]::new(1, 35, 28, 25))
$graphics.DrawImage($blue, [System.Drawing.Rectangle]::new(38, 3, 25, 22))
$graphics.Dispose(); $icon.Save($nicklistPath, [System.Drawing.Imaging.ImageFormat]::Png); $icon.Dispose()
$red.Dispose(); $blue.Dispose()
