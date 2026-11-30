param(
    [string]$RepositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path,
    [bool]$OnlyProportionalPieces = $true
)

Add-Type -AssemblyName System.Drawing

$assets = Join-Path $RepositoryRoot 'project\src\client\assets'
$gameAssets = Join-Path $RepositoryRoot 'project\src\client\games\knuddelmerkmale\assets'
$pieceDirectory = Join-Path $gameAssets 'pieces'
if ($OnlyProportionalPieces) { $pieceDirectory = Join-Path $pieceDirectory 'proportional-v2' }
$sourceAssetDirectory = Join-Path $RepositoryRoot 'project\tools\asset-sources\knuddelmerkmale'
$masterDirectory = Join-Path $sourceAssetDirectory 'masters'
$catalogueAsset = Join-Path $assets 'game-art\knuddelmerkmale.png'
$nicklistAsset = Join-Path $assets 'nicklist\knuddelmerkmale.png'
$featureColours = @{ $false = 'purple'; $true = 'yellow' }
$preparedMasters = @{}

New-Item -ItemType Directory -Force -Path $pieceDirectory | Out-Null

# Jede Stufe erhält denselben Skalierungsfaktor auf beiden Achsen, auch nach dem Freistellen.
function Get-ContainedRectangle([int]$width, [int]$height, [System.Drawing.Rectangle]$area) {
    $factor = [math]::Min($area.Width / [double]$width, $area.Height / [double]$height)
    $scaledWidth = [int][math]::Round($width * $factor)
    $scaledHeight = [int][math]::Round($height * $factor)
    return [System.Drawing.Rectangle]::new($area.X + [int](($area.Width - $scaledWidth) / 2), $area.Bottom - $scaledHeight, $scaledWidth, $scaledHeight)
}

function New-RoundedPath([System.Drawing.RectangleF]$rectangle, [single]$radius) {
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $diameter = $radius * 2
    $path.AddArc($rectangle.X, $rectangle.Y, $diameter, $diameter, 180, 90)
    $path.AddArc($rectangle.Right - $diameter, $rectangle.Y, $diameter, $diameter, 270, 90)
    $path.AddArc($rectangle.Right - $diameter, $rectangle.Bottom - $diameter, $diameter, $diameter, 0, 90)
    $path.AddArc($rectangle.X, $rectangle.Bottom - $diameter, $diameter, $diameter, 90, 90)
    $path.CloseFigure()
    return $path
}

function New-Canvas([int]$width, [int]$height) {
    $bitmap = [System.Drawing.Bitmap]::new($width, $height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    return @($bitmap, $graphics)
}

function Get-VisibleBounds([System.Drawing.Bitmap]$bitmap) {
    $left = $bitmap.Width; $top = $bitmap.Height; $right = -1; $bottom = -1
    for ($y = 0; $y -lt $bitmap.Height; $y += 1) {
        for ($x = 0; $x -lt $bitmap.Width; $x += 1) {
            if ($bitmap.GetPixel($x, $y).A -lt 12) { continue }
            $left = [math]::Min($left, $x); $top = [math]::Min($top, $y)
            $right = [math]::Max($right, $x); $bottom = [math]::Max($bottom, $y)
        }
    }
    if ($right -lt $left) { throw 'Die Knuddel-Vorlage enthält keine sichtbaren Pixel.' }
    return [System.Drawing.Rectangle]::FromLTRB($left, $top, $right + 1, $bottom + 1)
}

function Test-DarkPixel([System.Drawing.Color]$pixel) {
    return $pixel.A -gt 12 -and $pixel.R -lt 42 -and $pixel.G -lt 42 -and $pixel.B -lt 42
}

function Clear-ConnectedDarkArea([System.Drawing.Bitmap]$bitmap, [int]$startX, [int]$startY) {
    if ($startX -lt 0 -or $startY -lt 0 -or $startX -ge $bitmap.Width -or $startY -ge $bitmap.Height) { return }
    if (-not (Test-DarkPixel $bitmap.GetPixel($startX, $startY))) { return }
    $queue = [System.Collections.Generic.Queue[System.Drawing.Point]]::new()
    $queue.Enqueue([System.Drawing.Point]::new($startX, $startY))
    while ($queue.Count -gt 0) {
        $point = $queue.Dequeue()
        if ($point.X -lt 0 -or $point.Y -lt 0 -or $point.X -ge $bitmap.Width -or $point.Y -ge $bitmap.Height) { continue }
        if (-not (Test-DarkPixel $bitmap.GetPixel($point.X, $point.Y))) { continue }
        $bitmap.SetPixel($point.X, $point.Y, [System.Drawing.Color]::FromArgb(0, 0, 0, 0))
        $queue.Enqueue([System.Drawing.Point]::new($point.X - 1, $point.Y))
        $queue.Enqueue([System.Drawing.Point]::new($point.X + 1, $point.Y))
        $queue.Enqueue([System.Drawing.Point]::new($point.X, $point.Y - 1))
        $queue.Enqueue([System.Drawing.Point]::new($point.X, $point.Y + 1))
    }
}

function Clear-GeneratedBlackBackground([System.Drawing.Bitmap]$bitmap) {
    for ($x = 0; $x -lt $bitmap.Width; $x += 1) {
        Clear-ConnectedDarkArea $bitmap $x 0
        Clear-ConnectedDarkArea $bitmap $x ($bitmap.Height - 1)
    }
    for ($y = 0; $y -lt $bitmap.Height; $y += 1) {
        Clear-ConnectedDarkArea $bitmap 0 $y
        Clear-ConnectedDarkArea $bitmap ($bitmap.Width - 1) $y
    }
}

function Clear-HollowOpening([System.Drawing.Bitmap]$bitmap) {
    $minX = [int]($bitmap.Width * .34); $maxX = [int]($bitmap.Width * .66)
    $minY = [int]($bitmap.Height * .58); $maxY = [int]($bitmap.Height * .82)
    for ($y = $minY; $y -le $maxY; $y += 1) {
        for ($x = $minX; $x -le $maxX; $x += 1) {
            if (Test-DarkPixel $bitmap.GetPixel($x, $y)) { Clear-ConnectedDarkArea $bitmap $x $y; return }
        }
    }
}

function Convert-BodyColour([System.Drawing.Color]$pixel, [string]$colour) {
    if ($pixel.A -lt 12) { return $pixel }
    $maximum = [math]::Max($pixel.R, [math]::Max($pixel.G, $pixel.B)) / 255.0
    $minimum = [math]::Min($pixel.R, [math]::Min($pixel.G, $pixel.B)) / 255.0
    $saturation = if ($maximum -eq 0) { 0 } else { ($maximum - $minimum) / $maximum }
    # Schwarze Konturen/Augen und weiße Glanzlichter behalten ihre ursprüngliche Farbe.
    if ($saturation -lt .24 -or $maximum -lt .22) { return $pixel }
    $targetHue = if ($colour -eq 'yellow') { 50.0 } else { 280.0 }
    $chroma = $maximum * $saturation
    $secondary = $chroma * (1 - [math]::Abs((($targetHue / 60) % 2) - 1))
    $match = $maximum - $chroma
    if ($targetHue -lt 60) { $red = $chroma; $green = $secondary; $blue = 0 }
    elseif ($targetHue -lt 120) { $red = $secondary; $green = $chroma; $blue = 0 }
    elseif ($targetHue -lt 180) { $red = 0; $green = $chroma; $blue = $secondary }
    elseif ($targetHue -lt 240) { $red = 0; $green = $secondary; $blue = $chroma }
    elseif ($targetHue -lt 300) { $red = $secondary; $green = 0; $blue = $chroma }
    else { $red = $chroma; $green = 0; $blue = $secondary }
    return [System.Drawing.Color]::FromArgb($pixel.A, [int](255 * ($red + $match)), [int](255 * ($green + $match)), [int](255 * ($blue + $match)))
}

function Draw-Knuddel([System.Drawing.Graphics]$graphics, [string]$colour, [System.Drawing.Rectangle]$target, [bool]$round, [bool]$full) {
    $variant = if ($round) { if ($full) { 'round-full-yellow.png' } else { 'round-hollow-purple.png' } } else { if ($full) { 'square-full-purple.png' } else { 'square-hollow-yellow.png' } }
    $key = "$variant|$colour"
    if (-not $preparedMasters.ContainsKey($key)) {
        $source = [System.Drawing.Bitmap]::new((Join-Path $masterDirectory $variant))
        $working = [System.Drawing.Bitmap]::new(420, 420, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $workingGraphics = [System.Drawing.Graphics]::FromImage($working)
        $workingGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $workingTarget = Get-ContainedRectangle $source.Width $source.Height ([System.Drawing.Rectangle]::new(0, 0, 420, 420))
        $workingGraphics.DrawImage($source, $workingTarget, 0, 0, $source.Width, $source.Height, [System.Drawing.GraphicsUnit]::Pixel)
        $workingGraphics.Dispose(); $source.Dispose()
        Clear-GeneratedBlackBackground $working
        if (-not $full) { Clear-HollowOpening $working }
        $bounds = Get-VisibleBounds $working
        $figure = [System.Drawing.Bitmap]::new(420, 420, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $figureGraphics = [System.Drawing.Graphics]::FromImage($figure)
        $figureGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $figureTarget = Get-ContainedRectangle $bounds.Width $bounds.Height ([System.Drawing.Rectangle]::new(0, 0, 420, 420))
        $figureGraphics.DrawImage($working, $figureTarget, $bounds.X, $bounds.Y, $bounds.Width, $bounds.Height, [System.Drawing.GraphicsUnit]::Pixel)
        $figureGraphics.Dispose(); $working.Dispose()
        for ($y = 0; $y -lt $figure.Height; $y += 1) { for ($x = 0; $x -lt $figure.Width; $x += 1) { $figure.SetPixel($x, $y, (Convert-BodyColour $figure.GetPixel($x, $y) $colour)) } }
        $preparedMasters[$key] = $figure
    }
    $figure = $preparedMasters[$key]
    $contained = Get-ContainedRectangle $figure.Width $figure.Height $target
    $graphics.DrawImage($figure, $contained, 0, 0, $figure.Width, $figure.Height, [System.Drawing.GraphicsUnit]::Pixel)
}

function Save-Png([System.Drawing.Bitmap]$bitmap, [string]$path) {
    $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bitmap.Dispose()
}

for ($id = 0; $id -lt 16; $id += 1) {
    $canvas = New-Canvas 384 460; $bitmap = $canvas[0]; $graphics = $canvas[1]
    $isLight = [bool]($id -band 1); $isTall = [bool]($id -band 2); $isRound = [bool]($id -band 4); $isFull = [bool]($id -band 8)
    $target = if ($isTall) { [System.Drawing.Rectangle]::new(28, 40, 328, 368) } else { [System.Drawing.Rectangle]::new(72, 164, 240, 244) }
    Draw-Knuddel $graphics $featureColours[$isLight] $target $isRound $isFull
    $graphics.Dispose(); Save-Png $bitmap (Join-Path $pieceDirectory "knuddelmerkmal-$id.png")
}
$preparedMasters.Values | ForEach-Object { $_.Dispose() }
if ($OnlyProportionalPieces) { return }

$canvas = New-Canvas 1024 1024; $board = $canvas[0]; $graphics = $canvas[1]
$background = [System.Drawing.Drawing2D.LinearGradientBrush]::new([System.Drawing.Rectangle]::new(0, 0, 1024, 1024), [System.Drawing.Color]::FromArgb(255, 11, 28, 52), [System.Drawing.Color]::FromArgb(255, 4, 11, 23), 45)
$graphics.FillRectangle($background, 0, 0, 1024, 1024); $background.Dispose()
$frame = New-RoundedPath ([System.Drawing.Rectangle]::new(16, 16, 992, 992)) 54
$gold = [System.Drawing.Drawing2D.LinearGradientBrush]::new([System.Drawing.Rectangle]::new(16, 16, 992, 992), [System.Drawing.Color]::FromArgb(255, 238, 205, 105), [System.Drawing.Color]::FromArgb(255, 105, 66, 23), 45)
$graphics.FillPath($gold, $frame); $gold.Dispose(); $frame.Dispose()
$inner = New-RoundedPath ([System.Drawing.Rectangle]::new(44, 44, 936, 936)) 39
$graphics.FillPath([System.Drawing.Brushes]::Black, $inner); $inner.Dispose()
for ($row = 0; $row -lt 4; $row += 1) {
    for ($column = 0; $column -lt 4; $column += 1) {
        $cell = [System.Drawing.Rectangle]::new(61 + 231 * $column, 61 + 231 * $row, 210, 210)
        $slot = New-RoundedPath $cell 26
        $slotFill = [System.Drawing.Drawing2D.LinearGradientBrush]::new($cell, [System.Drawing.Color]::FromArgb(255, 30, 64, 97), [System.Drawing.Color]::FromArgb(255, 8, 25, 47), 90)
        $graphics.FillPath($slotFill, $slot); $slotFill.Dispose()
        $graphics.DrawPath([System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(185, 224, 182, 79), 4), $slot)
        $slot.Dispose()
    }
}
$graphics.Dispose(); Save-Png $board (Join-Path $gameAssets 'knuddelmerkmale-board.png')

$canvas = New-Canvas 900 420; $tray = $canvas[0]; $graphics = $canvas[1]
$trayFill = [System.Drawing.Drawing2D.LinearGradientBrush]::new([System.Drawing.Rectangle]::new(0, 0, 900, 420), [System.Drawing.Color]::FromArgb(255, 14, 35, 61), [System.Drawing.Color]::FromArgb(255, 4, 13, 28), 90)
$graphics.FillRectangle($trayFill, 0, 0, 900, 420); $trayFill.Dispose()
for ($row = 0; $row -lt 4; $row += 1) { for ($column = 0; $column -lt 4; $column += 1) { $graphics.DrawRectangle([System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(70, 236, 201, 100), 2), 18 + 220 * $column, 18 + 96 * $row, 194, 76) } }
$graphics.Dispose(); Save-Png $tray (Join-Path $gameAssets 'knuddelmerkmale-selection-tray.png')

$catalogueSource = [System.Drawing.Image]::FromFile((Join-Path $sourceAssetDirectory 'knuddelmerkmale-catalog-card.png'))
$canvas = New-Canvas $catalogueSource.Width $catalogueSource.Height; $catalogue = $canvas[0]; $graphics = $canvas[1]
$graphics.DrawImage($catalogueSource, [System.Drawing.Rectangle]::new(0, 0, $catalogueSource.Width, $catalogueSource.Height))
$catalogueSource.Dispose(); $graphics.Dispose(); Save-Png $catalogue $catalogueAsset

$canvas = New-Canvas 64 64; $icon = $canvas[0]; $graphics = $canvas[1]
$source = [System.Drawing.Image]::FromFile($catalogueAsset); $graphics.DrawImage($source, [System.Drawing.Rectangle]::new(0, 0, 64, 64)); $source.Dispose(); $graphics.Dispose(); Save-Png $icon $nicklistAsset
